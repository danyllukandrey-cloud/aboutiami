import { onboardingOpener } from "@/domain/onboarding";
import { getSettings } from "@/server/scheduler/settings";
import { escapeHtml, openAppKeyboard } from "./api";
import type { BotContext } from "./define";
import { remember } from "./memory";
import { WELCOME } from "./texts";

/**
 * What a linked person hears on /start or right after connecting: the first question
 * of the onboarding, or the plain welcome once they have been through it.
 */
export async function greet(ctx: BotContext & { userId: string }, prefix = "") {
  const settings = await getSettings(ctx.userId);
  if (settings.onboarded) return ctx.reply(`${prefix}${WELCOME}`, openAppKeyboard());
  const opener = onboardingOpener(ctx.from.first_name);
  await ctx.reply(`${prefix}${escapeHtml(opener)}`);
  // Kept in the conversation, so the companion knows what the answer is to.
  await remember(ctx.userId, { role: "ai", text: opener });
}
