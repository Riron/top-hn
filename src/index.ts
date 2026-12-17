export { Feed } from "./feed.ts";

export default {
  async scheduled(_event, env, ctx) {
    if (String(env.DELIVERY_ENABLED) !== "true") return;
    await ctx.exports.Feed.getByName("telegram-feed").publish();
  },
} satisfies ExportedHandler<Env>;
