// Open pages follow what happens on the server, without a reload.
import assert from "node:assert/strict";

import { apiClient, LARGE, login, newPage, PHONE, scenario, visit, whatsapp } from "./helpers.mjs";

export async function live() {
  const [messages, home, review] = await Promise.all(
    [LARGE, LARGE, PHONE].map(async (size) => {
      const page = await newPage(size);
      await login(page);
      return page;
    }),
  );
  const api = await apiClient();
  const text = (page, value) => page.getByText(value).filter({ visible: true }).first().waitFor();
  const alert = (page) => page.getByRole("status").locator(".toast");
  const reply = review.getByRole("textbox", { name: "Votre réponse sur WhatsApp" });
  let lina;

  await scenario("a new message appears by itself on Messages, Home and Review", async () => {
    await visit(messages, "/inbox");
    await visit(home, "/home");
    await visit(review, "/review");
    lina = (await api("/api/v1/conversations")).data.find((c) => c.client.name === "Lina Cherif").id;
    assert.equal(await alert(messages).count(), 0, "the first load raised a message");
    await whatsapp("213660000010", "Client Direct", "Salam");
    await Promise.all([messages, home, review].map((page) => text(page, "Client Direct")));
  });

  await scenario("the message about a held reply opens it", async () => {
    await alert(messages).getByRole("button", { name: "Ouvrir" }).click();
    await messages.waitForURL("**/review?reply=*");
    await messages.getByRole("heading", { name: "Client Direct" }).waitFor();
    assert.match(await messages.title(), /^\(\d+\) À valider/);
  });

  await scenario("typed text survives new replies, and says when it was handled elsewhere", async () => {
    const waiting = (await api("/api/v1/quotes?status=pending")).data.find((q) => q.client.name === "Client Direct");
    await visit(review, `/review?reply=${waiting.id}`);
    await reply.fill("Mon texte en cours");
    await whatsapp("213660000011", "Client Suivant", "Salam");
    await text(review, "Client Suivant");
    assert.equal(await reply.inputValue(), "Mon texte en cours");
    assert.ok(review.url().endsWith(waiting.id));
    await api(`/api/v1/quotes/${waiting.id}/reject`, { method: "POST" });
    await text(review, /déjà été traitée ailleurs/);
    assert.equal(await reply.inputValue(), "Mon texte en cours");

    // The owner's own action moves on, without saying someone else did it.
    await review.getByRole("button", { name: "Fermer" }).click();
    const next = await review.getByRole("heading", { level: 2 }).textContent();
    await review.getByRole("button", { name: /^Envoyer/ }).click();
    await text(review, `Envoyé à ${next}`);
    await review.waitForTimeout(5000);
    assert.equal(await review.getByText(/déjà été traitée ailleurs/).count(), 0);
  });

  await scenario("a chat read higher up does not jump to a new message", async () => {
    await visit(home, `/inbox/${lina}`);
    await home.setViewportSize(PHONE);
    await home.evaluate(() => scrollTo(0, 0));
    await whatsapp("213550000004", "Lina Cherif", "Une autre question");
    const button = home.getByRole("button", { name: "Nouveau message" });
    await button.waitFor();
    assert.equal(await home.evaluate(() => scrollY), 0);
    await button.click();
    await button.waitFor({ state: "detached" });
  });

  await scenario("the message about a held reply waits for Undo", async () => {
    await visit(review, "/catalog");
    await review.getByRole("button", { name: "Supprimer" }).first().click();
    await review.getByRole("alertdialog").getByRole("button", { name: "Supprimer" }).click();
    const undo = alert(review).getByRole("button", { name: "Annuler" });
    await undo.waitFor();
    const heard = review.waitForResponse((r) => r.url().endsWith("/quotes?status=pending") || r.url().endsWith("/summary"));
    await whatsapp("213660000012", "Client Attente", "Salam");
    await heard;
    await review.waitForTimeout(300);
    await undo.click();
    await text(review, /est de retour/);
    await review.mouse.move(0, 0);
    await alert(review).getByRole("button", { name: "Ouvrir" }).waitFor();
  });

  await scenario("no console errors while updating", async () => {
    assert.deepEqual([messages, home, review].flatMap((page) => page.problems), []);
  });
}
