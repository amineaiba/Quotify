// The access token lasts an hour: the dashboard renews it without the owner noticing.
import assert from "node:assert/strict";

import { APP, fillLogin, LARGE, login, newPage, PHONE, ready, scenario, visit } from "./helpers.mjs";

const REFRESH = "**/auth/jwt/refresh";
const storedToken = (page) => page.evaluate(() => localStorage.getItem("quotify-refresh-token"));

/** The API refuses the token of this page until it renews, as it does after an hour. */
async function expireToken(page) {
  let expired = true;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    if (request.url().endsWith("/jwt/refresh")) expired = false;
    if (!expired || request.method() === "OPTIONS") return route.continue();
    return route.continue({ headers: { ...(await request.allHeaders()), authorization: "Bearer expired" } });
  });
}

function countRenewals(page) {
  const renewals = [];
  page.on("request", (r) => r.method() === "POST" && r.url().endsWith("/jwt/refresh") && renewals.push(r));
  return renewals;
}

/** Its own browsers: a refused token logs console errors on purpose. */
export async function session() {
  await scenario("a save with an expired token goes through", async () => {
    const page = await newPage(PHONE);
    await login(page);
    await page.locator('nav a[href="/catalog"]').click();
    await page.getByRole("button", { name: "Modifier" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nom").fill("Autocollant rond");
    const renewals = countRenewals(page);
    await expireToken(page);
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await dialog.waitFor({ state: "detached" });
    await page.getByRole("heading", { name: "Autocollant rond" }).waitFor();
    assert.equal(renewals.length, 1);
    await page.context().close();
  });

  await scenario("requests that fail together share one renewal, and two tabs stay logged in", async () => {
    const page = await newPage(LARGE);
    await login(page);
    const other = await page.context().newPage();
    await visit(other, "/settings");
    const tabs = [page, other];
    const renewals = tabs.map(countRenewals);
    await page.locator('nav a[href="/settings"]').click();
    await ready(page);
    await Promise.all(tabs.map(expireToken));
    // Home asks for several things at once.
    const asked = ["/summary", "/quotes?status=pending", "/quotes", "/conversations"];
    await Promise.all(
      tabs.flatMap((tab) => [
        ...asked.map((path) => tab.waitForResponse((r) => r.url().endsWith(path) && r.ok())),
        tab.locator('nav a[href="/home"]').click(),
      ]),
    );
    for (const [i, tab] of tabs.entries()) {
      assert.equal(renewals[i].length, 1);
      assert.match(tab.url(), /home$/);
    }
    await other.reload();
    await other.getByRole("heading", { name: "Accueil" }).waitFor();
    await page.context().close();
  });

  await scenario("a network failure keeps the session, a refused renewal asks to log in", async () => {
    const page = await newPage(LARGE);
    await login(page);
    const token = await storedToken(page);
    await page.route(REFRESH, (route) => route.abort());
    await page.goto(`${APP}/quotes`);
    const retry = page.getByRole("button", { name: "Réessayer" });
    await retry.waitFor();
    assert.equal(await storedToken(page), token);
    await page.unroute(REFRESH);
    await retry.click();
    await page.getByText("Yacine Benali").first().waitFor();

    await page.evaluate(() => localStorage.setItem("quotify-refresh-token", "revoked"));
    const renewals = countRenewals(page);
    await page.goto(`${APP}/quotes?from=link`);
    await page.waitForURL("**/login");
    assert.equal(renewals.length, 1);
    await fillLogin(page);
    await page.waitForURL("**/quotes?from=link");

    await page.locator('nav a[href="/settings"]').click();
    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await page.waitForURL("**/login");
    assert.equal(await storedToken(page), null);
    // Without an answer the quotes stay empty: nothing is left from before the logout.
    await page.route("**/api/v1/quotes", (route) => route.abort());
    // Left on purpose: the next login starts at Home.
    await fillLogin(page);
    await page.waitForURL("**/home");
    await page.locator('nav a[href="/quotes"]').click();
    await retry.waitFor();
    assert.equal(await page.getByText("Yacine Benali").count(), 0);
    await page.context().close();
  });

  await scenario("export and import with an expired token go through", async () => {
    const page = await newPage(LARGE);
    await login(page);
    await page.locator('nav a[href="/catalog"]').click();
    const exporting = page.getByRole("button", { name: "Exporter" });
    await exporting.waitFor();
    const renewals = countRenewals(page);

    await expireToken(page);
    const downloading = page.waitForEvent("download");
    await exporting.click();
    const file = await (await downloading).path();
    assert.equal(renewals.length, 1);

    await page.unroute("**/api/v1/**");
    await expireToken(page);
    await page.getByRole("button", { name: "Importer" }).click();
    await page.locator('input[type="file"]').setInputFiles(file);
    await page.getByText("Ce fichier ne change rien.").waitFor();
    assert.equal(renewals.length, 2);
    await page.context().close();
  });
}
