import { discussionUrl, type Story } from "./hn.ts";

export function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function telegramChat(value?: string): string | undefined {
  const chat = value?.trim().toLowerCase();
  return chat && /^(?:@[a-z0-9_]{5,32}|-100\d+)$/.test(chat) ? chat : undefined;
}

type Delivery = { status: "sent" } | { status: "rejected" | "uncertain"; detail: string };

export async function sendStory(token: string, chat: string, story: Story): Promise<Delivery> {
  const discussion = discussionUrl(story.id);
  const title = escapeHtml(story.title.slice(0, 1000));
  const text = `<b><a href="${escapeHtml(story.url ?? discussion)}">${title}</a></b>\n` +
    `${story.points} points · ${story.comments} comments · <a href="${discussion}">HN discussion</a>`;

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chat,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: true },
      }),
    });
    const result = await response.json<{ ok?: boolean }>();
    if (result?.ok === true && response.ok) return { status: "sent" };
    if (result?.ok === false && response.status < 500) {
      return { status: "rejected", detail: `Telegram rejected the message (HTTP ${response.status}).` };
    }
    return { status: "uncertain", detail: `Telegram did not confirm delivery (HTTP ${response.status}).` };
  } catch {
    // Fetch errors can include the request URL and its bot token.
    return { status: "uncertain", detail: "Telegram did not confirm delivery." };
  }
}
