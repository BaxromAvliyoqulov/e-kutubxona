import { pathToFileURL } from "node:url";
const zone = "Asia/Tashkent";
const fmt = new Intl.DateTimeFormat("ru-RU", {
  timeZone: zone,
  dateStyle: "short",
  timeStyle: "medium",
  hourCycle: "h23",
});
export function slot(now) {
  // At 03:00 in Uzbekistan the UTC date is still the previous day.
  const day = 86400000;
  return Math.floor((now + 7200000) / day) * day - 7200000;
}
export function check(data, now) {
  const start = slot(now);
  if (data?.version !== 1 || !Object.hasOwn(data, "last")) return "unavailable";
  const r = data.last;
  if (!r || Number(r.started) < start) return "missing";
  if (!Number.isFinite(+r.started) || +r.started > now + 60000)
    return "unavailable";
  if (!r.finished) return "interrupted";
  if (+r.finished < +r.started || +r.finished > now + 60000)
    return "unavailable";
  if (!r.notified) return "unreported";
  return r.succeeded ? "ok" : "reported";
}
const reasons = {
  missing: "Bugungi rejali vazifa boshlanganiga dalil yo‘q.",
  interrupted:
    "Vazifa boshlandi, ammo tugash qaydi yo‘q. Majburan to‘xtagan bo‘lishi mumkin.",
  unreported: "Vazifa tugadi, ammo Telegram xabari tasdiqlanmadi.",
  unavailable:
    "Vercel yoki baza javobini tekshirib bo‘lmadi. Zaxira holati noma’lum.",
};
export async function inspect(request = fetch) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await request(
        "https://e-kutubxona-two.vercel.app/api/backup-health",
        {
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        },
      );
      if (r.ok) {
        const data = await r.json(),
          state = check(data, Date.now());
        if (state !== "unavailable") return { state, data };
      }
    } catch {
      /* Retry transient transport failures without logging URLs or credentials. */
    }
    if (i < 2) await new Promise((r) => setTimeout(r, 15000));
  }
  return { state: "unavailable" };
}
export function report({ state, data }, now) {
  const r = data?.last;
  return [
    "<b>E-KUTUBXONA | e-kutubxona-two.vercel.app</b>",
    "⚠️ <b>Mustaqil zaxira nazorati</b>",
    reasons[state],
    "Jadval · " + fmt.format(slot(now)),
    "Tekshiruv · " + fmt.format(now) + " (Toshkent)",
    ...(r && +r.started >= slot(now)
      ? ["Boshlanish · " + fmt.format(+r.started)]
      : []),
    ...(state === "unreported"
      ? ["Zaxira · " + (r.succeeded ? "muvaffaqiyatli" : "xatolik")]
      : []),
    "Vercel jurnali va oxirgi Blob nusxasini tekshiring.",
  ].join("\n");
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const outcome = await inspect();
  console.log("backup-check", outcome.state);
  if (reasons[outcome.state] && !process.argv.includes("--dry-run")) {
    const { notify } = await import("./telegram.mjs");
    await notify(report(outcome, Date.now()), fetch, true);
  }
}

