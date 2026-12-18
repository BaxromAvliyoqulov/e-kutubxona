import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
const server = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    DATABASE_URL: "",
    VERCEL: "",
    PORT: 3189,
    DB: ":memory:",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await new Promise((r) => server.stdout.once("data", r));
  const url = "http://127.0.0.1:3189",
    password = randomUUID();
  function client() {
    let cookie = "",
      account = "";
    return async (op, b = {}, status = 200) => {
      if (op === "login" || op === "setup") account = b.login;
      const r = await fetch(url + "/api", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify({ op, account, ...b }),
      });
      if (r.headers.has("set-cookie"))
        cookie = r.headers.get("set-cookie").split(";")[0];
      const x = await r.json();
      assert.equal(r.status, status, x.error);
      return x;
    };
  }
  const root = client(),
    a = client(),
    b = client();
  await root("setup", { login: "admin", password });
  for (const [login, call] of [
    ["one", a],
    ["two", b],
  ]) {
    await root("create", { login, password, name: login });
    await call("login", { login, password });
  }
  let x = await a("people", {
    rev: 0,
    rows: [{ key: "1", name: "Ali", group: "5A" }],
  });
  assert.equal((await b("read")).people.length, 0);
  x = await a("book", { rev: 1, title: "Kitob", author: "Ali", code: "123" });
  const give = { person: x.people[0].id, code: "123", due: x.due, rev: 2 };
  x = await a("give", give);
  await a("give", give, 400);
  await a("give", { ...give, rev: 3 }, 400);
  const id = x.loans[0].id;
  await a("lost", { id, rev: 3 });
  await a("book", { rev: 4, title: "Kitob", author: "Ali", code: "456" });
  await a("give", { ...give, rev: 5, code: "456" }, 400);
  await a("return", {
    id,
    rev: 5,
    condition: "Hisobdan chiqarildi",
    note: "Qoplandi",
  });
  await a("give", { ...give, rev: 6, code: "456" });
  await root("renew", { login: "one", expiry: "2020-01-01" });
  await a("read", {}, 401);
  await client()("read", {}, 401);
  await b(
    "people",
    { account: "one", rev: 0, rows: [{ key: "2", name: "Test", group: "6A" }] },
    400,
  );
  await b("renew", { account: "two", login: "one", rev: 0 }, 403);
  await root("people", { rows: [] }, 403);
  const cross = await fetch(url + "/api", {
    method: "POST",
    headers: {
      Origin: "https://example.org",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ op: "read" }),
  });
  assert.equal(cross.status, 403);
  const invalid = await fetch(url + "/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{",
  });
  assert.equal(invalid.status, 400);
  await root("password", { login: "two", password: randomUUID() });
  await b("read", {}, 401);
  await root("logout");
  await root("read", {}, 401);
  console.log(
    "Tenant, role, invalid request, origin and revoked-session checks OK",
  );

  console.log("API OK");
  browser = await chromium.launch({ channel: "msedge" });
  const errors = [];
  async function open(width) {
    const p = await browser.newPage({ viewport: { width, height: 850 } });
    p.setDefaultTimeout(4500);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    await p.goto(url);
    await p.getByText("Demo maktabni ko‘rish").click();
    await p.locator(".metrics").waitFor();
    return p;
  }
  const desktop = await open(1440),
    mobile = await open(390);
  for (const p of [desktop, mobile]) {
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.env.PREVIEW)
      await p.screenshot({ path: "preview" + p.viewportSize().width + ".png" });
  }
  const click = (p, s) => p.locator(s).first().click();
  await click(desktop, "aside [data-a=classes]");
  await click(desktop, '[data-v="5A"]');
  await desktop.getByText("Baxromov Sarvar", { exact: false }).first().click();
  await click(desktop, "[data-a=issue]");
  await desktop.fill("[name=code]", "1003");
  await click(desktop, ".submit");
  await desktop.getByText("Kitob berildi", { exact: true }).waitFor();
  await mobile.waitForFunction(
    () =>
      document.querySelector(".metrics button:nth-child(3) strong")
        .innerText === "13",
    null,
    { timeout: 8000 },
  );
  await click(mobile, ".bottom [data-a=take]");
  await mobile.fill("[name=code]", "1003");
  await click(mobile, ".submit");
  await mobile.getByText("Eskirgan").click();
  await click(mobile, ".submit");
  await mobile.getByText("Qarz yopildi").waitFor();
  await mobile.reload();
  await mobile.locator(".metrics").waitFor();
  assert.equal(
    await mobile.locator(".metrics button:nth-child(3) strong").innerText(),
    "12",
  );
  // Feed Code 128 C (1003) through the real browser decoder, replacing only the physical camera.
  await mobile.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 480;
      const ctx = c.getContext("2d");
      const draw = () => {
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 640, 480);
        ctx.fillStyle = "black";
        let x = 92;
        Array.from("2112322213121212232232112331112").forEach((n, i) => {
          if (i % 2 === 0) ctx.fillRect(x, 130, 8 * Number(n), 220);
          x += 8 * Number(n);
        });
      };
      const stream = c.captureStream(12);
      window.testTrack = stream.getVideoTracks()[0];
      const tick = setInterval(
        () =>
          window.testTrack.readyState === "ended"
            ? clearInterval(tick)
            : draw(),
        80,
      );
      draw();
      return stream;
    };
  });
  await click(mobile, ".bottom [data-a=give]");
  await click(mobile, "[data-a=person]");
  await click(mobile, "[data-a=camera]");
  await mobile
    .getByText("Kitob berildi", { exact: true })
    .waitFor({ timeout: 10000 });
  assert.equal(
    await mobile.evaluate(() => window.testTrack.readyState),
    "ended",
  );
  await click(mobile, ".bottom [data-a=take]");
  await click(mobile, "[data-a=camera]");
  await mobile.locator("form#return").waitFor({ timeout: 10000 });
  assert.equal(
    await mobile.evaluate(() => window.testTrack.readyState),
    "ended",
  );
  await click(mobile, ".submit");
  await mobile.getByText("Qarz yopildi").waitFor();
  console.log("Code 128 scan and camera shutdown OK");

  assert.deepEqual(errors, []);
  console.log("Edge desktop + mobile OK");
} finally {
  await browser?.close();
  server.kill();
}
