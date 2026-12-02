import type { CommandInput, CommandName, CommandResult } from "@/server/commands/registry";
import type { Bootstrap } from "@/domain/types";

/** Shape of a server value after JSON round-trip. */
export type Json<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Json<U>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T;

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Whose data the requests go to: the person's own, or their demo sandbox (the Demo tab). */
let demoSpace = false;
export function setDemoSpace(on: boolean) {
  demoSpace = on;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(demoSpace && { "x-iami-space": "demo" }), ...init?.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(body.error ?? res.statusText, res.status);
  return body as T;
}

export function runCommand<N extends CommandName>(
  name: N,
  input: CommandInput<N>,
): Promise<Json<CommandResult<N>>> {
  return request(`/api/commands/${name}`, { method: "POST", body: JSON.stringify(input) });
}

export function fetchBootstrap(): Promise<Bootstrap> {
  return request("/api/bootstrap");
}

export interface CompanionProvider {
  id: "anthropic" | "openai";
  label: string;
}

export interface CompanionReply {
  reply: string;
  provider: CompanionProvider["id"];
  actions: { command: string; ok: boolean }[];
}

export function fetchCompanionProviders(): Promise<{ providers: CompanionProvider[] }> {
  return request("/api/companion");
}

export function askCompanion(body: {
  message: string;
  provider?: CompanionProvider["id"];
  history: { role: "me" | "ai"; text: string }[];
}): Promise<CompanionReply> {
  return request("/api/companion", { method: "POST", body: JSON.stringify(body) });
}

/** Speech to text for a voice message recorded in the chat. */
export async function transcribeVoice(audio: Blob): Promise<{ text: string }> {
  return request("/api/companion/transcribe", { method: "POST", body: audio, headers: { "content-type": audio.type || "audio/webm" } });
}

/** Puts the demo sandbox back to its starting state. */
export function resetDemoSpace(): Promise<{ ok: boolean }> {
  return request("/api/demo/reset", { method: "POST", body: "{}" });
}
