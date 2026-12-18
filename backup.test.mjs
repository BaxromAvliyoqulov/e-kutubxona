import { PGlite } from "@electric-sql/pglite";
import { backup, tables } from "./backup.mjs";
import assert from "node:assert/strict";
const db = new PGlite();
for (const t of tables)
  await db.exec(
    "CREATE TABLE " + t + "(id int); INSERT INTO " + t + " VALUES(1),(2)",
  );
assert(await backup(db));
assert.equal(await backup(db), null);
await db.exec(
  "INSERT INTO library_backup.runs(day) SELECT current_date-i FROM generate_series(2,10) i; UPDATE library_backup.runs SET day=day WHERE false",
);
const get = async (q) => (await db.query(q)).rows[0].n;
assert.equal(
  await get("SELECT count(*)::int n FROM library_backup.entries"),
  10,
);
assert.equal(
  await get(
    "SELECT sum((jsonb_populate_record(null::school,payload)).id)::int n FROM library_backup.entries WHERE kind='school'",
  ),
  3,
);
await db.exec("DELETE FROM library_backup.runs WHERE day>=current_date-1");
await backup(db);
assert.equal(await get("SELECT count(*)::int n FROM library_backup.runs"), 7);
await db.exec(
  "DELETE FROM library_backup.runs WHERE day>=current_date-1;DROP TABLE payment",
);
await assert.rejects(backup(db));
assert.equal(await get("SELECT count(*)::int n FROM library_backup.runs"), 6);
await db.close();
console.log("Daily backup, restore, retention, rollback OK");
