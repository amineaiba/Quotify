// The moving demo of the README: the agent quotes alone, then leaves a discount to the owner.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { API, apiClient, APP, login, newPage, open, until, whatsapp } from "./helpers.mjs";

const RANIA = { name: "Rania Belkacem", number: "213660000020" };
const SAMIR = { name: "Samir Ould", number: "213660000021" };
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

  const messagesOf = async ({ name }) => {
    const chat = (await api("/api/v1/conversations")).data.find((c) => c.client.name === name);
    return chat ? (await api(`/api/v1/conversations/${chat.id}`)).data.messages : [];
  };
  const chatReaches = (client, count) =>
    until(`${count} messages`, async () => {
      const messages = await messagesOf(client);
      return messages.length >= count && messages;
    });
  const agentSteps = async () => (await fetch(`${API}/_e2e/steps`)).json();

  // Samir has his price before the recording starts.
  await whatsapp(SAMIR.number, SAMIR.name, "slm, chhal 12 m² ta3 banderole ?");
  const samirChat = await chatReaches(SAMIR, 2);

  const page = await newPage({ width: 800, height: 700 }, { scale: SCALE });
  await login(page);
  await page.goto(`${APP}/e2e/demo.html`);
  const owner = page.frameLocator("iframe");
  await owner.getByText("Yacine Benali").first().waitFor();
  await page.evaluate(() => document.fonts.ready);

  /** Calls one function of the stage page. */
  const stage = (name, ...args) => page.evaluate(([n, a]) => void window.stage[n](...a), [name, args]);
  const dot = (names) => page.evaluate((value) => (document.getElementById("tap").className = value), names);
  /** The dashboard asks for news every 4 s, and at once when the owner comes back to it. */
  const news = () => owner.locator("body").evaluate(() => dispatchEvent(new Event("visibilitychange")));

  async function pressSend() {
    const box = await page.locator("#send").boundingBox();
    await page.evaluate(([x, y]) => Object.assign(document.getElementById("tap").style, { left: `${x}px`, top: `${y}px` }), [
      box.x + box.width / 2,
      box.y + box.height / 2,
    ]);
    await dot("on");
    await pause(450);
    await dot("on down");
    await pause(170);
    await dot("");
  }

  /** The client sends `text`. Gives the steps the agent took and its answer, which is not shown yet. */
  async function clientSends(client, text, answered = true) {
    const [stepsBefore, chatBefore] = [(await agentSteps()).length, (await messagesOf(client)).length];
    await pressSend();
    await whatsapp(client.number, client.name, text);
    const chat = await chatReaches(client, chatBefore + (answered ? 2 : 1));
    await stage("put", "draft", "");
    await stage("bubble", chat[chatBefore]);
    return { steps: (await agentSteps()).slice(stepsBefore), answer: chat[chatBefore + 1] };
  }

  const names = new Map();
  const prices = new Map();

  /** Draws each recorded step that tells something new. */
  async function work(text, steps, beat) {
    await stage("hear", text);
    await stage("now", "Reads the message");
    await pause(beat);
    for (const { name, args, result } of steps) {
      if (name === "search_catalog" && !names.has(result.items[0].id)) {
        const item = result.items[0];
        names.set(item.id, item.name);
        await stage("line", item.name);
        await stage("mark", args.message, item.name);
        await stage("now", `Finds “${args.message}”`);
        await pause(beat);
      }
      if (name === "calc_price" && prices.get(args.item_id) !== result.total) {
        prices.set(args.item_id, result.total);
        await stage("mark", String(result.quantity), result.name);
        await stage("price", result.name, result);
        await stage("now", `Calculates ${result.quantity} × ${result.unit_price} DA`);
        await pause(beat);
      }
    }
  }

  const request = "salam khouya, chhal 500 flyers A5 w cartes de visite ?";
  await stage("put", "caption", "A client writes in Darja. An AI agent answers.");
  await stage("put", "draft", request);
  await stage("now", "Waits for a message");
  await pause(400);

  // Chrome sends a frame only when something changes, with its time.
  const frames = [];
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    frames.push({ data, at: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId });
  });
  await cdp.send("Page.startScreencast", { format: "png" });

  await pause(1300);
  const first = await clientSends(RANIA, request);
  await pause(300);
  await stage("put", "caption", "The AI agent prices it and asks what is missing");
  await work(request, first.steps, 1050);
  const [missing] = [...names].filter(([id]) => !prices.has(id)).map(([, name]) => name);
  await stage("missing", missing);
  await stage("now", "No quantity: asks the client");
  await pause(1000);
  await stage("bubble", first.answer);
  await pause(2000);

  await stage("put", "draft", "200");
  const second = await clientSends(RANIA, "200");
  await stage("put", "caption", "The client answers, the agent finishes the quote");
  await work("200", second.steps, 750);
  const total = [...prices.values()].reduce((sum, price) => sum + price, 0);
  await stage("total", total);
  await stage("now", "Adds the total");
  await pause(900);
  assert.equal(second.steps.at(-1).name, "check");
  assert.ok(second.steps.at(-1).result);
  await stage("now", "Checks the message: same total");
  await pause(1100);
  await stage("put", "caption", "The quote is sent. The owner did nothing.");
  await stage("now", "Sent to the client");
  await stage("tear");
  await pause(350);
  await stage("bubble", second.answer);
  await pause(1900);

  await stage("put", "caption", "The client says ok: the order is there");
  await stage("put", "draft", "ok c bon, on y va");
  await stage("show", "dashboard", "Owner's dashboard");
  await pause(400);
  const third = await clientSends(RANIA, "ok c bon, on y va");
  await pause(400);
  await stage("bubble", third.answer);
  await news();
  const order = owner.locator("main li").filter({ hasText: RANIA.name });
  await order.waitFor();
  assert.match(await order.innerText(), /11\s100/);
  await pause(2300);

  await page.evaluate(() => document.getElementById("chat").classList.add("away"));
  await pause(300);
  await stage("put", "chat", "");
  for (const message of samirChat) await stage("bubble", message);
  await stage("put", "draft", "tdirli remise 20% ?");
  await stage("put", "caption", "A discount? The agent asks the owner first");
  await page.evaluate(() => document.getElementById("chat").classList.remove("away"));
  await owner.locator('nav a[href="/review"]').evaluate((link) => link.click());
  await pause(900);
  await clientSends(SAMIR, "tdirli remise 20% ?", false);
  await until("held reply", async () => (await api("/api/v1/quotes?status=pending")).data.length);
  await pause(300);
  await news();
  await owner.getByRole("textbox", { name: "Votre réponse sur WhatsApp" }).waitFor();
  await pause(3000);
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
