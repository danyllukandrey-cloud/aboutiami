import { askClaude } from "./anthropic";
import { buildSnapshot } from "./context";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { telegramAccounts } from "@/server/db/schema";
import { googleAccountOf, googleConfigured } from "@/server/google/api";
import { getSettings } from "@/server/scheduler/settings";
import { askChatGPT } from "./openai";
import {
  assertWithinDailyLimit,
  availableProviders,
  companionTools,
  CompanionError,
  logUsage,
  type CompanionAction,
  type CompanionResult,
  channelNote,
  focusNote,
  GOOGLE_CALENDAR,
  GOOGLE_TASKS,
  NO_GOOGLE,
  NO_TELEGRAM,
  ONBOARDING,
  type Channel,
  type CompanionTurn,
  type Provider,
} from "./shared";

const HISTORY_TURNS = 20;
const adapters = { anthropic: askClaude, openai: askChatGPT };

/** One user message in, one reply out; the model may run several commands in between. */
export async function runCompanion(
  userId: string,
  message: string,
  history: CompanionTurn[],
  requested?: Provider,
  channel: Channel = "app",
  options: { noTools?: boolean; billTo?: string } = {},
): Promise<CompanionResult> {
  const available = availableProviders();
  if (available.length === 0) throw new CompanionError("Компаньйон не налаштований: немає ключів ШІ.", 503);
  const provider = requested && available.includes(requested) ? requested : available[0];
  // In the demo sandbox the data owner differs from the person who pays.
  const payer = options.billTo ?? userId;
  await assertWithinDailyLimit(payer);

  const settings = await getSettings(userId);
  const [telegram] = await db.select({ id: telegramAccounts.telegramId }).from(telegramAccounts).where(eq(telegramAccounts.userId, userId));
  // A scheduled job (no tools) is not a conversation, so it never starts the onboarding.
  const onboarding = !settings.onboarded && !options.noTools;
  const actions: CompanionAction[] = [];
  const result = await adapters[provider]({
    userId,
    message,
    history: history.slice(-HISTORY_TURNS),
    snapshot: [
      channelNote[channel],
      onboarding ? ONBOARDING : settings.focus ? focusNote(settings.focus) : "",
      telegram ? "" : NO_TELEGRAM,
      !googleConfigured() ? "" : (await googleAccountOf(userId)) ? GOOGLE_CALENDAR : onboarding ? NO_GOOGLE : "",
      googleConfigured() ? GOOGLE_TASKS : "",
      await buildSnapshot(userId),
    ]
      .filter(Boolean)
      .join("\n\n"),
    tools: options.noTools ? [] : companionTools(userId, actions, onboarding),
  });
  await logUsage(payer, provider, result);
  return { reply: result.reply, provider, actions };
}
