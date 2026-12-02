import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import type { Db } from "@/server/db";
import { areas, goals, lists, notes, tasks } from "@/server/db/schema";

export type Actor = "user" | "ai";
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface CommandContext {
  tx: Tx;
  userId: string;
  actor: Actor;
}

/**
 * One operation of the app. The UI calls it over HTTP, the AI agent calls it
 * as a tool — same validation, same ownership checks, same log.
 */
export interface CommandDef<S extends z.ZodType, R> {
  description: string;
  input: S;
  run: (ctx: CommandContext, input: z.output<S>) => Promise<R>;
}

export function defineCommand<S extends z.ZodType, R>(def: CommandDef<S, R>) {
  return def;
}

export class CommandError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const owned = { area: areas, list: lists, goal: goals, task: tasks, note: notes };

/** Throws 404 unless the row exists and belongs to the user. */
export async function assertOwned(
  ctx: CommandContext,
  kind: keyof typeof owned,
  ids: string | string[] | null | undefined,
) {
  const list = ids == null ? [] : Array.isArray(ids) ? ids : [ids];
  // All owned tables share the id/userId column shape.
  const table = owned[kind] as typeof areas;
  for (const id of list) {
    const [row] = await ctx.tx
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.id, id), eq(table.userId, ctx.userId)))
      .limit(1);
    if (!row) throw new CommandError(`${kind} not found`, 404);
  }
}
