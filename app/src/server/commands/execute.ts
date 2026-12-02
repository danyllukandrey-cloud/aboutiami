import { z } from "zod";
import { db } from "@/server/db";
import { commandLog } from "@/server/db/schema";
import { syncCalendar } from "@/server/google/sync";
import { CommandError, type Actor } from "./define";
import { commands, isCommandName, type CommandName, type CommandResult } from "./registry";

/** Validate, run in a transaction, and log. Shared by the UI API and the AI agent. */
export async function executeCommand<N extends CommandName>(
  name: N | string,
  rawInput: unknown,
  who: { userId: string; actor: Actor },
): Promise<CommandResult<N>> {
  if (!isCommandName(name)) throw new CommandError(`Unknown command: ${name}`, 404);
  const command = commands[name];
  const parsed = command.input.safeParse(rawInput);
  if (!parsed.success) throw new CommandError(z.prettifyError(parsed.error), 422);

  const result = await db.transaction(async (tx) => {
    const ctx = { tx, ...who };
    // Each command narrows its own input type; the registry lookup widens it.
    const result = await (command.run as (c: typeof ctx, i: unknown) => Promise<unknown>)(
      ctx,
      parsed.data,
    );
    await tx.insert(commandLog).values({
      userId: who.userId,
      actor: who.actor,
      command: name,
      input: parsed.data,
      result: result ?? null,
    });
    return result as CommandResult<N>;
  });
  // Tasks changed: bring the person's Google calendar up to date, without making them wait for it.
  if (name.startsWith("task.") || name === "note.toTask") void syncCalendar(who.userId);
  return result;
}
