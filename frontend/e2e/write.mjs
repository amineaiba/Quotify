// The owner writes to a client, which pauses the agent for that chat.
import assert from "node:assert/strict";

import { apiClient, LARGE, login, newPage, PHONE, scenario, sent, until, visit, whatsapp } from "./helpers.mjs";

const NUMBER = "213550000004";

export async function write() {
  const desk = await newPage(LARGE);
  const phone = await newPage(PHONE, { touch: true });
  await Promise.all([login(desk), login(phone)]);
  const api = await apiClient();
  const chats = (await api("/api/v1/conversations")).data;
  const idOf = (name) => chats.find((c) => c.client.name === name).id;
  const lina = idOf("Lina Cherif");
  const sentTexts = async () => (await sent()).filter((m) => m.to === NUMBER).map((m) => m.text);
  const box = (page) => page.getByRole("textbox", { name: "Votre message" });
  const button = (page, name) => page.getByRole("article").getByRole("button", { name });
  const bubble = (page, text) => page.getByRole("article").locator("ol li").filter({ hasText: text });
  const row = desk.locator(`main li a[href="/inbox/${lina}"]`);

  await scenario("Enter sends once and pauses the agent, without an alert", async () => {
    await visit(desk, `/inbox/${lina}`);
    await box(desk).fill("Je regarde,");
    await box(desk).press("Shift+Enter");
    await box(desk).pressSequentially("un instant");
    await box(desk).press("Enter");
    await box(desk).press("Enter");
    await bubble(desk, "un instant").getByText("Vous", { exact: true }).waitFor();
    assert.equal(await box(desk).inputValue(), "");
    await desk.getByText("Agent en pause pour ce client").waitFor();
    await row.getByText("Agent en pause").waitFor();
    assert.deepEqual((await sentTexts()).filter((text) => text.includes("un instant")), ["Je regarde,\nun instant"]);
  });

  await scenario("a paused agent stays quiet, and after Resume it answers again", async () => {
    const before = (await sentTexts()).length;
    await whatsapp(NUMBER, "Lina Cherif", "Et la livraison à Oran ?");
    await bubble(desk, "à Oran").waitFor();
    // The live update came at least one poll later: a reply would be there by now.
    assert.equal((await sentTexts()).length, before);
    assert.equal(await desk.locator(".toast").count(), 0);
    await button(desk, "Reprendre").click();
    await button(desk, "Mettre en pause").waitFor();
    await row.getByText("Agent en pause").waitFor({ state: "detached" });
    assert.equal((await sentTexts()).length, before);
    await whatsapp(NUMBER, "Lina Cherif", "Et la livraison à Alger ?");
    await until("reply", async () => (await sentTexts()).length === before + 1);
  });

  await scenario("on a phone Enter makes a new line, and a failed message keeps its text", async () => {
    await visit(phone, `/inbox/${lina}`);
    await box(phone).fill("REFUSE");
    await box(phone).press("Enter");
    await box(phone).pressSequentially("svp");
    const text = "REFUSE\nsvp";
    assert.equal(await box(phone).inputValue(), text);
    await button(phone, "Envoyer").tap();
    await phone.getByRole("alert").filter({ hasText: "n'a pas accepté" }).waitFor();
    assert.equal(await box(phone).inputValue(), text);
    assert.equal(await bubble(phone, "REFUSE").count(), 0);
    await button(phone, "Mettre en pause").waitFor();
  });

  await scenario("a lost answer and Retry send the message once", async () => {
    const messages = "**/api/v1/conversations/*/messages";
    // The server gets the message, the phone never hears back.
    await phone.route(messages, async (route) => {
      await route.fetch();
      await route.abort();
    });
    await phone.route(`**/api/v1/conversations/${lina}`, (route) => route.abort());
    await box(phone).fill("Bien reçu");
    await button(phone, "Envoyer").tap();
    await phone.getByRole("alert").filter({ hasText: "Pas de connexion" }).waitFor();
    await phone.unroute(messages);
    await button(phone, "Réessayer").tap();
    await bubble(phone, "Bien reçu").waitFor();
    await phone.unroute(`**/api/v1/conversations/${lina}`);
    assert.equal(await box(phone).inputValue(), "");
    assert.equal((await sentTexts()).filter((text) => text === "Bien reçu").length, 1);
  });

  await scenario("unsent text stays with its chat, and leaving Messages asks first", async () => {
    await box(phone).fill("Pour Lina");
    await phone.getByRole("article").getByRole("link", { name: "Retour" }).tap();
    await phone.locator(`main li a[href="/inbox/${idOf("Yacine Benali")}"]`).tap();
    await phone.getByRole("heading", { name: "Yacine Benali" }).waitFor();
    assert.equal(await box(phone).inputValue(), "");
    await phone.goBack();
    await phone.locator(`main li a[href="/inbox/${lina}"]`).tap();
    assert.equal(await box(phone).inputValue(), "Pour Lina");
    await phone.locator('nav a[href="/home"]').tap();
    await phone.getByRole("button", { name: "Rester" }).tap();
    assert.equal(await box(phone).inputValue(), "Pour Lina");
  });

  await scenario("after 24 hours the box is replaced by the reason", async () => {
    await visit(desk, `/inbox/${idOf("Walid Brahimi")}`);
    await desk.getByText(/ferme la discussion 24 heures après/).waitFor();
    assert.equal(await box(desk).count(), 0);
  });

  await scenario("no console errors on the desktop chat", async () => {
    assert.deepEqual(desk.problems, []);
  });
}
