import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { initialize, limit, page, save } from "./storage.mjs";
import { change, day, requireOk } from "./domain.mjs";
const pg = new PGlite();
const query = async (q, v) => {
  if (!v && q.includes(";")) return pg.exec(q);
  const r = await pg.query(q, v);
  return { ...r, rowCount: r.affectedRows };
};
const db = { query, connect: async () => ({ query, release() {} }) };
await pg.exec(
  "CREATE TABLE school(login text primary key, rev int, expiry text);INSERT INTO school VALUES('a',0,NULL),('b',0,NULL)",
);
await initialize(db);
const a = { login: "a", rev: 0, today: day() };
const commit = (b, r = a) => save(db, r, b, change, requireOk);
const rows = Array.from({ length: 1500 }, (_, i) => ({
  key: String(i),
  name: "Sinov " + i,
  group: "5A",
}));
rows[0].photo = "data:image/jpeg;base64,YWJj";
await commit({ op: "people", rows });
assert.equal((await page(db, { login: "b", rev: 1 }, {})).records.length, 0);
let cursor = 0,
  people = [];
do {
  const part = await page(db, a, { cursor });
  cursor = part.cursor;
  people.push(...part.records);
} while (cursor);
assert.equal(people.length, 1500);
assert.equal(people[0].payload.photo, "stored");
const person = people[0].payload.id;
await commit({ op: "book", code: "0001", title: "A", author: "B" });
const stale = { ...a };
const give = { op: "give", person, code: "0001", due: day(2) };
await commit(give);
await assert.rejects(commit(give, stale));
const delta = await page(db, a, { since: 2 });
assert.equal(delta.records.length, 1);
await commit({
  op: "return",
  id: delta.records[0].payload.id,
  condition: "Yaxshi",
});
await commit(give);
const history = {
  id: "h1",
  key: "0",
  code: "0001",
  start: day(-10),
  due: day(-6),
  end: day(-4),
  condition: "Eskirgan",
};
await assert.rejects(commit({ op: "history", rows: [history, history] }));
assert.equal(
  (await query("SELECT rev FROM school WHERE login='a'")).rows[0].rev,
  5,
);
await commit({ op: "history", rows: [history] });
assert.equal((await page(db, a, { since: 5 })).records[0].payload.late, 2);
assert.equal((await query("SELECT * FROM library_event")).rows.length, 6);
assert(await limit(db, "test", 1));
assert(!(await limit(db, "test", 1)));
await pg.close();
console.log("PostgreSQL OK");
