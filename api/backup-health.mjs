import pg from "pg";
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 6000,
});
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).end();
  try {
    const table = (
      await pool.query("SELECT to_regclass('public.backup_heartbeat') AS name")
    ).rows[0].name;
    const last = table
      ? (
          await pool.query(
            "SELECT started,finished,succeeded,notified FROM backup_heartbeat WHERE slot=1",
          )
        ).rows[0]
      : null;
    return res.status(200).json({ version: 1, last: last || null });
  } catch {
    return res.status(503).json({ version: 1, error: "unavailable" });
  }
}
