import { DurableObject } from "cloudflare:workers";
import { scanStories } from "./hn.ts";
import { readSettings } from "./settings.ts";
import { sendStory, telegramChat } from "./telegram.ts";

export class Feed extends DurableObject<Env> {
  private running = false;

  async publish(): Promise<void> {
    if (this.running) return;

    this.running = true;
    let sent = 0;
    let detail = "No new stories matched.";
    try {
      const settings = readSettings(this.env);
      const chat = telegramChat(this.env.TELEGRAM_CHAT_ID);
      const token = this.env.TELEGRAM_BOT_TOKEN?.trim();
      if (!chat) throw new Error("Set TELEGRAM_CHAT_ID to a Telegram channel username or ID.");
      if (!token || !/^\d+:[A-Za-z0-9_-]+$/.test(token)) {
        throw new Error("Set the TELEGRAM_BOT_TOKEN Worker secret to a valid bot token.");
      }

      const { stories, failures } = await scanStories(
        settings,
        (id) => Boolean(this.ctx.storage.kv.get(this.deliveryKey(chat, id))),
      );
      for (const story of stories) {
        if (sent) await scheduler.wait(1100);

        const key = this.deliveryKey(chat, story.id);
        // Commit the attempt first; Telegram has no sendMessage idempotency key.
        this.ctx.storage.kv.put(key, "attempted");
        await this.ctx.storage.sync();
        const result = await sendStory(token, chat, story);
        if (result.status === "rejected") this.ctx.storage.kv.delete(key);
        if (result.status !== "sent") {
          throw new Error(`${result.detail} HN item ${story.id}.`);
        }
        sent++;
      }

      if (sent) detail = `Published ${sent} ${sent === 1 ? "story" : "stories"}.`;
      if (failures) detail += ` ${failures} HN ${failures === 1 ? "item could" : "items could"} not be loaded.`;
      if (failures && !stories.length) throw new Error(detail);
    } catch (error) {
      detail = error instanceof Error ? error.message : "The check failed.";
      throw new Error(detail);
    } finally {
      this.running = false;
      console.log({ event: "feed_check", sent, detail });
    }
  }

  private deliveryKey(chat: string, id: number): string {
    return `delivery:${chat}:${id}`;
  }
}
