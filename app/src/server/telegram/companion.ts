import { runCompanion } from "@/server/companion/run";
import { CompanionError } from "@/server/companion/shared";
import { audioExtension, canTranscribe, MAX_AUDIO_BYTES, transcribe } from "@/server/companion/transcribe";
import { apiBase, botToken, escapeHtml, splitMessage, tg } from "./api";
import type { BotContext } from "./define";
import { recall, remember } from "./memory";

type Linked = BotContext & { userId: string };

/** Telegram shows "typing…" for about five seconds; keep it alive while the companion works. */
async function whileTyping<T>(chatId: number, work: () => Promise<T>): Promise<T> {
  const ping = () => tg("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => undefined);
  void ping();
  const timer = setInterval(ping, 4500);
  try {
    return await work();
  } finally {
    clearInterval(timer);
  }
}

const HEARD_PREVIEW = 280;
const heardLine = (heard: string) =>
  `🎙 <i>${escapeHtml(heard.length > HEARD_PREVIEW ? `${heard.slice(0, HEARD_PREVIEW).trimEnd()}…` : heard)}</i>`;

/**
 * Any message that is not a command is a turn in the conversation with the companion.
 * `heard` is the transcript of a voice message, echoed back so the person sees what was understood.
 */
export async function talkToCompanion(ctx: Linked, text: string, heard?: string) {
  const history = await recall(ctx.userId);
  try {
    const result = await whileTyping(ctx.chatId, () => runCompanion(ctx.userId, text, history, undefined, "telegram"));
    await remember(ctx.userId, { role: "me", text }, { role: "ai", text: result.reply });
    const parts = splitMessage(result.reply).map(escapeHtml);
    if (heard) parts[0] = `${heardLine(heard)}\n\n${parts[0]}`;
    for (const part of parts) await ctx.reply(part);
  } catch (error) {
    if (!(error instanceof CompanionError)) console.error("telegram companion failed", error);
    await remember(ctx.userId, { role: "me", text }).catch(() => undefined);
    const reason = error instanceof CompanionError ? error.message : "Щось пішло не так з мого боку.";
    await ctx.reply(
      [heard && heardLine(heard), `Зараз не можу відповісти. ${escapeHtml(reason)}`, "Напиши ще раз трохи згодом — я пам'ятаю, на чому ми зупинилися."]
        .filter(Boolean)
        .join("\n\n"),
    );
  }
}

/** Something to listen to: a voice message, an audio file or a round video. */
export interface Media {
  fileId: string;
  kind: "voice" | "audio";
  /** Original file name, when Telegram has one. */
  fileName?: string;
  size?: number;
  caption?: string;
}

/** Voice or audio: download it from Telegram, transcribe, then continue the conversation with the text. */
export async function talkByAudio(ctx: Linked, media: Media) {
  if (!canTranscribe()) {
    return ctx.reply("Аудіо я поки не чую — розпізнавання не налаштоване. Напиши текстом.");
  }
  if ((media.size ?? 0) > MAX_AUDIO_BYTES) {
    return ctx.reply("Запис завеликий: Telegram віддає мені файли до 20 МБ. Надішли коротший або частинами.");
  }
  let transcript: string;
  try {
    transcript = await whileTyping(ctx.chatId, async () => {
      const file = await tg<{ file_path?: string }>("getFile", { file_id: media.fileId });
      if (!file.file_path) throw new Error("no file_path");
      const ext = audioExtension(file.file_path, media.fileName);
      if (!ext) throw new UnsupportedFormat();
      const res = await fetch(`${apiBase()}/file/bot${botToken()}/${file.file_path}`);
      if (!res.ok) throw new Error(`download ${res.status}`);
      return transcribe(Buffer.from(await res.arrayBuffer()), ext);
    });
  } catch (error) {
    if (error instanceof UnsupportedFormat) {
      return ctx.reply("Такий формат я не розберу. Надішли голосове або файл mp3, m4a, ogg чи wav.");
    }
    console.error("telegram audio failed", error instanceof Error ? error.message : error);
    return ctx.reply("Не вдалося розпізнати запис. Спробуй ще раз; якщо він довгий — надішли частинами або напиши текстом.");
  }
  if (!transcript) return ctx.reply("Не розчув слів у записі. Спробуй ще раз.");

  const caption = media.caption?.trim();
  const message =
    media.kind === "voice" && !caption
      ? transcript
      : [caption, `Розшифровка надісланого аудіозапису:\n${transcript}`].filter(Boolean).join("\n\n");
  await talkToCompanion(ctx, message, transcript);
}

class UnsupportedFormat extends Error {}
