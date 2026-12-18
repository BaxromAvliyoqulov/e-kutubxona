import { notify } from "./telegram.mjs";
export { notify };
import { randomUUID } from "node:crypto";
import { archive } from "./vault.mjs";
const time = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Tashkent",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
export function message({ start, end, ok, stage, path, existing, manual, id }) {
  const stamp = (t) => time.format(t).replace(",", "");
  return [
    "<b>E-KUTUBXONA | e-kutubxona-two.vercel.app</b>",
    "<b>" +
      (manual ? "Qo‘lda tekshiruv" : "Kunlik zaxira") +
      " · " +
      stamp(end) +
      "</b>",
    "",
    ok
      ? existing
        ? "✅ Mavjud zaxira tekshirildi"
        : "✅ Zaxira muvaffaqiyatli saqlandi"
      : "❌ Zaxiralashda xatolik",
    "",
    "🕒 Toshkent vaqti (UTC+5)",
    "Jadval · har kuni 03:00",
    "Boshlanish · " + stamp(start),
    "Yakun · " + stamp(end),
    "Davomiyligi · " + ((end - start) / 1000).toFixed(1) + " soniya",
    "",
    ...(ok
      ? [
          "✓ Neon · kunlik nusxa mavjud",
          "✓ Vercel Blob · shifrlangan fayl o‘qildi",
          "📁 " + path.split("/").at(-1),
        ]
      : [
          "Bosqich · " + stage,
          "Tekshiruv ID · " + id,
          "Oxirgi zaxirani va server jurnalini tekshiring.",
        ]),
  ].join("\n");
}
export async function run(
  pool,
  { manual = false, save = archive, send = notify, log = console.error } = {},
) {
  const start = Date.now(),
    id = randomUUID();
  let client,
    stage = "Neon bazasiga ulanish",
    result;
  try {
    client = await pool.connect();
    stage = "Neon zaxirasini yaratish";
    const { path, sha256, existing } = await save(client, (s) => {
      stage = s;
    });
    result = { ok: true, path, sha256, existing };
  } catch {
    log("backup_failed", { id, stage });
    result = { ok: false, stage };
  } finally {
    client?.release();
  }
  const end = Date.now();
  try {
    const messageId = await send(
      message({ ...result, stage, start, end, id, manual }),undefined,!result.ok,
    );
    return { ...result, id, notified: true, messageId };
  } catch {
    log("telegram_delivery_unconfirmed", { id });
    return { ...result, id, notified: false };
  }
}

