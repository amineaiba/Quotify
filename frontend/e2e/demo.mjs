// The moving demo of the README: one request, from the client's message to the order.
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { apiClient, APP, login, newPage, open, until, whatsapp } from "./helpers.mjs";

const NUMBER = "213660000020";
const NAME = "Rania Belkacem";
const FADE = 0.4;
const SCALE = 1.5;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function demo(file) {
  // The page scale alone does not reach the recorded frames, the browser flag does.
  await open({ args: [`--force-device-scale-factor=${SCALE}`] });
  const api = await apiClient();
  for (const { id } of (await api("/api/v1/quotes?status=pending")).data) {
    await api(`/api/v1/quotes/${id}/reject`, { method: "POST" });
  }

  const page = await newPage({ width: 800, height: 700 }, { scale: SCALE });
  await login(page);
  await page.goto(`${APP}/e2e/demo.html`);
  const owner = page.frameLocator("iframe");
  await owner.getByText("Tout est validé").waitFor();
  await page.evaluate(() => document.fonts.ready);

  const put = (id, text) => page.evaluate(([i, t]) => (document.getElementById(i).textContent = t), [id, text]);
  const caption = (text) => put("caption", text);

  const dot = (names) => page.evaluate((value) => (document.getElementById("tap").className = value), names);

  /** A dot moves to the target, presses it, and goes away. */
  async function tap(target) {
    const box = await target.boundingBox();
    await page.evaluate(([x, y]) => {
      const { style } = document.getElementById("tap");
      style.left = `${x}px`;
      style.top = `${y}px`;
    }, [box.x + box.width / 2, box.y + box.height / 2]);
    await dot("on");
    await pause(550);
    await dot("on down");
    await pause(180);
    await target.click();
    await dot("");
  }

  let shown = 0;
  /** Copies what the API stored to the client's phone, until it holds `count` messages. */
  const chatReaches = (count) =>
    until(`${count} messages`, async () => {
      const chat = (await api("/api/v1/conversations")).data.find((c) => c.client.name === NAME);
      if (!chat) return false;
      const { messages } = (await api(`/api/v1/conversations/${chat.id}`)).data;
      await page.evaluate((fresh) => {
        for (const { sender, content } of fresh) {
          const bubble = document.createElement("p");
          bubble.className = sender;
          bubble.textContent = content;
          document.getElementById("chat").append(bubble);
        }
      }, messages.slice(shown));
      shown = messages.length;
      return shown >= count;
    });

  async function clientSends(text) {
    await tap(page.locator("#send"));
    await put("draft", "");
    await whatsapp(NUMBER, NAME, text);
  }

  /** The dashboard asks for news every 4 s, and at once when the owner comes back to it. */
  const news = () => owner.locator("body").evaluate(() => dispatchEvent(new Event("visibilitychange")));

  const request = "Salam, 500 flyers A5 pour demain svp ?";
  await put("draft", request);
  await caption("A client asks for a price on WhatsApp");

  // Chrome sends a frame only when something changes, with its time.
  const frames = [];
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    frames.push({ data, at: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId });
  });
  await cdp.send("Page.startScreencast", { format: "png" });

  await pause(1000);
  await clientSends(request);
  await chatReaches(1);
  await until("held reply", async () => (await api("/api/v1/quotes?status=pending")).data.length);
  await pause(500);
  await news();

  const price = owner.getByRole("textbox", { name: /^Prix pour/ });
  await price.waitFor();
  await caption("The agent is not sure, so the reply waits");
  await pause(1300);
  await price.evaluate((el) => el.closest(".slip").scrollIntoView({ behavior: "smooth", block: "start" }));
  await pause(1000);

  await caption("The owner changes the price and sends it");
  await tap(price);
  await pause(250);
  await price.pressSequentially("9000", { delay: 130 });
  await pause(900);
  await tap(owner.getByRole("button", { name: "Envoyer le devis" }));
  await chatReaches(2);
  await pause(1500);

  await tap(owner.locator('nav a[href="/quotes"]'));
  await pause(100);
  await tap(owner.locator('nav a[href="/orders"]').filter({ visible: true }));
  await put("draft", "ok");
  await caption("The client says ok: it becomes an order");
  await pause(500);
  await clientSends("ok");
  await chatReaches(4);
  await pause(600);
  await news();
  await owner.locator("main li").filter({ hasText: NAME }).waitFor();
  await pause(2600);
  await cdp.send("Page.stopScreencast");
  const end = Date.now() / 1000;

  await encode(frames, end, file);
  const seconds = end - frames[0].at;
  console.log(`${file}: ${seconds.toFixed(1)} s, ${((await stat(file)).size / 1e6).toFixed(2)} MB`);
}

/** Animated WebP. The last image fades into the first one, so the loop has no jump. */
async function encode(frames, end, file) {
  const folder = await mkdtemp(join(tmpdir(), "quotify-demo-"));
  try {
    const list = await Promise.all(
      frames.map(async ({ data, at }, i) => {
        await writeFile(join(folder, `${i}.png`), data, "base64");
        return `file ${i}.png\nduration ${((frames[i + 1]?.at ?? end) - at).toFixed(4)}\n`;
      }),
    );
    // ffmpeg ignores the last duration unless the file is named again.
    await writeFile(join(folder, "list.txt"), `${list.join("")}file ${frames.length - 1}.png\n`);
    const length = end - frames[0].at;
    const filter =
      `fps=15,format=yuv444p,split[all][first];[first]trim=end_frame=1,loop=${FADE * 15}:1,fps=15[start];` +
      `[all][start]xfade=duration=${FADE}:offset=${(length - FADE).toFixed(2)}`;
    const args = ["-y", "-v", "error", "-f", "concat", "-i", "list.txt", "-filter_complex", filter];
    const { status, stderr } = spawnSync(
      "ffmpeg", [...args, "-c:v", "libwebp_anim", "-lossless", "1", "-compression_level", "3", "-loop", "0", file], { cwd: folder },
    );
    if (status !== 0) throw new Error(`ffmpeg: ${stderr ?? "not found"}`);
  } finally {
    await rm(folder, { recursive: true });
  }
}
