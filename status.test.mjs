import assert from "node:assert/strict";
import { message, run, notify } from "./backup-status.mjs";
const start = Date.parse("2026-12-18T22:00:01Z");
const text = message({
  start,
  end: start + 3100,
  ok: true,
  path: "library/v1/2026-12-19.ekb",
});
assert.match(text, /19.12.2026.*03:00:01/);
assert.match(text, /19.12.2026.*03:00:04/);
assert.match(text, /e-kutubxona-two.vercel.app/);
let output = "",
  logs = [],
  released = false;
const pool = {
  connect: async () => ({
    release() {
      released = true;
    },
  }),
};
const opts = {
  send: async (m) => {
    output = m;
    return 99;
  },
  log: (...args) => logs.push(args),
  save: async () => ({ path: "test.ekb", existing: true }),
};
const good = await run(pool, opts);
assert(good.notified && good.ok && released);
assert.match(output, /Mavjud zaxira/);
const failure = await run(pool, {
  ...opts,
  save: async (_, stage) => {
    stage("Blob");
    throw Error("secret-test");
  },
});
assert(
  !failure.ok &&
    failure.notified &&
    output.includes(failure.id) &&
    output.includes("Blob"),
);
assert(!JSON.stringify([logs, output]).includes("secret-test"));
const dbFailed = await run(
  {
    connect: async () => {
      throw Error("connection");
    },
  },
  opts,
);
assert(!dbFailed.ok && output.includes("Neon"));
const unavailable = await run(pool, {
  ...opts,
  send: async () => {
    throw Error("timeout");
  },
});
assert(unavailable.ok && !unavailable.notified);
process.env.TELEGRAM_ADMIN_ID = "test";
process.env.TELEGRAM_BOT_TOKEN = "fake";
await assert.rejects(
  notify(text, async () => ({ ok: true, json: async () => ({ ok: false }) })),
);
console.log("Time, success, failure, privacy, delivery tests OK");
