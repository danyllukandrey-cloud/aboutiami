import { and, eq } from "drizzle-orm";
import { occursOn } from "@/domain/recurrence";
import { executeCommand } from "@/server/commands/execute";
import { db } from "@/server/db";
import { completions, tasks } from "@/server/db/schema";
import { getSettings, localNow } from "@/server/scheduler/settings";
import { tomorrowOf } from "@/server/scheduler/tick";
import { escapeHtml } from "../api";
import { defineBotCallback } from "../define";

const who = (userId: string) => ({ userId, actor: "user" as const });

async function ownTask(userId: string, id: string) {
  const [task] = await db.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId)));
  return task;
}

async function today(userId: string) {
  return localNow((await getSettings(userId)).timezone).date;
}

/** "✓ Готово" under a reminder. */
export const reminderDone = defineBotCallback({
  prefix: "rdone",
  async run(ctx) {
    const task = await ownTask(ctx.userId, ctx.data);
    if (!task) return ctx.edit("Цієї справи вже немає.");
    await executeCommand("task.complete", { id: task.id, occurrenceDate: await today(ctx.userId) }, who(ctx.userId)).catch(
      () => undefined, // already done
    );
    await ctx.edit(`✅ Готово: ${escapeHtml(task.title)}`);
  },
});

/** "+1 год": push the time an hour later; the scheduler reminds again at the new time. */
export const reminderSnooze = defineBotCallback({
  prefix: "snooze",
  async run(ctx) {
    const task = await ownTask(ctx.userId, ctx.data);
    if (!task?.plannedTime) return ctx.edit("Цієї справи вже немає.");
    const minutes = Math.min(Number(task.plannedTime.slice(0, 2)) * 60 + Number(task.plannedTime.slice(3, 5)) + 60, 23 * 60 + 59);
    const next = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
    await executeCommand("task.update", { id: task.id, plannedTime: next }, who(ctx.userId));
    await ctx.edit(`⏰ Перенесено на ${next}: ${escapeHtml(task.title)}`);
  },
});

/** "На завтра" for one task. A repeating task is not moved: tomorrow has its own occurrence. */
export const reminderTomorrow = defineBotCallback({
  prefix: "tmrw",
  async run(ctx) {
    const task = await ownTask(ctx.userId, ctx.data);
    if (!task) return ctx.edit("Цієї справи вже немає.");
    if (task.rrule) return ctx.edit(`Пропускаємо сьогодні: ${escapeHtml(task.title)}. Завтра вона знову в плані.`);
    await executeCommand("task.update", { id: task.id, plannedDate: tomorrowOf(await today(ctx.userId)) }, who(ctx.userId));
    await ctx.edit(`→ Завтра: ${escapeHtml(task.title)}`);
  },
});

/** "Перенести незроблене на завтра" under the evening summary. */
export const moveAllTomorrow = defineBotCallback({
  prefix: "tmrwall",
  async run(ctx) {
    const date = await today(ctx.userId);
    const [rows, done] = await Promise.all([
      db.select().from(tasks).where(eq(tasks.userId, ctx.userId)),
      db
        .select({ taskId: completions.taskId })
        .from(completions)
        .where(and(eq(completions.userId, ctx.userId), eq(completions.occurrenceDate, date))),
    ]);
    const doneIds = new Set(done.map((d) => d.taskId));
    const open = rows.filter((t) => !t.rrule && !t.completedAt && !doneIds.has(t.id) && occursOn(t, date));
    for (const t of open) {
      await executeCommand("task.update", { id: t.id, plannedDate: tomorrowOf(date) }, who(ctx.userId));
    }
    await ctx.edit(
      open.length ? `→ Перенесено на завтра: ${open.length}\n${open.map((t) => `· ${escapeHtml(t.title)}`).join("\n")}` : "Переносити нічого: усе зроблено.",
    );
  },
});
