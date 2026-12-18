// A manual backup must never satisfy the scheduled run check.
export async function mark(pool, id, start, result = null) {
  await pool.query(`CREATE TABLE IF NOT EXISTS backup_heartbeat(
 slot int PRIMARY KEY CHECK(slot=1),run_id uuid NOT NULL,started bigint NOT NULL,
 finished bigint, succeeded boolean, notified boolean)`);
  await pool.query(
    `INSERT INTO backup_heartbeat VALUES(1,$1,$2,$3,$4,$5)
 ON CONFLICT(slot) DO UPDATE SET run_id=excluded.run_id, started=excluded.started,
 finished=excluded.finished,succeeded=excluded.succeeded,notified=excluded.notified
 WHERE backup_heartbeat.started<=excluded.started`,
    [
      id,
      start,
      result ? Date.now() : null,
      result?.ok ?? null,
      result?.notified ?? null,
    ],
  );
}
export async function tracked(pool, run, id) {
  const start = Date.now();
  // A missing monitoring table or connection should not prevent the backup itself.
  async function record(result) {
    try {
      await mark(pool, id, start, result);
    } catch {
      console.error("heartbeat_write_failed", { id });
    }
  }
  await record(null);
  const result = await run(pool);
  await record(result);
  return result;
}
