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
const one = async (x) =>
  (await sql("SELECT * FROM school WHERE login=?", x)).rows[0];
const day = (n = 0) =>
  new Date(Date.now() + 18000000 + n * 86400000).toISOString().slice(0, 10);
const empty = () => ({ people: [], books: [], loans: [] });
const requireOk = (ok, msg = "Ma’lumotni tekshiring") => {
  if (!ok) throw new Error(msg);
};
function field(v, max = 120) {
  requireOk(typeof v === "string" && v.trim() && v.length <= max);
  return v.trim();
}
function date(s) {
  requireOk(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      Date.parse(s) > 0 &&
      new Date(s).toISOString().startsWith(s),
    "Sana noto‘g‘ri",
  );
  return s;
}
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
  const d = empty();
  for (const group of [
    "5A",
    "5B",
    "6A",
    "7A",
    "8B",
    "9A",
    "O‘qituvchi",
    "Xodim",
  ]) {
    for (const [i, name] of [
      "Baxromov Sarvar",
      "Azimova Malika",
      "Karimov Akmal",
      "Aliyeva Madina",
      "Sobirov Jasur",
      "Umarova Lola",
      "Rasulov Temur",
      "Ismoilova Zilola",
    ].entries()) {
      d.people.push({
        id: uid(),
        name:
          group === "5A"
            ? name
            : name.split(" ")[0] +
              " " +
              [
                "Amir",
                "Zebo",
                "Oybek",
                "Lola",
                "Kamol",
                "Saida",
                "Ali",
                "Nodira",
              ][(i + 2 * d.people.length) % 8],
        group,
        key: "P" + (100 + d.people.length),
      });
    }
  }
  for (const [i, title] of [
    "O‘tkan kunlar",
    "Shum bola",
    "Kichkina shahzoda",
    "Sariq devni minib",
    "Ikki eshik orasi",
    "Dunyoning ishlari",
    "Yulduzli tunlar",
    "Mehrobdan chayon",
    "Alkimyogar",
    "Bolalik",
    "Kecha va kunduz",
    "Ufq",
  ].entries()) {
    for (let j = 0; j < 4; j++) {
      const code = String(1001 + i * 4 + j);
      d.books.push({
        code,
        title,
        author: [
          "Abdulla Qodiriy",
          "G‘afur G‘ulom",
          "Antuan de Sent-Ekzyuperi",
          "Xudoyberdi To‘xtaboyev",
          "O‘tkir Hoshimov",
          "O‘tkir Hoshimov",
          "Pirimqul Qodirov",
          "Abdulla Qodiriy",
          "Paulo Koelo",
          "Oybek",
          "Cho‘lpon",
          "Said Ahmad",
        ][i],
      });
      if (j === 0 || j === 1)
        d.loans.unshift({
          id: uid(),
          code,
          person: d.people[(i * 5 + j) % 64].id,
          start: day(-i * 2),
          due: day(14 - i * 2),
          ...(j ? { end: day(-i), condition: "Yaxshi" } : {}),
        });
    }
  }
  await create("demo", "24-maktab", uid(), null, d);
}
const attempts = new Map();
const files = {
  "/": "index.html",
  "/app.js": "app.js",
  "/style.css": "style.css",
  "/icons.js": "node_modules/lucide/dist/umd/lucide.min.js",
  "/scan.js": "node_modules/@zxing/browser/umd/zxing-browser.min.js",
  "/csv.js": "node_modules/papaparse/papaparse.min.js",
};
for (let w of [400, 600, 700, 800])
  files["/" + w + ".woff2"] =
    "node_modules/@fontsource/manrope/files/manrope-latin-" +
    w +
    "-normal.woff2";
function change(d, b) {
  const { people, books, loans } = d;
  if (b.op === "people") {
    requireOk(Array.isArray(b.rows) && b.rows.length && b.rows.length <= 5000);
    const index = new Map(people.map((p) => [p.key, p]));
    for (const r of b.rows) {
      const key = field(r.key, 64),
        name = field(r.name),
        group = field(r.group, 32);
      const p = index.get(key) || { id: uid(), key };
      if (!index.has(key)) {
        people.push(p);
        index.set(key, p);
      }
      Object.assign(p, { name, group });
      if (r.photo) {
        requireOk(
          /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(r.photo) &&
            r.photo.length < 90000,
        );
        p.photo = r.photo;
      }
    }
  } else if (b.op === "history") {
    requireOk(
      Array.isArray(b.rows) && b.rows.length > 0 && b.rows.length <= 5000,
    );
    const keys = new Map(people.map((p) => [p.key, p.id]));
    const codes = new Set(books.map((x) => x.code));
    const seen = new Set(loans.map((l) => l.external));
    for (const r of b.rows) {
      const external = field(r.id),
        person = keys.get(field(r.key)),
        code = field(r.code);
      requireOk(
        person && codes.has(code),
        "Tarixdagi ID yoki inventar kodi topilmadi",
      );
      const start = date(r.start),
        due = date(r.due),
        end = date(r.end);
      requireOk(
        start <= end &&
          start <= due &&
          end <= day() &&
          ["Yaxshi", "Eskirgan", "Shikastlangan"].includes(r.condition),
        "Tarix sanasi yoki kitob holati xato",
      );
      requireOk(!seen.has(external), "Tarix ID takrorlangan");
      seen.add(external);
      loans.push({
        id: uid(),
        external,
        person,
        code,
        start,
        due,
        end,
        condition: r.condition,
        late: Math.max(0, (Date.parse(end) - Date.parse(due)) / 86400000),
      });
    }
  } else if (b.op === "book") {
    const code = field(b.code, 64);
    requireOk(!books.some((x) => x.code === code), "Bu inventar kodi mavjud");
    books.unshift({
      code,
      title: field(b.title),
      author: field(b.author),
      isbn: b.isbn ? field(b.isbn, 32) : "",
    });
  } else if (b.op === "give") {
    const p = people.find((x) => x.id === b.person);
    requireOk(
      p && books.some((x) => x.code === b.code),
      "Kitob yoki kitobxon topilmadi",
    );
    requireOk(
      !loans.some(
        (l) =>
          l.code === b.code &&
          (!l.end || l.resolution === "Hisobdan chiqarildi"),
      ),
      "Nusxa band yoki hisobdan chiqarilgan",
    );
    requireOk(
      !loans.some(
        (l) => l.person === p.id && !l.end && (l.lost || l.due < day()),
      ),
      "Kitobxon vaqtincha bloklangan",
    );
    requireOk(date(b.due) >= day(), "Muddat o‘tgan");
    loans.unshift({
      id: uid(),
      person: p.id,
      code: b.code,
      start: day(),
      due: b.due,
    });
  } else {
    const l = loans.find((l) => l.id === b.id && !l.end);
    requireOk(l, "Ochiq qarz topilmadi");
    const note = b.note ? field(b.note, 500) : "";
    if (b.op === "lost") {
      requireOk(!l.lost);
      l.lost = day();
      l.lostNote = note;
      return;
    }
    requireOk(
      b.op === "return" &&
        ["Yaxshi", "Eskirgan", "Shikastlangan", "Hisobdan chiqarildi"].includes(
          b.condition,
        ),
    );
    if (b.condition === "Hisobdan chiqarildi") {
      requireOk(l.lost && note, "Yo‘qotish qanday qoplanganini yozing");
      l.resolution = b.condition;
    }
    Object.assign(l, {
      end: day(),
      condition: b.condition,
      note,
      late: Math.max(0, (Date.parse(day()) - Date.parse(l.due)) / 86400000),
    });
  }
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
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
        new URL(req.headers.origin).host !== req.headers.host)
    )
      return send({}, 403);
    let raw = "";
    req.setEncoding("utf8");
    for await (const c of req) {
      raw += c;
      requireOk(raw.length < 1500000);
    }
    const b = raw ? JSON.parse(raw) : req.body,
      token = req.headers.cookie?.match(/(?:^|; )sid=([\w-]+)/)?.[1];
    if (b.op === "logout") {
      await sql("DELETE FROM sessions WHERE token=?", token || "");
      return send({});
    }
    if (b.op === "login" || b.op === "setup") {
      const ip = process.env.VERCEL
          ? req.headers["x-forwarded-for"]
          : req.socket.remoteAddress,
        now = Date.now();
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
          (row.login === "demo" ||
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
        schools: (
          await sql(
            "SELECT login,name,expiry FROM school WHERE login NOT IN ('admin','demo')",
          )
        ).rows,
      });
    }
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
    const d = JSON.parse(row.data);
    if (b.op !== "read") {
      requireOk(b.rev === row.rev, "Ma’lumot yangilandi. Qayta tekshiring");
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
