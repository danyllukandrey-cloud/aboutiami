import { and, eq } from "drizzle-orm";
import { occursOn } from "@/domain/recurrence";
import { db } from "@/server/db";
import { completions, tasks } from "@/server/db/schema";
import { escapeHtml, todayInAppZone, type InlineKeyboard } from "./api";

/** Today's plan as a Telegram message with a "done" button per open task. */
export async function renderToday(userId: string): Promise<{ text: string; keyboard: InlineKeyboard }> {
  const date = todayInAppZone();
  const [rows, done] = await Promise.all([
    db.select().from(tasks).where(eq(tasks.userId, userId)),
    db
      .select({ taskId: completions.taskId })
      .from(completions)
      .where(and(eq(completions.userId, userId), eq(completions.occurrenceDate, date))),
  ]);
  const doneIds = new Set(done.map((d) => d.taskId));
  const isDone = (t: (typeof rows)[number]) => doneIds.has(t.id) || (!t.rrule && t.completedAt !== null);

  const planned = rows
    .filter((t) => occursOn(t, date))
    .sort((a, b) => (a.plannedTime ?? "99").localeCompare(b.plannedTime ?? "99"));

  if (planned.length === 0) {
    return {
      text: "На сьогодні справ немає. Додай: <code>/task назва справи</code>",
      keyboard: { inline_keyboard: [] },
    };
  }

  const finished = planned.filter(isDone).length;
  const lines = planned.map((t) => {
    const time = t.plannedTime ? `${t.plannedTime.slice(0, 5)} ` : "";
    return `${isDone(t) ? "✅" : "⬜️"} ${time}${escapeHtml(t.title)}`;
  });
  const open = planned.filter((t) => !isDone(t));

  return {
    text: `<b>Сьогодні</b> · виконано ${finished} із ${planned.length}\n\n${lines.join("\n")}`,
    keyboard: {
      inline_keyboard: open.map((t) => [{ text: `✓ ${t.title}`.slice(0, 60), callback_data: `done:${t.id}` }]),
    },
  };
}
