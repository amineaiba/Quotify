// Browser check on the real dashboard, API and Postgres. `SHOTS=1` also writes docs/screenshots.
// `node e2e/run.mjs demo` records the README demo instead.
import { spawn } from "node:child_process";

import { demo } from "./demo.mjs";
import { flows } from "./flows.mjs";
import { API, APP, close, open, passed, WEB_PORT } from "./helpers.mjs";
import { live } from "./live.mjs";
import { session } from "./session.mjs";
import { screenshots } from "./shots.mjs";
import { write } from "./write.mjs";
import { errorState, failedActions, sweeps } from "./sweeps.mjs";

const frontend = new URL("..", import.meta.url).pathname;
const root = new URL("../..", import.meta.url).pathname;
const children = [];

function start(command, args, cwd, env) {
  // Its own process group, so stopping it also stops what it started.
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, detached: true, stdio: ["ignore", "ignore", "inherit"] });
  children.push(child);
}

function stop() {
  for (const child of children) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // already gone
    }
  }
}

async function answers(url) {
  return fetch(url).then(() => true, () => false);
}

async function waitFor(url) {
  for (let i = 0; i < 100; i++) {
    if (await answers(url)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`nothing answers on ${url}`);
}

async function check() {
  if (process.env.SHOTS) await screenshots(`${root}docs/screenshots`);
  // The sweeps only read, so they run beside the flows.
  const results = await Promise.allSettled([flows(), sweeps()]);
  for (const result of results) if (result.status === "rejected") throw result.reason;
  await errorState();
  await failedActions();
  // A fresh browser: many dev-server pages run Chromium out of resources.
  await close();
  await open();
  // They use different clients, so they run side by side.
  const last = await Promise.allSettled([live(), session().then(write)]);
  for (const result of last) if (result.status === "rejected") throw result.reason;

  console.log(`\n${passed.length} scenarios passed in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => (stop(), process.exit(1)));
const started = Date.now();
// A hung step must not leave the servers running.
const timeout = setTimeout(() => {
  console.error("e2e timed out");
  stop();
  process.exit(1);
}, 90_000);

try {
  for (const url of [APP, API]) {
    if (await answers(url)) throw new Error(`${url} is already in use`);
  }
  start("uv", ["run", "python", "e2e/server.py"], root);
  start("node", ["node_modules/vite/bin/vite.js", "--port", WEB_PORT, "--strictPort"], frontend, { VITE_API_URL: API });
  await Promise.all([waitFor(`${API}/health`), waitFor(APP)]);
  if (process.argv[2] === "demo") {
    await demo(`${root}docs/demo.webp`);
  } else {
    await open();
    await check();
  }
} catch (error) {
  console.error(`\nFAILED: ${error.message}`);
  process.exitCode = 1;
} finally {
  clearTimeout(timeout);
  await close();
  stop();
}
