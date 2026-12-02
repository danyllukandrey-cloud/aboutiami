import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { completions, taskGoals, tasks } from "@/server/db/schema";
import { assertOwned, CommandError, defineCommand, type CommandContext } from "./define";
import { id, importance, isoDate, optionalText, text } from "./inputs";

const taskFields = {
  title: text(300),
  description: optionalText(5000),
  kind: z.enum(["simple", "base", "process", "checklist", "measured"]).optional(),
  importance: importance.optional(),
  starred: z.boolean().optional(),
  listId: id.nullable().optional(),
  plannedDate: isoDate.nullable().optional(),
  plannedTime: z.iso.time({ precision: -1 }).nullable().optional(),
  durationMin: z.int().min(1).max(24 * 60).nullable().optional(),
  deadlineAt: z.iso.datetime({ offset: true }).nullable().optional(),
  rrule: z.string().max(500).nullable().optional(),
  metricName: optionalText(100),
  metricUnit: optionalText(30),
  metricTarget: z.number().nullable().optional(),
  metricActual: z.number().nullable().optional(),
  goalIds: z.array(id).max(20).optional(),
};

type TaskFields = z.output<z.ZodObject<typeof taskFields>>;

function toRow(input: Partial<TaskFields>) {
  const { deadlineAt, metricTarget, metricActual, ...withGoals } = input;
  const rest = { ...withGoals };
  delete rest.goalIds; // stored in task_goals, not on the row
  return {
    ...rest,
    ...(deadlineAt !== undefined && { deadlineAt: deadlineAt ? new Date(deadlineAt) : null }),
    ...(metricTarget !== undefined && {
      metricTarget: metricTarget === null ? null : String(metricTarget),
    }),
    ...(metricActual !== undefined && {
      metricActual: metricActual === null ? null : String(metricActual),
    }),
  };
}

async function setGoals(ctx: CommandContext, taskId: string, goalIds: string[] | undefined) {
  if (goalIds === undefined) return;
  await assertOwned(ctx, "goal", goalIds);
  await ctx.tx.delete(taskGoals).where(eq(taskGoals.taskId, taskId));
  if (goalIds.length) {
    await ctx.tx.insert(taskGoals).values(goalIds.map((goalId) => ({ taskId, goalId })));
  }
}

export const taskCreate = defineCommand({
  description: "Створити завдання. Без plannedDate воно потрапляє у загальний перелік завдань.",
  input: z.object(taskFields),
  async run(ctx, input) {
    await assertOwned(ctx, "list", input.listId);
    const [row] = await ctx.tx
      .insert(tasks)
      .values({
        ...toRow(input),
        title: input.title,
        userId: ctx.userId,
        source: ctx.actor === "ai" ? "ai" : "manual",
      })
      .returning();
    await setGoals(ctx, row.id, input.goalIds);
    return { ...row, goalIds: input.goalIds ?? [] };
  },
});

export const taskUpdate = defineCommand({
  description: "Змінити поля завдання: назву, план на день, час, дедлайн, список, цілі, важливість.",
  input: z.object({ id, ...z.object(taskFields).partial().shape }),
  async run(ctx, { id: taskId, ...patch }) {
    await assertOwned(ctx, "task", taskId);
    await assertOwned(ctx, "list", patch.listId);
    const values = toRow(patch);
    const [row] = Object.keys(values).length
      ? await ctx.tx.update(tasks).set(values).where(eq(tasks.id, taskId)).returning()
      : await ctx.tx.select().from(tasks).where(eq(tasks.id, taskId));
    await setGoals(ctx, taskId, patch.goalIds);
    const links = await ctx.tx.select().from(taskGoals).where(eq(taskGoals.taskId, taskId));
    return { ...row, goalIds: links.map((l) => l.goalId) };
  },
});

export const taskComplete = defineCommand({
  description:
    "Відмітити завдання виконаним на дату. Для повторюваних — лише ця поява. Можна вказати значення показника і хвилини фокусу.",
  input: z.object({
    id,
    occurrenceDate: isoDate,
    value: z.number().nullable().optional(),
    focusMinutes: z.int().min(1).max(24 * 60).nullable().optional(),
    note: optionalText(1000),
  }),
  async run(ctx, input) {
    await assertOwned(ctx, "task", input.id);
    const [task] = await ctx.tx.select().from(tasks).where(eq(tasks.id, input.id));
    const existing = await ctx.tx
      .select({ id: completions.id })
      .from(completions)
      .where(and(eq(completions.taskId, input.id), eq(completions.occurrenceDate, input.occurrenceDate)));
    if (existing.length) throw new CommandError("Already completed for this date", 409);

    const [completion] = await ctx.tx
      .insert(completions)
      .values({
        userId: ctx.userId,
        taskId: input.id,
        occurrenceDate: input.occurrenceDate,
        value: input.value == null ? null : String(input.value),
        focusMinutes: input.focusMinutes ?? null,
        note: input.note ?? null,
      })
      .returning();
    if (!task.rrule) {
      await ctx.tx.update(tasks).set({ completedAt: completion.completedAt }).where(eq(tasks.id, task.id));
    }
    return { completion, taskCompletedAt: task.rrule ? null : completion.completedAt };
  },
});

export const taskUncomplete = defineCommand({
  description: "Зняти відмітку виконання з завдання на дату.",
  input: z.object({ id, occurrenceDate: isoDate }),
  async run(ctx, input) {
    await assertOwned(ctx, "task", input.id);
    await ctx.tx
      .delete(completions)
      .where(and(eq(completions.taskId, input.id), eq(completions.occurrenceDate, input.occurrenceDate)));
    await ctx.tx.update(tasks).set({ completedAt: null }).where(eq(tasks.id, input.id));
    return { ok: true };
  },
});

export const taskDelete = defineCommand({
  description: "Видалити завдання разом з історією виконань.",
  input: z.object({ id }),
  async run(ctx, input) {
    await assertOwned(ctx, "task", input.id);
    const [row] = await ctx.tx.delete(tasks).where(eq(tasks.id, input.id)).returning();
    return { deleted: row };
  },
});
