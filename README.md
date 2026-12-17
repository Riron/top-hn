# Top HN

A TypeScript Telegram bot that publishes top Hacker News stories to one channel. It runs on Cloudflare Workers with one Cron Trigger and one SQLite-backed Durable Object for delivery history. Inspired by [ylogx/best-hackernews-bot](https://github.com/ylogx/best-hackernews-bot).

## What gets posted

Every 10 minutes, the bot reads the [official Hacker News ranking](https://github.com/HackerNews/API#new-top-and-best-stories), checks eligible stories in rank order, and sends individual Telegram messages with the article, score, comment count, and HN discussion. Ask HN and other posts without an article link go straight to the discussion.

Edit the shared defaults in [`bot.config.json`](bot.config.json) or override any of them in `bot.config.local.json`, which is ignored by Git:

| Variable | Default | What it controls |
| --- | --- | --- |
| `TELEGRAM_CHAT_ID` | `""` | Channel username (`"@your_channel"`) or a quoted numeric ID (`"-100…"`). |
| `DELIVERY_ENABLED` | `false` | Set to `true` to publish on the schedule. |
| `HN_TOP` | `30` | How far down HN's ranking to look (1–40). |
| `HN_MIN_POINTS` | `150` | Minimum score (0–10,000). |
| `HN_MIN_COMMENTS` | `0` | Minimum comments (0–10,000). |
| `HN_MAX_AGE_HOURS` | `48` | Maximum age since submission (1–168 hours). |
| `MAX_POSTS_PER_CHECK` | `2` | Maximum messages per check (1–5). |

All filters apply together. For the top ten without score or comment thresholds, set `HN_TOP` to `10` and both minimums to `0`. The HN API doesn’t report views. Redeploy after changing settings.

Each HN item ID is attempted once per configured channel identifier. If Telegram explicitly rejects a message, the item can be retried on a later check while it still qualifies. If the result is uncertain (for example, a timeout), the bot keeps the delivery record to avoid a duplicate. Keep the same channel identifier across deploys to keep its deduplication history.

## Create the Telegram channel and bot

1. In Telegram, start a new message (the pencil or compose icon), choose **New Channel**, and give it a name. Choose **Public** for a searchable `@username` or **Private** for invite-only access. See the [Telegram Channels FAQ](https://telegram.org/faq_channels).
2. Open [@BotFather](https://t.me/BotFather), send `/newbot`, and follow the prompts. Keep the bot token somewhere private.
3. In your channel, open **Manage Channel** or **Edit** → **Administrators** → **Add Admin**. Find the bot by its username and enable **Post Messages**.
4. For a public channel, use `@your_channel_username` as `TELEGRAM_CHAT_ID`. For a private channel, post a fresh message as yourself after adding the bot. Call the bot’s [`getUpdates` method](https://core.telegram.org/bots/api#getupdates) and copy the signed number from `channel_post.chat.id` (usually `-100…`). Run this locally so the token doesn’t go into browser history:

   ```sh
   curl -fsS --config - <<EOF | jq '.result[] | .channel_post.chat | select(.type == "channel") | {title, id}'
   url = "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getUpdates"
   EOF
   ```

   Set `TELEGRAM_BOT_TOKEN` in your local shell before running that command. If the result is empty, send a new channel post and try again. A bot with an active Telegram webhook cannot use `getUpdates`; a fresh bot avoids this.

## Run locally

Use Node.js 22.23+, 24.22+, or 26.12+ on a supported major line.

```sh
npm ci
npm run check
npm run dev
```

To test posting locally, copy `.dev.vars.example` to `.dev.vars` and set `TELEGRAM_BOT_TOKEN` to a test bot's token. Start dev with a test channel:

```sh
LOCAL_TELEGRAM_CHAT_ID="@your_test_channel" LOCAL_DELIVERY_ENABLED=true npm run dev
```

Invoke **Cron Triggers** from **Local Explorer** at `/cdn-cgi/local/explorer` on the local dev URL. Cron does not run automatically in development. `.dev.vars` is Git-ignored and only affects local runs.

## Deploy to Cloudflare

1. Create `bot.config.local.json` and set your channel ID. Leave delivery paused for the first deployment:

   ```json
   {
     "TELEGRAM_CHAT_ID": "@your_channel",
     "DELIVERY_ENABLED": false
   }
   ```

2. Sign in, deploy the paused Worker, and add the bot token as a [Cloudflare Worker secret](https://developers.cloudflare.com/workers/configuration/secrets/):

   ```sh
   npm ci
   npx cf auth login
   npm run check
   npm run deploy -- --dry-run
   npm run deploy
   npx cf workers secrets update TELEGRAM_BOT_TOKEN --worker top-hn --type secret_text
   ```

   Paste the token at the masked prompt. If the Worker already has this secret, skip this command. To rotate it later, run the same command again. `cf` has its own login, separate from Wrangler.
3. Set `DELIVERY_ENABLED` to `true` in `bot.config.local.json` and run `npm run deploy` again. The Worker runs on cron with no public URL. Use `npx cf observability tail --worker top-hn` or Workers Logs in the Cloudflare dashboard to check the first run. A new Cron Trigger can take up to 15 minutes to propagate.

The configuration bounds each check to at most 40 HN item requests, one ranking request, and five Telegram sends. One scan every ten minutes and a small SQLite delivery record per post fit the [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) and the [SQLite Durable Objects Free limits](https://developers.cloudflare.com/durable-objects/platform/pricing/) for a single channel. Workers Logs are enabled; automatic traces are off because Telegram includes the bot token in outbound URL paths.
