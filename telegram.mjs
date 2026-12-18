export async function notify(text, request = fetch, urgent = false) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_ADMIN_ID: chat } = process.env;
  if (!token || !chat) throw Error("Configuration");
  const edit = !urgent;
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await request(
      "https://api.telegram.org/bot" +
        token +
        (edit ? "/editMessageText" : "/sendMessage"),
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(8000),
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chat,
          message_id: edit ? 296 : undefined,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      },
    );
    const data = await r.json();
    if (r.ok && data.ok) return data.result.message_id;
    if (edit && data.description?.includes("message is not modified"))
      return 296;
    if (edit && data.description?.includes("message to edit not found"))
      return notify(text, request, true);
    const wait = data.parameters?.retry_after;
    if (attempt === 0 && r.status === 429 && wait > 0 && wait <= 5) {
      await new Promise((done) => setTimeout(done, wait * 1000));
      continue;
    }
    throw Error("Telegram rejected");
  }
}
