export const tables = [
  "school",
  "payment",
  "library_record",
  "library_photo",
  "library_event",
];
export async function backup(client) {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  try {
    await client.query("SELECT pg_advisory_xact_lock(731824519)");
    await client.query("CREATE SCHEMA IF NOT EXISTS library_backup");
    await client.query("REVOKE ALL ON SCHEMA library_backup FROM PUBLIC");
    await client.query(
      "CREATE TABLE IF NOT EXISTS library_backup.runs(day date PRIMARY KEY,created_at timestamptz DEFAULT now())",
    );
    await client.query(
      "CREATE TABLE IF NOT EXISTS library_backup.entries(day date REFERENCES library_backup.runs(day) ON DELETE CASCADE,kind text NOT NULL, payload jsonb NOT NULL)",
    );
    await client.query(
      "CREATE INDEX IF NOT EXISTS backup_day ON library_backup.entries(day,kind)",
    );
    const r = await client.query(
      "INSERT INTO library_backup.runs(day) VALUES ((now() AT TIME ZONE 'Asia/Tashkent')::date) ON CONFLICT DO NOTHING RETURNING day::text AS run",
    );
    const day = r.rows[0]?.run;
    if (day) {
      for (const table of tables) {
        // Names are fixed by the application. Sessions and transient throttling data are excluded.
        await client.query(
          "INSERT INTO library_backup.entries SELECT $1,$2,to_jsonb(t) FROM public." +
            table +
            " t",
          [day, table],
        );
        const check = await client.query(
          "SELECT (SELECT count(*) FROM public." +
            table +
            ") = (SELECT count(*) FROM library_backup.entries WHERE day=$1 AND kind=$2) AS ok",
          [day, table],
        );
        if (!check.rows[0].ok) throw Error("Backup count mismatch");
      }
      await client.query(
        "DELETE FROM library_backup.runs WHERE day IN (SELECT day FROM library_backup.runs ORDER BY day DESC OFFSET 7)",
      );
    }
    await client.query("COMMIT");
    return day || null;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }
}
