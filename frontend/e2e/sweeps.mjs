// Read-only checks: every page at every width, and the error state.
import assert from "node:assert/strict";

import { apiClient, LARGE, login, newPage, PHONE, ready, scenario, visit } from "./helpers.mjs";

/** What sticks out of the screen. Only the filter row and the reply queue may scroll sideways. */
const overflow = () => {
  const scrolls = (el) => el.matches('[role="group"], main ul[aria-label]');
  const hidden = (el) => el.closest(".sr-only") || getComputedStyle(el).opacity === "0";
  return [...document.querySelectorAll("body *")]
    .filter((el) => {
      if (hidden(el)) return false;
      const style = getComputedStyle(el).overflowX;
      if (["auto", "scroll"].includes(style) && el.scrollWidth > el.clientWidth + 1) {
        return !scrolls(el) && !el.matches("input, textarea");
      }
      const box = el.getBoundingClientRect();
      if (!box.width || (box.right <= innerWidth + 1 && box.left >= -1)) return false;
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        if (scrolls(parent)) return false;
      }
      return true;
    })
    .slice(0, 3)
    .map((el) => `${el.tagName} ${el.getAttribute("class")}`);
};

/** In-app navigation: a full reload of the dev server for every page is slow. */
async function move(page, path) {
  await page.evaluate(async (to) => {
    history.pushState({}, "", to);
    dispatchEvent(new PopStateEvent("popstate"));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  }, path);
  await ready(page);
}

/** The filter buttons stay on one line. */
const rows = () => new Set([...document.querySelectorAll('[role="group"] button[aria-pressed]')].map((b) => b.offsetTop)).size;

async function sweep(viewport, lang) {
  const page = await newPage(viewport, { lang });
  const check = async (path, load = move) => {
    await load(page, path);
    assert.deepEqual(await page.evaluate(overflow), [], `${path} overflows`);
    if (/^\/(inbox|quotes|orders)/.test(path)) assert.ok((await page.evaluate(rows)) <= 1, `${path}: filters wrap`);
  };

  await scenario(`every page fits at ${viewport.width}px (${lang}), no console errors`, async () => {
    await check("/", visit);
    await check("/login", visit);
    await login(page);
    const api = await apiClient();
    const chats = (await api("/api/v1/conversations")).data;
    const quotes = (await api("/api/v1/quotes")).data;
    const chat = chats.find((c) => c.client.name === "Yacine Benali");
    const quote = quotes.find((q) => q.client.name === "Yacine Benali");
    const order = (await api("/api/v1/orders")).data.find((o) => o.client.name === "Yacine Benali");
    for (const path of ["/orders", `/orders/${order.id}`, "/home", "/review", "/inbox", `/inbox/${chat.id}`, "/quotes", `/quotes?quote=${quote.id}`, "/catalog", "/settings"]) {
      await check(path);
    }
    assert.deepEqual(page.problems, []);
  });
  await page.context().close();
}

/** A long question in the shared dialog, on the narrowest phone. Given up, so nothing is stored. */
async function sweepDialog(lang) {
  const page = await newPage({ width: 360, height: 780 }, { lang });
  await login(page);
  const api = await apiClient();
  const order = (await api("/api/v1/orders")).data.find((o) => o.client.name === "Yacine Benali");
  await move(page, `/orders/${order.id}`);
  await page.locator("article button.text-alert").click();
  await page.getByRole("alertdialog").waitFor();
  assert.deepEqual(await page.evaluate(overflow), [], `confirm dialog (${lang}) overflows`);
  await page.context().close();
}

/** One size at a time: more dev-server pages at once run Chromium out of resources. */
export async function sweeps() {
  await sweep({ width: 360, height: 780 }, "fr");
  await sweep(PHONE, "ar");
  await sweep(LARGE, "fr");
  await scenario("an open confirm dialog fits at 360px (fr, ar, en)", async () => {
    for (const lang of ["fr", "ar", "en"]) await sweepDialog(lang);
  });
}

/** Its own browsers: the failed requests log console errors on purpose. */
export async function errorState() {
  await scenario("a failing API shows an error with retry within 2.5 s", async () => {
    for (const [viewport, fail] of [
      [PHONE, (route) => route.abort()],
      [LARGE, (route) => route.fulfill({ status: 500, body: "{}" })],
    ]) {
      const page = await newPage(viewport);
      await login(page);
      const items = "**/api/v1/catalog/items";
      await page.route(items, fail);
      const started = Date.now();
      await page.locator('nav a[href="/catalog"]').click();
      const retry = page.getByRole("button", { name: "Réessayer" });
      await retry.waitFor({ timeout: 2500 });
      assert.ok(Date.now() - started < 2500);
      await page.unroute(items);
      await retry.click();
      await ready(page);
      await page.getByRole("button", { name: "Ajouter un article" }).waitFor();
      await page.context().close();
    }
  });
}

/** Its own browser too. Nothing is stored: every write fails or is given up. */
export async function failedActions() {
  await scenario("a failed action says why, and typed text is kept", async () => {
    const page = await newPage(PHONE);
    await login(page);
    await page.locator('nav a[href="/catalog"]').click();
    const failWrites = (route) => (route.request().method() === "GET" ? route.continue() : route.abort());
    await page.route("**/api/v1/catalog/items**", failWrites);

    const row = page.locator("main li").first();
    await row.getByRole("button", { name: "Modifier" }).click();
    const dialog = page.getByRole("dialog");
    const name = dialog.getByLabel("Nom");
    await name.fill("Nom changé");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await dialog.getByRole("alert").filter({ hasText: "Pas de connexion" }).waitFor();

    for (const leave of [() => name.press("Escape"), () => page.goBack()]) {
      await leave();
      await page.getByRole("button", { name: "Rester" }).click();
      assert.equal(await name.inputValue(), "Nom changé");
      assert.match(page.url(), /catalog$/);
    }
    await dialog.getByRole("button", { name: "Annuler" }).click();
    await page.getByRole("button", { name: "Quitter" }).click();
    await dialog.waitFor({ state: "detached" });
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Modifier");

    await row.getByRole("button", { name: "Supprimer" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
    await row.getByRole("alert").filter({ hasText: "Pas de connexion" }).waitFor();
    await page.context().close();
  });
}
