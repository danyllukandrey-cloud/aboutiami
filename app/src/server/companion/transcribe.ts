import OpenAI, { toFile } from "openai";

/** Containers the transcription model accepts, by extension. */
const FORMATS = new Set(["flac", "mp3", "mp4", "mpeg", "mpga", "m4a", "ogg", "wav", "webm"]);
/** The same containers under other names. */
const ALIASES: Record<string, string> = { oga: "ogg", opus: "ogg", m4b: "m4a", mov: "mp4", "x-m4a": "m4a", "x-wav": "wav" };

/** Largest recording taken from any channel (Telegram does not hand bots more either). */
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

export const canTranscribe = () => Boolean(process.env.OPENAI_API_KEY);

/**
 * The extension to send the audio under, from file names ("voice/file_1.oga")
 * or MIME types ("audio/webm;codecs=opus"). Null: a format the model does not take.
 */
export function audioExtension(...hints: (string | null | undefined)[]): string | null {
  for (const hint of hints) {
    const raw = hint?.split(";")[0].split(/[./]/).pop()?.trim().toLowerCase();
    const ext = raw && (ALIASES[raw] ?? raw);
    if (ext && FORMATS.has(ext)) return ext;
  }
  return null;
}

/** Speech to text. The language is detected by the model. */
export async function transcribe(bytes: Buffer, extension: string): Promise<string> {
  const result = await new OpenAI().audio.transcriptions.create({
    file: await toFile(bytes, `audio.${extension}`),
    model: process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-4o-transcribe",
  });
  return result.text.trim();
}
