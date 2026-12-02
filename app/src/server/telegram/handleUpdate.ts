import { tg, type InlineKeyboard } from "./api";
import { botCallbacks, botCommands } from "./commands";
import { talkByAudio, talkToCompanion, type Media } from "./companion";
import { consumeLinkToken, ensureTelegramUser } from "./link";
import type { BotContext } from "./define";
import type { TelegramUser } from "./initData";
import { greet } from "./onboarding";

interface Message {
  message_id: number;
  chat: { id: number; type: string };
  from?: TelegramUser;
  text?: string;
  caption?: string;
  voice?: TelegramFile;
  audio?: TelegramFile;
  video_note?: TelegramFile;
  document?: TelegramFile;
  photo?: unknown;
  video?: unknown;
  sticker?: unknown;
}
interface TelegramFile {
  file_id: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}
export interface Update {
  update_id: number;
  message?: Message;
  callback_query?: { id: string; from: TelegramUser; data?: string; message?: Message };
}

function baseContext(chatId: number, from: TelegramUser, userId: string | null, args: string): BotContext {
  return {
    chatId,
    from,
    userId,
    args,
    async reply(text: string, keyboard?: InlineKeyboard) {
      await tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", reply_markup: keyboard });
    },
  };
}

/** What in the message can be listened to: a voice message, an audio track, a round video, or an audio file sent as a document. */
function mediaOf(msg: Message): Media | null {
  const file = msg.voice ?? msg.audio ?? msg.video_note ?? (msg.document?.mime_type?.startsWith("audio/") ? msg.document : undefined);
  if (!file) return null;
  return {
    fileId: file.file_id,
    kind: msg.voice || msg.video_note ? "voice" : "audio",
    fileName: file.file_name,
    size: file.file_size,
    caption: msg.caption,
  };
}

/** Routes one Telegram update to a command, a button handler or the plain-text handler. */
export async function handleUpdate(update: Update): Promise<void> {
  if (update.callback_query) {
    const q = update.callback_query;
    const [prefix, ...rest] = (q.data ?? "").split(":");
    const handler = botCallbacks.find((c) => c.prefix === prefix);
    const userId = await ensureTelegramUser(q.from);
    if (handler && q.message) {
      const ctx = baseContext(q.message.chat.id, q.from, userId, "");
      await handler.run({
        ...ctx,
        userId,
        data: rest.join(":"),
        messageId: q.message.message_id,
        async edit(text, keyboard) {
          await tg("editMessageText", {
            chat_id: q.message!.chat.id,
            message_id: q.message!.message_id,
            text,
            parse_mode: "HTML",
            reply_markup: keyboard,
          }).catch(() => undefined); // "message is not modified" is fine
        },
      });
    }
    await tg("answerCallbackQuery", { callback_query_id: q.id });
    return;
  }

  const msg = update.message;
  // Private chats only: the bot is a personal assistant.
  if (!msg?.from || msg.chat.type !== "private") return;
  const media = mediaOf(msg);
  const other = !msg.text && !media && Boolean(msg.photo || msg.video || msg.document || msg.sticker);
  if (!msg.text && !media && !other) return;

  const text = (msg.text ?? "").trim();

  // "/start <token>": one-tap connect from the app. Before anything else, so that a newcomer
  // who comes with a token joins the user from the app instead of getting a second one.
  const start = /^\/start(?:@\w+)?\s+([\w-]{16,64})$/.exec(text);
  if (start) {
    const linked = await consumeLinkToken(start[1], msg.from);
    const ctx = baseContext(msg.chat.id, msg.from, linked, "");
    if (!linked) return ctx.reply("Посилання для підключення застаріло. Відкрий Налаштування в застосунку й натисни «Підключити Telegram» ще раз.");
    return greet({ ...ctx, userId: linked }, "✅ Telegram підключено.\n\n");
  }

  // Whoever writes to the bot is a user already: Telegram says who they are, no sign-up needed.
  const userId = await ensureTelegramUser(msg.from);

  if (media || other) {
    const ctx = baseContext(msg.chat.id, msg.from, userId, "");
    if (!media) return ctx.reply("Поки що я розумію текст, голосові та аудіозаписи. Розкажи словами, що тут важливого.");
    return talkByAudio({ ...ctx, userId }, media);
  }

  const match = /^\/([a-z0-9_]+)(?:@\w+)?\s*([\s\S]*)$/i.exec(text);

  if (match) {
    const [, name, args] = match;
    const command = botCommands.find((c) => c.command === name.toLowerCase());
    const ctx = baseContext(msg.chat.id, msg.from, userId, args.trim());
    if (!command) return ctx.reply("Не знаю такої команди. /help — що я вмію.");
    return command.run(ctx);
  }

  const ctx = baseContext(msg.chat.id, msg.from, userId, text);
  await talkToCompanion({ ...ctx, userId }, text);
}
