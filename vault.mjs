import { put, get, list, del } from "@vercel/blob";
import {
  createCipheriv,
  publicEncrypt,
  randomBytes,
  createHash,
} from "node:crypto";
import { gzipSync } from "node:zlib";
import key from "./public-key.mjs";
import { backup, tables } from "./backup.mjs";
export function seal(data) {
  const aes = randomBytes(32),
    iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", aes, iv);
  const body = Buffer.concat([
    cipher.update(gzipSync(JSON.stringify(data))),
    cipher.final(),
  ]);
  return Buffer.concat([
    Buffer.from("EK01"),
    publicEncrypt({ key, oaepHash: "sha256" }, aes),
    iv,
    cipher.getAuthTag(),
    body,
  ]);
}
const digest = (x) => createHash("sha256").update(x).digest("hex");
export async function archive(client, stage = () => {}) {
  await backup(client);
  const { day } = (
    await client.query(
      "SELECT day::text AS day FROM library_backup.runs ORDER BY day DESC LIMIT 1",
    )
  ).rows[0];
  const path = "library/v1/" + day + ".ekb";
  const lookup = async () => {
    const r = await get(path, { access: "private", useCache: false });
    if (!r) return null;
    if (!r.stream) throw Error("Missing stream");
    return Buffer.from(await new Response(r.stream).arrayBuffer());
  };
  stage("Vercel Blob omborini tekshirish");
  let bytes = await lookup();
  const existing = Boolean(bytes);
  if (!bytes) {
    stage("Neon nusxasini olish va shifrlash");
    const data = { day };
    for (const t of tables)
      data[t] = (
        await client.query(
          "SELECT payload::text AS item FROM library_backup.entries WHERE day=$1 AND kind=$2",
          [day, t],
        )
      ).rows.map((r) => r.item);
    if (!data.school.length) throw Error("Empty snapshot");
    const encoded = seal(data);
    stage("Vercel Blob omboriga yozish");
    await put(path, encoded, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType: "application/octet-stream",
      multipart: encoded.length > 4500000,
    });
    stage("Yuklangan faylni tekshirish");
    bytes = await lookup();
    if (!bytes || digest(bytes) !== digest(encoded))
      throw Error("Upload verification failed");
  }
  if (bytes.subarray(0, 4).toString() !== "EK01" || bytes.length < 430)
    throw Error("Invalid archive");
  stage("Eski nusxalarni boshqarish");
  const { blobs } = await list({ prefix: "library/v1/" });
  const names = blobs
    .map((b) => b.pathname)
    .filter((p) => /^library\/v1\/\d{4}-\d\d-\d\d\.ekb$/.test(p))
    .sort()
    .reverse();
  if (names.includes(path) && names.length > 30) await del(names.slice(30));
  return { existing, bytes, path, sha256: digest(bytes) };
}
