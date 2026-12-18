import {
  sample,
  day,
  empty,
  requireOk,
  field,
  date,
  change,
} from "./domain.mjs";
import { initialize, limit, page, save } from "./storage.mjs";
import { DatabaseSync } from "node:sqlite";
import {
  randomUUID as uid,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import pg from "pg";
const cloud = !!process.env.DATABASE_URL;
if (process.env.VERCEL && !cloud) throw Error("Missing database");
const db = cloud
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 })
  : new DatabaseSync(process.env.DB || "library.sqlite");
async function sql(query, ...values) {
  if (cloud) {
    let i = 0;
    const result = await db.query(
      query.replaceAll("?", () => "$" + ++i),
      values,
    );
    return { rows: result.rows, changes: result.rowCount };
  }
  const stmt = db.prepare(query);
  return query.startsWith("SELECT")
    ? { rows: stmt.all(...values) }
    : stmt.run(...values);
}
await sql(
  "CREATE TABLE IF NOT EXISTS school(login TEXT PRIMARY KEY,name TEXT,secret TEXT,expiry TEXT,data TEXT,rev INTEGER DEFAULT 0)",
);
await sql(
  "CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,account TEXT,expires BIGINT)",
);
if (cloud) await initialize(db);
await sql(
  "CREATE TABLE IF NOT EXISTS payment(reference TEXT PRIMARY KEY, account TEXT REFERENCES school(login),amount BIGINT,paid TEXT,until_day TEXT)",
);
const one = async (x) =>
  (await sql("SELECT * FROM school WHERE login=?", x)).rows[0];
const hash = (p, s = uid()) => s + ":" + scryptSync(p, s, 32).toString("hex");
async function create(login, name, password, expiry, data = empty()) {
  requireOk(
    /^[a-z0-9_.-]{3,40}$/.test(login) && !(await one(login)),
    "Login band yoki noto‘g‘ri",
  );
  requireOk(field(password, 128).length >= 10, "Parol kamida 10 belgi bo‘lsin");
  await sql(
    "INSERT INTO school VALUES(?,?,?,?,?,0) ON CONFLICT DO NOTHING",
    login,
    field(name),
    hash(password),
    expiry,
    JSON.stringify(data),
  );
}
if (cloud && process.env.ADMIN_HASH)
  await sql(
    "INSERT INTO school VALUES('admin','Super admin',?,NULL,?,0) ON CONFLICT DO NOTHING",
    process.env.ADMIN_HASH,
    JSON.stringify(empty()),
  );
if (!(await sql("SELECT login FROM school WHERE login='demo'")).rows.length) {
  const d = sample();
  await create("demo", "24-maktab", uid(), null, d);
}
const attempts = new Map();
const files = {
  "/": "index.html",
  "/app.js": "app.js",
  "/style.css": "style.css",
  "/icons.js": "node_modules/lucide/dist/umd/lucide.min.js",
  "/scan.js": "node_modules/@zxing/browser/umd/zxing-browser.min.js",
  "/excel.js": "node_modules/read-excel-file/bundle/read-excel-file.min.js",
  "/csv.js": "node_modules/papaparse/papaparse.min.js",
};
for (let w of [400, 600, 700, 800])
  files["/" + w + ".woff2"] =
    "node_modules/@fontsource/manrope/files/manrope-latin-" +
    w +
    "-normal.woff2";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
  );
  const send = (v, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(v));
  };
  try {
    if (!process.env.VERCEL && Object.hasOwn(files, req.url)) {
      const file = files[req.url];
      res.setHeader(
        "Content-Type",
        {
          js: "text/javascript",
          html: "text/html",
          css: "text/css",
          woff2: "font/woff2",
        }[file.split(".").pop()],
      );
      return res.end(readFileSync(file));
    }
    if (
      req.method != "POST" ||
      req.headers["content-type"] !== "application/json" ||
      (req.headers.origin &&
        req.headers.origin !==
          (cloud ? "https://" : "http://") + req.headers.host)
    )
      return send({}, 403);
    let raw = "";
    req.setEncoding("utf8");
    for await (const c of req) {
      raw += c;
      requireOk(raw.length < 1500000);
    }
    let payload;
    try {
      payload = raw ? JSON.parse(raw) : req.body;
    } catch {
      return send({ error: "JSON xato" }, 400);
    }
    requireOk(payload && typeof payload.op === "string");
    const b = payload,
      token = req.headers.cookie?.match(/(?:^|; )sid=([\w-]+)/)?.[1];
    if (b.op === "logout") {
      res.setHeader(
        "Set-Cookie",
        "sid=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict",
      );
      await sql("DELETE FROM sessions WHERE token=?", token || "");
      return send({});
    }
    if (b.op === "login" || b.op === "setup") {
      const ip = process.env.VERCEL
          ? req.headers["x-forwarded-for"]
          : req.socket.remoteAddress,
        now = Date.now();
      if (cloud)
        requireOk(
          await limit(db, "login:" + ip, 20),
          "Bir daqiqadan so‘ng urining",
        );
      const tries = (attempts.get(ip) || []).filter((t) => now - t < 60000);
      requireOk(tries.length < 15, "Bir daqiqadan so‘ng urining");
      attempts.set(ip, [...tries, now]);
      if (b.op === "setup") {
        requireOk(!cloud && ip === "127.0.0.1" && !(await one("admin")));
        await create("admin", "Super admin", b.password, null);
      }
      const row = await one(field(b.login, 40));
      requireOk(
        row &&
          ((!cloud && row.login === "demo") ||
            timingSafeEqual(
              Buffer.from(row.secret),
              Buffer.from(
                hash(field(b.password, 128), row.secret.split(":")[0]),
              ),
            )),
        "Login yoki parol xato",
      );
      const sid = uid();
      await sql("DELETE FROM sessions WHERE expires<?", now);
      await sql(
        "INSERT INTO sessions VALUES(?,?,?)",
        sid,
        row.login,
        now + 43200000,
      );
      res.setHeader(
        "Set-Cookie",
        "sid=" +
          sid +
          "; HttpOnly; SameSite=Strict; Path=/" +
          (cloud ? "; Secure" : ""),
      );
      return send({});
    }
    const s =
      token &&
      (await sql("SELECT * FROM sessions WHERE token=?", token)).rows[0];
    if (!s || s.expires < Date.now())
      return send({ setup: !cloud && !(await one("admin")) }, 401);
    const row = await one(s.account);
    if (row.login === "admin") {
      if (cloud && b.op === "checkBackup" && b.account === "admin") {
        const { run } = await import("./backup-status.mjs");
        return send(await run(db, { manual: true }));
      }
      if (cloud && b.op === "exportBackup" && b.account === "admin") {
        const { archive } = await import("./vault.mjs");
        const client = await db.connect();
        try {
          const { bytes } = await archive(client);
          res.setHeader("Content-Type", "application/octet-stream");
          return res.end(bytes);
        } finally {
          client.release();
        }
      }
      if (!["read", "create", "renew", "password", "payment"].includes(b.op))
        return send({ error: "Amal taqiqlangan" }, 403);
      requireOk(b.op === "read" || b.account === "admin", "Sessiya almashdi");

      if (b.op === "payment") {
        const ref = field(b.reference, 80),
          amount = Number(b.amount);
        requireOk(
          Number.isSafeInteger(amount) &&
            amount > 0 &&
            !["admin", "demo"].includes(b.login),
        );
        const school = await one(field(b.login, 40));
        requireOk(school?.expiry, "Avval obuna muddatini belgilang");
        const until = date(b.expiry);
        const previous = (
          await sql("SELECT * FROM payment WHERE reference=?", ref)
        ).rows[0];
        if (previous)
          requireOk(
            previous.account === b.login &&
              previous.until_day === until &&
              Number(previous.amount) === amount,
            "Kvitansiya band",
          );
        else {
          requireOk(
            until > school.expiry && until >= day(),
            "Yangi muddat avvalgisidan keyin bo‘lsin",
          );
          if (cloud) {
            const r = await sql(
              "WITH changed AS (UPDATE school SET expiry=? WHERE login=? AND expiry=? RETURNING login) INSERT INTO payment(reference,account,amount,paid,until_day) SELECT ?,login,?,?,? FROM changed",
              until,
              b.login,
              school.expiry,
              ref,
              amount,
              day(),
              until,
            );
            requireOk(r.changes === 1, "Muddat o‘zgardi, yangilang");
          } else {
            db.exec("BEGIN IMMEDIATE");
            try {
              db.prepare("INSERT INTO payment VALUES(?,?,?,?,?)").run(
                ref,
                b.login,
                amount,
                day(),
                until,
              );
              requireOk(
                db
                  .prepare(
                    "UPDATE school SET expiry=? WHERE login=? AND expiry=?",
                  )
                  .run(until, b.login, school.expiry).changes === 1,
              );
              db.exec("COMMIT");
            } catch (e) {
              db.exec("ROLLBACK");
              throw e;
            }
          }
        }
      }
      if (b.op === "create")
        await create(
          field(b.login, 40),
          b.name,
          b.password,
          b.expiry ? date(b.expiry) : null,
        );
      if (b.op === "renew" || b.op === "password") {
        requireOk(!["admin", "demo"].includes(b.login) && (await one(b.login)));
        if (b.op === "renew")
          await sql(
            "UPDATE school SET expiry=? WHERE login=?",
            b.expiry ? date(b.expiry) : null,
            b.login,
          );
        else {
          requireOk(field(b.password, 128).length >= 10);
          await sql(
            "UPDATE school SET secret=? WHERE login=?",
            hash(b.password),
            b.login,
          );
          await sql("DELETE FROM sessions WHERE account=?", b.login);
        }
      }
      return send({
        admin: true,
        payments: (
          await sql(
            "SELECT * FROM payment ORDER BY paid DESC,reference DESC LIMIT 50",
          )
        ).rows,
        account: "admin",
        schools: (
          await sql(
            "SELECT login,name,expiry FROM school WHERE login NOT IN ('admin','demo')",
          )
        ).rows,
      });
    }
    if (
      ![
        "read",
        "people",
        "book",
        "history",
        "give",
        "return",
        "lost",
        "photo",
      ].includes(b.op)
    )
      return send({ error: "Amal taqiqlangan" }, 403);
    if (row.expiry && row.expiry < day())
      return send({ error: "Abonent muddati tugagan" }, 401);
    if (
      b.op === "read" &&
      b.rev === row.rev &&
      b.today === day() &&
      b.account === row.login
    )
      return send({ same: true });
    requireOk(
      b.op === "read" || b.account === row.login,
      "Sessiya o‘zgardi, sahifani yangilang",
    );
    if (cloud && row.login !== "demo") {
      const meta = () => ({
        account: row.login,
        name: row.name,
        rev: row.rev,
        today: day(),
        due: day(14),
      });
      if (b.op === "photo") {
        const r = await sql(
          "SELECT jpeg FROM library_photo WHERE school_id=? AND photo_id=?",
          row.login,
          field(b.id),
        );
        return send({ jpeg: r.rows[0]?.jpeg });
      }
      if (b.op !== "read") {
        requireOk(b.rev === row.rev, "Ma’lumot yangilandi. Qayta tekshiring");
        row.today = day();
        await save(db, row, b, change, requireOk);
        return send({ ...meta(), updated: true });
      }
      if (b.cursor && b.snapshot !== row.rev) return send({ restart: true });
      return send({ ...meta(), ...(await page(db, row, b)) });
    }
    const d = JSON.parse(row.data);
    if (b.op !== "read") {
      requireOk(b.rev === row.rev, "Ma’lumot yangilandi. Qayta tekshiring");
      if (cloud && row.login === "demo") {
        requireOk(
          !["people", "history"].includes(b.op) ||
            (b.rows?.length === 1 && !b.rows[0].photo),
          "Ommaviy import va rasm faqat shaxsiy maktabda ishlaydi",
        );
        requireOk(
          await limit(db, "demo:" + req.headers["x-forwarded-for"], 30),
          "Bir daqiqadan so‘ng urining",
        );
      }
      change(d, b);
      requireOk(
        Buffer.byteLength(JSON.stringify(d)) < 3800000,
        "Pilot hajm chegarasiga yetildi",
      );
      // One revision per school prevents concurrent scans from overwriting each other.
      requireOk(
        (
          await sql(
            "UPDATE school SET data=?,rev=rev+1 WHERE login=? AND rev=?",
            JSON.stringify(d),
            row.login,
            row.rev,
          )
        ).changes === 1,
      );
      row.rev++;
    }
    send({
      ...d,
      account: row.login,
      name: row.name,
      demo: row.login === "demo",
      rev: row.rev,
      today: day(),
      due: day(14),
    });
  } catch (e) {
    if (e.constructor === Error && !e.code)
      return send({ error: e.message }, 400);
    const id = randomBytes(5).toString("hex");
    console.error(id, e.name, e.code);
    send({ error: "Xatolik " + id }, 500);
  }
}
if (!process.env.VERCEL)
  createServer(handler).listen(
    Number(process.env.PORT || 3101),
    "127.0.0.1",
    () => console.log("E-kutubxona tayyor"),
  );
