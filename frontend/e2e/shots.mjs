// README images, taken from the seeded data before anything changes it.
import { apiClient, LARGE, login, newPage, PHONE, scenario, visit } from "./helpers.mjs";

export async function screenshots(folder) {
  await scenario("screenshots written to docs/screenshots", async () => {
    const api = await apiClient();
    const chats = (await api("/api/v1/conversations")).data;
    const chat = chats.find((c) => c.client.name === "Yacine Benali");

    const page = await newPage(LARGE);
    const save = async (name, path) => {
      await visit(page, path);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(2200); // the landing demo takes 2 s
      await page.screenshot({ path: `${folder}/${name}.png` });
    };
    await save("landing", "/");
    await login(page);
    await save("home", "/home");
    await save("review", "/review");
    await save("inbox", `/inbox/${chat.id}`);
    await save("catalog", "/catalog");
    await save("settings", "/settings");
    await page.context().close();

    const images = [];
    for (const [lang, path] of [["fr", "/home"], ["fr", "/review"], ["fr", `/inbox/${chat.id}`], ["ar", "/home"]]) {
      const phone = await newPage(PHONE, { lang });
      await login(phone);
      await visit(phone, path);
      await phone.evaluate(() => document.fonts.ready);
      await phone.waitForTimeout(400);
      images.push((await phone.screenshot()).toString("base64"));
      await phone.context().close();
    }
    const sheet = await newPage({ width: 1680, height: 892 });
    await sheet.setContent(
      `<body style="margin:0;display:flex;gap:24px;padding:24px;background:#d9d6cf">${images
        .map((data) => `<img width="390" height="844" style="border-radius:20px" src="data:image/png;base64,${data}">`)
        .join("")}</body>`,
    );
    await sheet.screenshot({ path: `${folder}/phones.png` });
    await sheet.context().close();
  });
}
