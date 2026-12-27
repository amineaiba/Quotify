// README images, taken from the seeded data before anything changes it.
import { apiClient, LARGE, login, newPage, PHONE, scenario, visit } from "./helpers.mjs";

/** The import dialog, with one new price to confirm. */
async function importPreview(page) {
  const exported = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter" }).click();
  const file = await (await exported).createReadStream();
  const csv = Buffer.concat(await file.toArray()).toString().replace(";100;30", ";100;33");
  await page.getByRole("button", { name: "Importer" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('input[type="file"]').setInputFiles({ name: "tarifs.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await dialog.getByRole("heading", { name: "Ce qui change" }).waitFor();
}

export async function screenshots(folder) {
  await scenario("screenshots written to docs/screenshots", async () => {
    const api = await apiClient();
    const chat = (await api("/api/v1/conversations")).data.find((c) => c.client.name === "Yacine Benali");
    const [order] = (await api("/api/v1/orders")).data;

    for (const theme of ["light", "dark"]) {
      const page = await newPage(LARGE, { scale: 1.5 });
      await page.addInitScript((value) => localStorage.setItem("quotify-theme", value), theme);
      await login(page);
      await visit(page, `/inbox/${chat.id}`);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${folder}/inbox-${theme}.png` });
      await page.context().close();
    }

    const images = [];
    for (const [lang, path, prepare] of [["fr", `/orders/${order.id}`], ["fr", "/catalog", importPreview], ["ar", "/home"]]) {
      const phone = await newPage(PHONE, { lang, scale: 1.5 });
      await login(phone);
      await visit(phone, path);
      await prepare?.(phone);
      await phone.evaluate(() => document.fonts.ready);
      await phone.waitForTimeout(400);
      images.push((await phone.screenshot()).toString("base64"));
      await phone.context().close();
    }
    const sheet = await newPage({ width: 1290, height: 904 }, { scale: 1.5 });
    await sheet.setContent(
      `<body style="margin:0;display:flex;gap:30px;padding:30px;background:#2340c7">${images
        .map((data) => `<img width="390" height="844" style="border-radius:24px" src="data:image/png;base64,${data}">`)
        .join("")}</body>`,
    );
    await sheet.screenshot({ path: `${folder}/phones.png` });
    await sheet.context().close();
  });
}
