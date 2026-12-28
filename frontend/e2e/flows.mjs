// Scenarios that change data, so they run one after the other.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import { apiClient, LARGE, login, newPage, PHONE, ready, scenario, sent, until, visit, whatsapp } from "./helpers.mjs";

/** An amount with any kind of space between the thousands. */
const amount = (value) => new RegExp(String(value).replace(/\B(?=(\d{3})+$)/g, "\\s?"));

export async function flows() {
  const desk = await newPage(LARGE);
  const phone = await newPage(PHONE);
  let api;

  const quoteOf = async (name, status) =>
    (await api(`/api/v1/quotes${status ? `?status=${status}` : ""}`)).data.find((q) => q.client.name === name);
  const orderOf = async (name) => (await api("/api/v1/orders")).data.find((o) => o.client.name === name);
  const chatOf = async (name) => (await api("/api/v1/conversations")).data.find((c) => c.client.name === name);
  const sentTo = async (number) => (await sent()).filter((message) => message.to === number);
  const text = (page, value) => page.getByText(value).filter({ visible: true }).first().waitFor();

  async function saved(page, action) {
    const response = page.waitForResponse((r) => r.request().method() === "PATCH");
    await action();
    assert.equal((await response).status(), 200);
  }

  // `click`, not `check`: the radio shows the old value for one tick while the save starts.
  async function chooseMode(name) {
    const radio = desk.getByRole("radio", { name });
    await saved(desk, () => radio.click());
    await desk.waitForFunction((el) => el.checked, await radio.elementHandle());
  }

  await scenario("log in, on phone and large screens", async () => {
    await Promise.all([login(desk), login(phone)]);
    api = await apiClient();
  });

  await scenario("a signed WhatsApp message gets a quote, shown in inbox and history", async () => {
    await whatsapp("213660000001", "Client Test", "Salam, je veux 500 flyers A5");
    await until("auto-sent reply", async () => (await sentTo("213660000001")).length);
    assert.match((await sentTo("213660000001"))[0].text, amount(9500));
    await visit(desk, "/inbox");
    await text(desk, "Client Test");
    await visit(desk, "/quotes");
    await text(desk, "Client Test");
    await text(desk, amount(9500));
  });

  await scenario("side question, then ok, orders that quote", async () => {
    await whatsapp("213660000001", "Client Test", "Vous faites aussi des banderoles ?");
    await until("side answer", async () => (await sentTo("213660000001")).length === 2);
    await whatsapp("213660000001", "Client Test", "ok");
    const order = await until("order", () => orderOf("Client Test"));
    assert.equal(order.quote.subtotal, 9500);
  });

  await scenario("a question about a business rule waits for the owner", async () => {
    await whatsapp("213660000004", "Client Quatre", "Et la livraison ?");
    const waiting = await until("held reply", () => quoteOf("Client Quatre", "pending"));
    assert.equal(waiting.hold_reason, "asks_owner");
    assert.equal((await sentTo("213660000004")).length, 0);
    await visit(desk, `/review?reply=${waiting.id}`);
    await text(desk, /vous seul pouvez décider/);
    await api(`/api/v1/quotes/${waiting.id}/reject`, { method: "POST" });
  });

  let held;
  await scenario("ask always holds the next reply, shown on Home and Review", async () => {
    await visit(desk, "/settings");
    await chooseMode(/Toujours/);
    await desk.getByRole("status").filter({ hasText: /^Enregistré$/ }).waitFor();
    await whatsapp("213660000002", "Client Deux", "Salam, 200 cartes de visite svp");
    held = await until("held reply", () => quoteOf("Client Deux", "pending"));
    assert.equal((await sentTo("213660000002")).length, 0);
    for (const path of ["/home", "/review"]) {
      await visit(desk, path);
      await text(desk, "Client Deux");
    }
  });

  const price = phone.getByRole("textbox", { name: "Prix pour Carte de visite" });
  const reply = phone.getByRole("textbox", { name: "Votre réponse sur WhatsApp" });
  const send = phone.getByRole("button", { name: "Envoyer le devis" });

  await scenario("a changed price changes the message", async () => {
    await visit(phone, `/review?reply=${held.id}`);
    await price.fill("1500");
    assert.match(await reply.inputValue(), amount(1500));
    assert.doesNotMatch(await reply.inputValue(), amount(1600));
  });

  await scenario("a message without the total cannot be sent", async () => {
    await reply.fill("Salam, voici votre prix.");
    assert.ok(await send.isDisabled());
    await text(phone, /Écrivez le total/);
    const refused = await api(`/api/v1/quotes/${held.id}/approve`, {
      method: "POST",
      body: JSON.stringify({ message: "Salam, voici votre prix.", line_totals: [1500] }),
    });
    assert.equal(refused.status, 422);
    assert.equal((await sentTo("213660000002")).length, 0);
  });

  await scenario("the edited total is sent, stored and in history", async () => {
    await reply.fill("Salam, 200 cartes de visite. Total : 1 500 DA.");
    await send.click();
    await until("sent reply", async () => (await sentTo("213660000002")).length);
    assert.match((await sentTo("213660000002"))[0].text, amount(1500));
    assert.equal((await quoteOf("Client Deux", "approved")).subtotal, 1500);
    await visit(phone, `/quotes?quote=${held.id}`);
    await text(phone, amount(1500));
  });

  await scenario("confirming the edited quote orders the new total", async () => {
    await visit(desk, "/settings");
    await chooseMode(/Automatique/);
    await whatsapp("213660000002", "Client Deux", "ok");
    const order = await until("order", () => orderOf("Client Deux"));
    assert.equal(order.quote.subtotal, 1500);
  });

  await scenario("open an order, mark it done, undo, then cancel", async () => {
    const { id } = await orderOf("Client Test");
    const statusNow = async () => (await orderOf("Client Test")).status;
    const sentBefore = (await sent()).length;
    await visit(phone, "/orders");
    await phone.locator(`main a[href="/orders/${id}"]`).click();
    const note = (value) => phone.getByRole("status").filter({ hasText: value }).waitFor();

    await phone.getByRole("button", { name: "Marquer terminée" }).click();
    await note("Commande de Client Test terminée");
    assert.equal(await statusNow(), "done");
    await phone.locator(".toast").getByRole("button", { name: "Annuler" }).click();
    await phone.getByRole("button", { name: "Marquer terminée" }).waitFor();
    assert.equal(await statusNow(), "confirmed");

    await phone.getByRole("button", { name: "Annuler la commande" }).click();
    await phone.getByRole("alertdialog").getByRole("button", { name: "Annuler la commande" }).click();
    await note("Commande de Client Test annulée");
    assert.equal(await statusNow(), "cancelled");
    assert.equal((await sent()).length, sentBefore);
  });

  await scenario("agent off saves the message and sends nothing", async () => {
    const toggle = desk.getByRole("switch", { name: /Réponses automatiques/ });
    await saved(desk, () => toggle.click());
    const before = (await sent()).length;
    await whatsapp("213660000003", "Client Trois", "Salam, 100 flyers");
    await until("saved message", () => chatOf("Client Trois"));
    await new Promise((resolve) => setTimeout(resolve, 500));
    assert.equal((await sent()).length, before);
    assert.equal(await quoteOf("Client Trois"), undefined);
    await visit(desk, "/home");
    await text(desk, "L'agent est arrêté");
    await visit(desk, "/settings");
    await saved(desk, () => toggle.click());
  });

  await scenario("a held reply without a price can be sent", async () => {
    const waiting = await quoteOf("Sofiane Haddad", "pending");
    await visit(desk, `/review?reply=${waiting.id}`);
    await desk.getByRole("button", { name: "Envoyer la réponse" }).click();
    await until("sent reply", async () => (await sentTo("213550000005")).length);
    await text(desk, "Envoyé à Sofiane Haddad");
  });

  await scenario("a chat opens at its newest message", async () => {
    const { id } = await chatOf("Lina Cherif");
    for (const page of [phone, desk]) {
      await visit(page, `/inbox/${id}`);
      const newest = page.getByRole("article").locator("ol li").last();
      await newest.waitFor();
      const box = await newest.boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height, `newest message at y=${box.y}`);
    }
  });

  const message = (text) => phone.getByRole("status").filter({ hasText: text }).waitFor();

  await scenario("add and edit a catalog item, delete it and undo", async () => {
    await visit(phone, "/catalog");
    await phone.getByRole("button", { name: "Ajouter un article" }).click();
    const dialog = phone.getByRole("dialog");
    await dialog.getByLabel("Nom").fill("Affiche A2");
    await dialog.getByLabel("Unité").fill("pièce");
    await dialog.getByLabel("Prix (DA)").fill("400");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await message("« Affiche A2 » ajouté");
    const item = phone.getByRole("listitem").filter({ hasText: "Affiche A2" });
    await item.getByText(amount(400)).waitFor();
    await item.getByRole("button", { name: "Modifier" }).click();
    await dialog.getByLabel("Prix (DA)").fill("450");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await item.getByText(amount(450)).waitFor();
    await message("« Affiche A2 » enregistré");
    const focused = () => phone.evaluate(() => document.activeElement.textContent);
    assert.equal(await focused(), "Modifier");

    const ask = phone.getByRole("alertdialog", { name: "Supprimer « Affiche A2 » ?" });
    await item.getByRole("button", { name: "Supprimer" }).click();
    await ask.waitFor();
    assert.equal(await focused(), "Annuler");
    await phone.keyboard.press("Escape");
    await ask.waitFor({ state: "hidden" });
    assert.equal(await focused(), "Supprimer");

    const remove = async () => {
      await item.getByRole("button", { name: "Supprimer" }).click();
      await ask.getByRole("button", { name: "Supprimer" }).click();
      await item.waitFor({ state: "detached" });
      await message("« Affiche A2 » supprimé");
    };
    await remove();
    assert.equal(await focused(), "Modifier");
    const toast = await phone.locator(".toast").boundingBox();
    const bar = await phone.locator('[data-bar="nav"]').boundingBox();
    assert.ok(toast.y + toast.height <= bar.y, "the message covers the bottom bar");
    await phone.getByRole("button", { name: "Annuler" }).click();
    await message("« Affiche A2 » est de retour dans vos tarifs");
    await item.getByText(amount(450)).waitFor();
    await remove();
  });

  await scenario("export, change a price, import with preview; a bad row blocks saving", async () => {
    await visit(phone, "/catalog");
    const downloading = phone.waitForEvent("download");
    await phone.getByRole("button", { name: "Exporter" }).click();
    const file = await readFile(await (await downloading).path(), "utf8");
    const changed = file.replace(";100;30", ";100;33");
    assert.notEqual(changed, file);

    await phone.getByRole("button", { name: "Importer" }).click();
    const dialog = phone.getByRole("dialog");
    const choose = (content) =>
      dialog.locator('input[type="file"]').setInputFiles({ name: "tarifs.csv", mimeType: "text/csv", buffer: Buffer.from(content) });
    const confirm = dialog.getByRole("button", { name: "Importer" });

    await choose(`${changed}Affiche A1;pièce;1;gratuit\r\n`);
    await dialog.getByText("le prix doit être un nombre entier").waitFor();
    await dialog.getByRole("alert").filter({ hasText: "Rien n'est enregistré" }).waitFor();
    assert.ok(await confirm.isDisabled());

    await choose(changed);
    await dialog.getByRole("heading", { name: "Ce qui change" }).waitFor();
    await dialog.getByText(amount(33)).waitFor();
    await confirm.click();
    await message("Tarifs importés");
    await dialog.waitFor({ state: "detached" });
    await phone.getByRole("listitem").filter({ hasText: "Flyer A5" }).getByText(amount(33)).waitFor();
  });

  await scenario("the collapsed sidebar survives a reload, count beside the icon", async () => {
    await visit(desk, "/home");
    await desk.getByRole("button", { name: "Réduire le menu" }).click();
    await desk.reload();
    await ready(desk);
    assert.equal(await desk.getByRole("button", { name: "Agrandir le menu" }).getAttribute("aria-expanded"), "false");
    const link = desk.locator('nav a[href="/review"]');
    await desk.waitForTimeout(250); // width transition
    const icon = await link.locator("svg").boundingBox();
    const count = await link.locator("span").last().boundingBox();
    const apart = count.x >= icon.x + icon.width || count.y + count.height <= icon.y;
    assert.ok(apart, `count ${JSON.stringify(count)} covers icon ${JSON.stringify(icon)}`);
  });

  await scenario("Arabic reads right to left and survives a reload", async () => {
    await visit(desk, "/settings");
    await desk.getByRole("combobox").selectOption("ar");
    await desk.reload();
    await ready(desk);
    assert.equal(await desk.locator("html").getAttribute("dir"), "rtl");
    assert.equal(await desk.locator("html").getAttribute("lang"), "ar");
  });

  await scenario("no console errors in these flows", async () => {
    assert.deepEqual([...desk.problems, ...phone.problems], []);
  });
}
