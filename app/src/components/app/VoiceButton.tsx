"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MicIcon, SquareIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** A voice message ends by itself after this long. */
const MAX_SECONDS = 300;

const noSubscription = () => () => undefined;
const canRecord = () => typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

/**
 * Records a voice message: one tap starts, the next one stops and hands over the audio.
 * Renders nothing where the browser cannot record.
 */
export function VoiceButton({
  onRecorded,
  onProblem,
  disabled,
}: {
  onRecorded: (audio: Blob) => unknown;
  onProblem: (message: string) => unknown;
  disabled?: boolean;
}) {
  const supported = useSyncExternalStore(noSubscription, canRecord, () => false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    if (!recording) return;
    const timer = setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS) recorder.current?.stop();
        return s + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [recording]);

  // Leaving the page mid-recording must release the microphone.
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);

  async function start() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onProblem("Немає доступу до мікрофона. Дозволь його для цього сайту й спробуй ще раз.");
      return;
    }
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      recorder.current = null;
      setRecording(false);
      const audio = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      if (audio.size > 0) void onRecorded(audio);
    };
    recorder.current = rec;
    rec.start();
    setSeconds(0);
    setRecording(true);
  }

  if (!supported) return null;
  return (
    <div className="flex shrink-0 items-center gap-2">
      <Button
        type="button"
        size="icon"
        variant={recording ? "destructive" : "outline"}
        aria-label={recording ? "Зупинити запис і надіслати" : "Надиктувати голосом"}
        aria-pressed={recording}
        disabled={disabled && !recording}
        onClick={() => (recording ? recorder.current?.stop() : void start())}
        className={cn("size-10", recording && "animate-pulse")}
      >
        {recording ? <SquareIcon /> : <MicIcon />}
      </Button>
      {recording && (
        <span className="text-sm text-muted-foreground tabular-nums" aria-live="off">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
      )}
    </div>
  );
}
