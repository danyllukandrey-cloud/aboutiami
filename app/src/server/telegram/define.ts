import type { InlineKeyboard } from "./api";
import type { TelegramUser } from "./initData";

export interface BotContext {
  chatId: number;
  from: TelegramUser;
  /** App user linked to this Telegram account, or null. */
  userId: string | null;
  /** Text after the command, e.g. "/task buy milk" -> "buy milk". */
  args: string;
  reply(text: string, keyboard?: InlineKeyboard): Promise<void>;
}

export interface CallbackContext extends BotContext {
  /** Callback payload after the prefix, e.g. "done:<id>" -> "<id>". */
  data: string;
  messageId: number;
  /** Replace the text/buttons of the message the button belongs to. */
  edit(text: string, keyboard?: InlineKeyboard): Promise<void>;
}

/**
 * A bot command. Adding a feature = one file with defineBotCommand(...)
 * plus one line in ./commands/index.ts. The /help text and Telegram's
 * command menu are generated from this list.
 */
export interface BotCommand {
  command: string;
  description: string;
  /** Only for users whose Telegram is linked to the app (default true). */
  requiresLink?: boolean;
  /** Hide from /help and the command menu. */
  hidden?: boolean;
  run(ctx: BotContext): Promise<void>;
}

/** A handler for inline button presses whose callback_data starts with `${prefix}:`. */
export interface BotCallback {
  prefix: string;
  run(ctx: CallbackContext & { userId: string }): Promise<void>;
}

export const defineBotCommand = (c: BotCommand) => c;
export const defineBotCallback = (c: BotCallback) => c;

/** Narrowing helper for commands that require a linked account. */
export function linked(ctx: BotContext): ctx is BotContext & { userId: string } {
  return ctx.userId !== null;
}
