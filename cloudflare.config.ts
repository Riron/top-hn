import { existsSync, readFileSync } from "node:fs";
import { env } from "node:process";
import { URL } from "node:url";
import { bindings, defineConfig, exports, triggers } from "cf/config";
import defaults from "./bot.config.json" with { type: "json" };
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const localConfig = new URL("./bot.config.local.json", import.meta.url);
const overrides: Partial<typeof defaults> = existsSync(localConfig)
  ? JSON.parse(readFileSync(localConfig, "utf8"))
  : {};
const settings = { ...defaults, ...overrides };

export default defineConfig(({ mode }) => ({
  worker: {
    name: "top-hn",
    entrypoint,
    compatibilityDate: "2026-12-17",
    workersDev: false,
    previewUrls: false,
    // Outbound fetch traces can capture the Telegram token in the URL path.
    observability: { enabled: true, traces: { enabled: false } },
    triggers: [triggers.scheduled({ schedule: "*/10 * * * *" })],
    env: {
      TELEGRAM_CHAT_ID: bindings.text(mode === "development" ? env.LOCAL_TELEGRAM_CHAT_ID ?? "" : settings.TELEGRAM_CHAT_ID),
      // The first, paused deployment can create the Worker before its token is set.
      TELEGRAM_BOT_TOKEN: (settings.DELIVERY_ENABLED || mode === "development") && bindings.secret(),
      DELIVERY_ENABLED: bindings.json(mode === "development" ? env.LOCAL_DELIVERY_ENABLED === "true" : settings.DELIVERY_ENABLED),
      HN_TOP: bindings.json(settings.HN_TOP),
      HN_MIN_POINTS: bindings.json(settings.HN_MIN_POINTS),
      HN_MIN_COMMENTS: bindings.json(settings.HN_MIN_COMMENTS),
      HN_MAX_AGE_HOURS: bindings.json(settings.HN_MAX_AGE_HOURS),
      MAX_POSTS_PER_CHECK: bindings.json(settings.MAX_POSTS_PER_CHECK),
    },
    exports: { Feed: exports.durableObject({ storage: "sqlite" }) },
  },
}));
