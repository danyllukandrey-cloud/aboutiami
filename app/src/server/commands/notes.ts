import { eq } from "drizzle-orm";
import { z } from "zod";
import { notes, tasks } from "@/server/db/schema";
import { assertOwned, defineCommand } from "./define";
import { id, isoDate, text } from "./inputs";

export const noteCreate = defineCommand({
  description: "Записати нотатку в особисту стрічку.",
  input: z.object({ text: text(10000) }),
  async run(ctx, input) {
    const [row] = await ctx.tx.insert(notes).values({ userId: ctx.userId, text: input.text }).returning();
    return row;
  },
});

export const noteUpdate = defineCommand({
  description: "Змінити текст нотатки.",
  input: z.object({ id, text: text(10000) }),
  async run(ctx, input) {
    await assertOwned(ctx, "note", input.id);
    const [row] = await ctx.tx.update(notes).set({ text: input.text }).where(eq(notes.id, input.id)).returning();
    return row;
  },
});

export const noteArchive = defineCommand({
  description: "Прибрати нотатку зі стрічки (в архів).",
  input: z.object({ id }),
  async run(ctx, input) {
    await assertOwned(ctx, "note", input.id);
    const [row] = await ctx.tx
      .update(notes)
      .set({ archivedAt: new Date() })
      .where(eq(notes.id, input.id))
      .returning();
    return row;
  },
});

export const noteToTask = defineCommand({
  description: "Перетворити нотатку на завдання; нотатка лишається у стрічці з посиланням на нього.",
  input: z.object({
    id,
    title: text(300).optional(),
    listId: id.nullable().optional(),
    plannedDate: isoDate.nullable().optional(),
  }),
  async run(ctx, input) {
    await assertOwned(ctx, "note", input.id);
    await assertOwned(ctx, "list", input.listId);
    const [note] = await ctx.tx.select().from(notes).where(eq(notes.id, input.id));
    const title = input.title ?? note.text.split("\n")[0].slice(0, 300);
    const [task] = await ctx.tx
      .insert(tasks)
      .values({
        userId: ctx.userId,
        title,
        description: note.text === title ? null : note.text,
        listId: input.listId ?? null,
        plannedDate: input.plannedDate ?? null,
        source: "note",
      })
      .returning();
    const [updated] = await ctx.tx
      .update(notes)
      .set({ taskId: task.id })
      .where(eq(notes.id, note.id))
      .returning();
    return { task: { ...task, goalIds: [] as string[] }, note: updated };
  },
});
