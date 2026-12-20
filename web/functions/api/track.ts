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
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chatId } = context.env;
  if (!token || !chatId) {
    return new Response(null, { status: 204 });
  }

  let payload: TrackPayload = {};
  try {
    payload = (await context.request.json()) as TrackPayload;
  } catch {
    return new Response(null, { status: 204 });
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

  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join("\n"),
        disable_web_page_preview: true,
      }),
    });
  } catch {
    // Never break user click tracking
  }

  return new Response(null, { status: 204 });
};
