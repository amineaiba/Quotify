import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

import { chromium } from "playwright";

export const WEB_PORT = process.env.QUOTIFY_E2E_WEB_PORT ?? "5174";
export const APP = `http://localhost:${WEB_PORT}`;
export const API = `http://localhost:${process.env.QUOTIFY_E2E_API_PORT ?? "8010"}`;
export const PHONE = { width: 390, height: 844 };
export const LARGE = { width: 1280, height: 800 };
export const passed = [];

let browser;
export const open = async (options) => (browser = await chromium.launch(options));
export const close = async () => browser?.close();

export async function scenario(name, run) {
  try {
    await run();
  } catch (error) {
    throw new Error(`${name}\n${error.message}`);
  }
  passed.push(name);
  console.log(`ok  ${name}`);
}

/** A new browser with its own storage. `problems` collects console errors. */
export async function newPage(viewport, { lang, scale = 1, touch = false } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, isMobile: touch, hasTouch: touch, timezoneId: "Africa/Algiers" });
  context.setDefaultTimeout(6000);
  if (lang) await context.addInitScript((value) => localStorage.setItem("quotify-lang", value), lang);
  const page = await context.newPage();
  page.problems = [];
  page.on("console", (message) => message.type() === "error" && page.problems.push(`${page.url()}: ${message.text()}`));
  page.on("pageerror", (error) => page.problems.push(`${page.url()}: ${error.message}`));
  return page;
}

/** Page drawn and no loading placeholder left. */
export async function ready(page) {
  await page.locator("h1").first().waitFor();
  await page.waitForFunction(() => !document.querySelector(".animate-pulse"));
}

export async function visit(page, path) {
  await page.goto(APP + path);
  await ready(page);
}

export async function fillLogin(page) {
  await page.locator('input[type="email"]').fill("owner@example.com");
  await page.locator('input[type="password"]').fill("e2e-password");
  await page.locator('form button[type="submit"]').click();
}

export async function login(page) {
  await page.goto(`${APP}/login`);
  await fillLogin(page);
  await page.waitForURL("**/home");
  await ready(page);
}

/** Reads the API directly, to check what was stored. */
export async function apiClient() {
  const body = new URLSearchParams({ username: "owner@example.com", password: "e2e-password" });
  const { access_token } = await (await fetch(`${API}/api/v1/auth/jwt/login`, { method: "POST", body })).json();
  return async (path, init) => {
    const response = await fetch(API + path, {
      ...init,
      headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
    });
    return { status: response.status, data: await response.json() };
  };
}

export const sent = async () => (await fetch(`${API}/_e2e/sent`)).json();

let messageId = 0;
/** A client writes on WhatsApp: the real webhook, signed like Meta does it. */
export async function whatsapp(from, name, text) {
  const body = JSON.stringify({
    entry: [{ changes: [{ value: {
      metadata: { phone_number_id: "e2e-phone" },
      contacts: [{ wa_id: from, profile: { name } }],
      messages: [{ id: `wamid.${++messageId}`, from, type: "text", text: { body: text } }],
    } }] }],
  });
  const signature = createHmac("sha256", "e2e-app-secret").update(body).digest("hex");
  const response = await fetch(`${API}/api/v1/webhooks/whatsapp`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Hub-Signature-256": `sha256=${signature}` },
    body,
  });
  assert.equal(response.status, 200);
}

/** The agent answers after the webhook returns: poll until `check` gives something. */
export async function until(what, check) {
  for (let i = 0; i < 50; i++) {
    const found = await check();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`never happened: ${what}`);
}
