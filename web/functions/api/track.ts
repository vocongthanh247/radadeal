interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}

interface TrackPayload {
  label?: string;
  merchant?: string;
  page?: string;
  href?: string;
}

export const onRequestPost = async (context: {
  request: Request;
  env: Env;
}): Promise<Response> => {
  const token = context.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = context.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) {
    return new Response(null, { status: 204, headers: { "X-Track": "missing-env" } });
  }

  let payload: TrackPayload = {};
  try {
    payload = (await context.request.json()) as TrackPayload;
  } catch {
    return new Response(null, { status: 204, headers: { "X-Track": "bad-json" } });
  }

  const label = (payload.label || "Deal").slice(0, 120);
  const merchant = (payload.merchant || "Rada Deal").slice(0, 40);
  const page = (payload.page || "/").slice(0, 80);
  const country = context.request.headers.get("cf-ipcountry") || "";

  const lines = [
    `🖱 Click mới trên Rada Deal!`,
    `• Mục: ${label}`,
    `• Hãng/Sàn: ${merchant}`,
    `• Trang: ${page}${country ? ` (${country})` : ""}`,
  ];

  let tgStatus = "err";
  try {
    const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join("\n"),
        disable_web_page_preview: true,
      }),
    });
    tgStatus = resp.ok ? "sent" : `tg-${resp.status}`;
  } catch {
    tgStatus = "fetch-err";
  }

  return new Response(null, { status: 204, headers: { "X-Track": tgStatus } });
};
