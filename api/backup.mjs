import pg from "pg";
import { run } from "../backup-status.mjs";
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
  const result = await run(pool);
  return res
    .status(result.ok ? (result.notified ? 200 : 502) : 500)
    .json(result);
}
