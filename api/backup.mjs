import pg from "pg";
import { archive } from "../vault.mjs";
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
  connectionTimeoutMillis: 10000,
});
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (
    req.method !== "GET" ||
    !process.env.CRON_SECRET ||
    req.headers.authorization !== "Bearer " + process.env.CRON_SECRET
  )
    return res.status(401).end();
  let client;
  try {
    client = await pool.connect();
    const { path, sha256 } = await archive(client);
    return res.status(200).json({ ok: true, path, sha256 });
  } catch (e) {
    console.error("Daily backup failed", e.code);
    return res.status(500).json({ ok: false });
  } finally {
    client?.release();
  }
}
