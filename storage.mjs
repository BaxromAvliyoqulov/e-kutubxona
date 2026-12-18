// Production PostgreSQL. Each operation commits its revision, records and audit event together.
export async function initialize(db) {
  await db.query(`CREATE TABLE IF NOT EXISTS library_record(
 school_id text REFERENCES school(login),kind text, record_id text, payload jsonb NOT NULL,
 revision int NOT NULL, seq bigserial, PRIMARY KEY(school_id,kind,record_id));
 CREATE INDEX IF NOT EXISTS record_page ON library_record(school_id,revision,seq);
 CREATE UNIQUE INDEX IF NOT EXISTS open_copy ON library_record(school_id,(payload->>'code')) WHERE kind='loans' AND payload->>'end' IS NULL;
 CREATE TABLE IF NOT EXISTS library_photo(school_id text,photo_id text, jpeg text NOT NULL, PRIMARY KEY(school_id,photo_id));
 CREATE TABLE IF NOT EXISTS library_event(school_id text,revision int,operation text,created_at timestamptz DEFAULT now(),PRIMARY KEY(school_id,revision));
 CREATE TABLE IF NOT EXISTS library_rate(bucket text PRIMARY KEY, hits int, expires timestamptz)`);
}
export async function limit(db, key, max) {
  const result = await db.query(
    `INSERT INTO library_rate VALUES($1,1,now()+interval '1 minute')
 ON CONFLICT(bucket) DO UPDATE SET hits=CASE WHEN library_rate.expires<now() THEN 1 ELSE library_rate.hits+1 END,
 expires=CASE WHEN library_rate.expires<now() THEN now()+interval '1 minute' ELSE library_rate.expires END RETURNING hits`,
    [key],
  );
  if (Math.random() < 0.02)
    await db.query("DELETE FROM library_rate WHERE expires<now()");
  return result.rows[0].hits <= max;
}
export async function page(db, row, b) {
  // Clients keep only committed pages. A concurrent update forces a fresh snapshot.
  const since = Number.isInteger(b.since) && b.since >= 0 ? b.since : -1;
  const cursor = Number.isSafeInteger(b.cursor) ? b.cursor : 0;
  const r = await db.query(
    `SELECT seq,kind,payload FROM library_record WHERE school_id=$1 AND revision>$2 AND revision<=$3 AND seq>$4 ORDER BY seq LIMIT 401`,
    [row.login, since, row.rev, cursor],
  );
  return {
    records: r.rows.slice(0, 400),
    cursor: r.rows.length > 400 ? Number(r.rows[399].seq) : null,
  };
}
export async function save(db, row, b, change, check) {
  const tx = await db.connect();
  try {
    await tx.query("BEGIN");
    const ok = await tx.query(
      "UPDATE school SET rev=rev+1 WHERE login=$1 AND rev=$2 AND (expiry IS NULL OR expiry >= $3) RETURNING rev",
      [row.login, row.rev, row.today],
    );
    check(ok.rowCount === 1, "Ma’lumot yangilandi. Qayta tekshiring");
    const rev = row.rev + 1;
    const data = { people: [], books: [], loans: [] },
      previous = new Map();
    const kinds =
      b.op === "people"
        ? ["people"]
        : b.op === "book"
          ? ["books"]
          : b.op === "give" || b.op === "history"
            ? ["people", "books", "loans"]
            : ["loans"];
    const records = await tx.query(
      "SELECT kind,record_id,payload FROM library_record WHERE school_id=$1 AND kind=ANY($2::text[])",
      [row.login, kinds],
    );
    for (const r of records.rows) {
      data[r.kind].push(r.payload);
      previous.set(r.kind + ":" + r.record_id, JSON.stringify(r.payload));
    }
    change(data, b);
    const edits = [];
    for (const kind of kinds)
      for (const item of data[kind]) {
        const id = item.id || item.code;
        if (previous.get(kind + ":" + id) === JSON.stringify(item)) continue;
        if (kind === "people" && item.photo?.startsWith("data:")) {
          await tx.query(
            "INSERT INTO library_photo VALUES($1,$2,$3) ON CONFLICT(school_id,photo_id) DO UPDATE SET jpeg=excluded.jpeg",
            [row.login, id, item.photo],
          );
          item.photo = "stored";
        }
        edits.push({ kind, id, payload: item });
      }
    await tx.query(
      `INSERT INTO library_record(school_id,kind,record_id,payload,revision)
 SELECT $1,t.kind,t.id,t.payload,$2 FROM jsonb_to_recordset($3::jsonb) AS t(kind text,id text,payload jsonb)
 ON CONFLICT(school_id,kind,record_id) DO UPDATE SET payload=excluded.payload,revision=excluded.revision`,
      [row.login, rev, JSON.stringify(edits)],
    );
    await tx.query(
      "INSERT INTO library_event(school_id,revision,operation) VALUES($1,$2,$3)",
      [row.login, rev, b.op],
    );
    await tx.query("COMMIT");
    row.rev = rev;
  } catch (e) {
    await tx.query("ROLLBACK");
    throw e;
  } finally {
    tx.release();
  }
}
