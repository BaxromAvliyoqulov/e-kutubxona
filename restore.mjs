import { privateDecrypt, createDecipheriv } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { tables } from "./backup.mjs";
import { initialize } from "./storage.mjs";
import pg from "pg";
const [source, keyfile] = process.argv.slice(2);
if (!source || !keyfile)
  throw Error("Usage: node restore.mjs archive.ekb key.pem");
async function download() {
  const { get } = await import("@vercel/blob");
  const r = await get(source, { access: "private", useCache: false });
  return Buffer.from(await new Response(r.stream).arrayBuffer());
}
const b = source.startsWith("library/v1/")
  ? await download()
  : readFileSync(source);
if (b.subarray(0, 4).toString() !== "EK01") throw Error("Archive version");
const k = privateDecrypt(
  { key: readFileSync(keyfile), oaepHash: "sha256" },
  b.subarray(4, 388),
);
const c = createDecipheriv("aes-256-gcm", k, b.subarray(388, 400));
c.setAuthTag(b.subarray(400, 416));
const data = JSON.parse(
  gunzipSync(Buffer.concat([c.update(b.subarray(416)), c.final()])),
);
const url = process.env.RESTORE_DATABASE_URL;
let db;
if (url) {
  db = new pg.Client({ connectionString: url });
  await db.connect();
} else {
  const { PGlite } = await import("@electric-sql/pglite");
  db = new PGlite();
}
const exec = (q) => (url ? db.query(q) : db.exec(q));
try {
  await exec("BEGIN");
  // Refuse existing databases. Never use the application DATABASE_URL.
  if (
    (
      await db.query(
        "select 1 from pg_tables where schemaname='public' limit 1",
      )
    ).rows.length
  )
    throw Error("Empty database required");
  await exec(
    "CREATE TABLE school(login TEXT PRIMARY KEY,name TEXT,secret TEXT,expiry TEXT,data TEXT,rev INTEGER DEFAULT 0);CREATE TABLE payment(reference TEXT PRIMARY KEY,account TEXT REFERENCES school(login),amount BIGINT,paid TEXT,until_day TEXT)",
  );
  await initialize({ query: exec });
  for (const t of tables) {
    const items = data[t];
    for (let i = 0; i < items.length; i += 500)
      await db.query(
        "INSERT INTO " +
          t +
          " SELECT * FROM jsonb_populate_recordset(NULL::" +
          t +
          ",$1::jsonb)",
        ["[" + items.slice(i, i + 500).join(",") + "]"],
      );
    const count = (await db.query("SELECT count(*)::int n FROM " + t)).rows[0]
      .n;
    if (count !== items.length) throw Error("Count mismatch");
    console.log(t, count);
  }
  await exec(
    "SELECT setval(pg_get_serial_sequence('library_record','seq'),COALESCE(max(seq),0)+1,false) FROM library_record",
  );
  await exec("COMMIT");
  console.log(data.day, url ? "Restored" : "Temporary recovery verified");
} catch (e) {
  await exec("ROLLBACK");
  throw Error(e.code || "Recovery failed; verify empty target and format");
} finally {
  if (url) await db.end();
  else await db.close();
}
