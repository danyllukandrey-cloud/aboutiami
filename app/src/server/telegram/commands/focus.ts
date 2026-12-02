import { getSettings } from "@/server/scheduler/settings";
import { escapeHtml } from "../api";
import { defineBotCommand, linked } from "../define";
import { greet } from "../onboarding";

export const focus = defineBotCommand({
  command: "focus",
  description: "Мій фокус: головна ціль зараз",
  async run(ctx) {
    if (!linked(ctx)) return;
    const settings = await getSettings(ctx.userId);
    if (!settings.focus) {
      if (!settings.onboarded) return greet(ctx);
      return ctx.reply("Фокуса ще немає. Напиши, що зараз для тебе головне, — сформулюємо разом.");
    }
    await ctx.reply(`🎯 <b>Твій фокус</b>\n${escapeHtml(settings.focus)}\n\nЯкщо головне змінилося — просто напиши мені про це.`);
  },
});
