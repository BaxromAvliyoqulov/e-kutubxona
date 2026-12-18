import assert from "node:assert/strict";
import { slot, check, report } from "./watchdog.mjs";
import { notify } from "./telegram.mjs";
const now = Date.parse("2026-12-18T23:12:00Z"),
  start = slot(now);
assert.equal(new Date(start).toISOString(), "2026-12-18T22:00:00.000Z");
const last = {
  started: start,
  finished: start + 5000,
  succeeded: true,
  notified: true,
};
for (const [r, want] of [
  [null, "missing"],
  [{ ...last, started: start - 86400000 }, "missing"],
  [{ ...last, finished: null }, "interrupted"],
  [{ ...last, notified: false }, "unreported"],
  [{ ...last, succeeded: false }, "reported"],
  [last, "ok"],
])
  assert.equal(check({ version: 1, last: r }, now), want);
assert.equal(check({}, now), "unavailable");
assert.match(report({ state: "missing" }, now), /19.12.2026.*04:12:00/);
process.env.TELEGRAM_ADMIN_ID = "fake";
process.env.TELEGRAM_BOT_TOKEN = "test";
const calls = [];
const request = async (url, options) => {
  calls.push([url.split("/").pop(), JSON.parse(options.body).message_id]);
  return {
    ok: true,
    json: async () => ({ ok: true, result: { message_id: 296 } }),
  };
};
await notify("status", request);
await notify("missing", request, true);
assert.deepEqual(calls, [
  ["editMessageText", 296],
  ["sendMessage", undefined],
]);
console.log("Watchdog scheduling, interruption and Telegram routing OK");
