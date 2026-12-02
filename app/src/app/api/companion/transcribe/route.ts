import { NextResponse, type NextRequest } from "next/server";
import { getUserId } from "@/server/auth";
import { assertWithinDailyLimit, CompanionError } from "@/server/companion/shared";
import { audioExtension, canTranscribe, MAX_AUDIO_BYTES, transcribe } from "@/server/companion/transcribe";

/**
 * Voice in the app's chat: the recording comes as the raw request body with its
 * audio Content-Type, the transcript goes back as { text }.
 */
export async function POST(req: NextRequest) {
  const userId = await getUserId(req.headers);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // An audio Content-Type cannot be sent by a cross-site form, same as JSON for commands.
  const type = req.headers.get("content-type") ?? "";
  if (!/^(audio|video)\//.test(type)) return NextResponse.json({ error: "Очікую аудіозапис" }, { status: 415 });
  const extension = audioExtension(type);
  if (!extension) return NextResponse.json({ error: "Такий формат запису не підтримується" }, { status: 415 });
  if (!canTranscribe()) return NextResponse.json({ error: "Розпізнавання голосу не налаштоване" }, { status: 503 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "Запис завеликий. Спробуй коротший." }, { status: 413 });
  }

  try {
    await assertWithinDailyLimit(userId);
    const bytes = Buffer.from(await req.arrayBuffer());
    if (bytes.length === 0) return NextResponse.json({ error: "Порожній запис" }, { status: 422 });
    if (bytes.length > MAX_AUDIO_BYTES) return NextResponse.json({ error: "Запис завеликий. Спробуй коротший." }, { status: 413 });
    const text = await transcribe(bytes, extension);
    if (!text) return NextResponse.json({ error: "Не розчув слів. Спробуй ще раз." }, { status: 422 });
    return NextResponse.json({ text });
  } catch (error) {
    if (error instanceof CompanionError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("transcribe failed", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Не вдалося розпізнати запис. Спробуй ще раз або напиши текстом." }, { status: 502 });
  }
}
