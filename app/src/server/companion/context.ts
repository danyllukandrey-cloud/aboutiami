import { format, parseISO } from "date-fns";
import { uk } from "date-fns/locale";
import { declarationFact } from "@/domain/declarationFact";
import { shiftISODate } from "@/domain/dates";
import { occursOn } from "@/domain/recurrence";
import { desc, eq } from "drizzle-orm";
import { loadBootstrap } from "@/server/bootstrap";
import { db } from "@/server/db";
import { daySummaries } from "@/server/db/schema";
import { todayInAppZone } from "@/server/telegram/api";

const importance = (i: number | null) => (i === 3 ? "дуже важлива" : i === 2 ? "важлива" : i === 1 ? "звичайна" : "—");

/** A compact text snapshot of the user's data for the model: everything it may refer to, with ids. */
export async function buildSnapshot(userId: string): Promise<string> {
  const data = await loadBootstrap(userId);
  const today = todayInAppZone();
  const summaries = await db
    .select({ date: daySummaries.date, text: daySummaries.text })
    .from(daySummaries)
    .where(eq(daySummaries.userId, userId))
    .orderBy(desc(daySummaries.date))
    .limit(3);
  const listName = new Map(data.lists.map((l) => [l.id, l.name]));
  const doneToday = new Set(data.completions.filter((c) => c.occurrenceDate === today).map((c) => c.taskId));
  const isDone = (t: (typeof data.tasks)[number]) => doneToday.has(t.id) || (!t.rrule && t.completedAt !== null);
  const open = data.tasks.filter((t) => !isDone(t));
  const planned = data.tasks.filter((t) => occursOn(t, today));

  const dayMap = planned
    .slice()
    .sort((a, b) => (a.plannedTime ?? "99").localeCompare(b.plannedTime ?? "99"))
    .map((t) => `- ${isDone(t) ? "зроблено" : "ще ні"}: ${t.plannedTime ? `${t.plannedTime.slice(0, 5)} ` : ""}${t.title}`);
  const overdue = open
    .filter(
      (t) =>
        (!t.rrule && t.plannedDate !== null && t.plannedDate < today) ||
        (t.deadlineAt !== null && new Date(t.deadlineAt).toISOString().slice(0, 10) < today),
    )
    .map((t) => `- ${t.title} [task:${t.id}]`);

  const areas = data.areas.map((a) => {
    const lists = data.lists.filter((l) => l.areaId === a.id).map((l) => `${l.name} [list:${l.id}]`);
    return `- ${a.name} [area:${a.id}] · важливість: ${importance(a.importance)}${a.motive ? ` · мотив: ${a.motive}` : ""} · списки: ${lists.join(", ") || "немає"}`;
  });
  const looseLists = data.lists.filter((l) => !l.areaId).map((l) => `${l.name} [list:${l.id}]`);

  const goals = data.goals.map((g) => {
    const steps = data.tasks.filter((t) => t.goalIds.includes(g.id));
    const openSteps = steps.filter((t) => !isDone(t)).length;
    const parts = [
      importance(g.importance),
      g.targetDate ?? "без строку",
      g.status,
      steps.length ? `кроків: ${openSteps} відкритих із ${steps.length}` : "кроків немає",
      g.outcome ? `результат: ${g.outcome}` : "результат не описано",
      g.successCriteria ? `ознака досягнення: ${g.successCriteria}` : null,
    ].filter(Boolean);
    return `- ${g.title} [goal:${g.id}] · ${parts.join(" · ")}`;
  });

  const tasks = open.map((t) => {
    const parts = [
      t.kind,
      t.importance ? importance(t.importance) : null,
      t.plannedDate ? `план: ${t.plannedDate}${t.plannedTime ? ` ${t.plannedTime.slice(0, 5)}` : ""}` : "без дати",
      t.rrule ? `повтор: ${t.rrule}` : null,
      t.deadlineAt ? `дедлайн: ${new Date(t.deadlineAt).toISOString().slice(0, 10)}` : null,
      t.listId ? `список: ${listName.get(t.listId)}` : null,
      t.goalIds.length ? `цілей: ${t.goalIds.length}` : null,
      t.metricTarget ? `${t.metricActual ?? 0}/${t.metricTarget} ${t.metricUnit ?? ""}` : null,
    ].filter(Boolean);
    return `- ${t.title} [task:${t.id}] · ${parts.join(" · ")}`;
  });

  const notes = data.notes
    .slice(-30)
    .map((n) => `- [note:${n.id}]${n.taskId ? " (вже є завдання)" : ""} ${n.text.replaceAll("\n", " ")}`);

  const review = declarationFact({
    areas: data.areas.map((a) => ({ id: a.id, name: a.name, importance: a.importance, archivedAt: a.archivedAt ? "archived" : null })),
    lists: data.lists,
    tasks: data.tasks,
    completions: data.completions,
    from: shiftISODate(today, -6),
    to: today,
  }).map((r) => `- ${r.name}: заявлено ${Math.round(r.declared)}%, фактично ${Math.round(r.fact)}% (${r.completions} виконань)`);

  return [
    `Сьогодні: ${today}, ${format(parseISO(today), "EEEE", { locale: uk })}. Користувач: ${data.user.name}.`,
    `Карта дня (виконано ${planned.filter(isDone).length} із ${planned.length}):\n${dayMap.join("\n") || "на сьогодні нічого не заплановано"}`,
    overdue.length ? `\nПрострочене (варто перенести або закрити):\n${overdue.join("\n")}` : "",
    `\nСфери життя:\n${areas.join("\n") || "немає"}`,
    looseLists.length ? `Списки поза сферами: ${looseLists.join(", ")}` : "",
    `\nЦілі:\n${goals.join("\n") || "немає"}`,
    `\nВідкриті завдання (${open.length}):\n${tasks.join("\n") || "немає"}`,
    `\nНотатки (останні):\n${notes.join("\n") || "немає"}`,
    `\nДекларація і факт за 7 днів:\n${review.join("\n") || "немає даних"}`,
    summaries.length ? `\nТвої підсумки попередніх днів:\n${summaries.map((s) => `- ${s.date}: ${s.text}`).join("\n")}` : "",
    data.worldEntries.some((e) => e.body?.trim())
      ? `\nКартина світу:\n${data.worldEntries.filter((e) => e.body?.trim()).map((e) => `- ${e.title}: ${e.body}`).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}
