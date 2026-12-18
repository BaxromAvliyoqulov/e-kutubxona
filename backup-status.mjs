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
export async function notify(text, request = fetch) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_ADMIN_ID: chat } = process.env;
  if (!token || !chat) throw Error("Configuration");
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await request(
      "https://api.telegram.org/bot" + token + "/sendMessage",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chat,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      },
    );
    const data = await r.json();
    if (r.ok && data.ok) return data.result.message_id;
    const wait = data.parameters?.retry_after;
    if (attempt === 0 && r.status === 429 && wait > 0 && wait <= 5) {
      await new Promise((done) => setTimeout(done, wait * 1000));
      continue;
    }
    throw Error("Telegram rejected");
  }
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
      message({ ...result, stage, start, end, id, manual }),
    );
    return { ...result, id, notified: true, messageId };
  } catch {
    log("telegram_delivery_unconfirmed", { id });
    return { ...result, id, notified: false };
  }
}
