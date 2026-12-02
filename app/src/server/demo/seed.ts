import { eq } from "drizzle-orm";
import { addDays, format } from "date-fns";
import type { Tx } from "@/server/commands/define";
import {
  areas,
  completions,
  goals,
  lists,
  notes,
  resources,
  taskGoals,
  tasks,
  worldEntries,
} from "@/server/db/schema";
import catalogue from "./catalogue.json";

/**
 * Demo data from the product prototype. Dates there are relative to "day 0"
 * (the day the demo was first opened); here day 0 is today.
 */
const day = (offset: number) => format(addDays(new Date(), offset), "yyyy-MM-dd");
const at = (offset: number, time: string) => new Date(`${day(offset)}T${time}:00`);

type Kind = "simple" | "process" | "measured";
interface DemoTask {
  key: string;
  title: string;
  description?: string;
  kind?: Kind;
  importance?: 3 | 2;
  starred?: boolean;
  list?: string;
  goals?: string[];
  date?: number;
  time?: string;
  duration?: number;
  deadline?: [offset: number, time?: string] | string;
  rrule?: string;
  metric?: [name: string, unit: string, target: number, actual: number];
  doneAt?: [offset: number, time: string];
  source?: "google_tasks";
}

const demoTasks: DemoTask[] = [
  {
    key: "club-book",
    title: "Дочитати книжку до зустрічі",
    description: "Хочу обговорити фінал у книжковому клубі. Під час читання занотовую питання до зустрічі.",
    kind: "measured",
    importance: 3,
    starred: true,
    list: "reading",
    goals: ["three"],
    date: 0,
    time: "12:57",
    duration: 30,
    deadline: [11, "18:00"],
    rrule: `FREQ=WEEKLY;BYDAY=MO,TH,SA;UNTIL=${day(9).replaceAll("-", "")}T235959Z`,
    metric: ["Прочитано сторінок", "стор.", 240, 96],
    source: "google_tasks",
  },
  { key: "order", title: "Замовити книжку", list: "shopping", date: 2, source: "google_tasks" },
  {
    key: "read-evening",
    title: "Читати щовечора",
    description: "Двадцять хвилин читання перед сном.",
    kind: "process",
    importance: 2,
    list: "reading",
    goals: ["three"],
    date: -2,
    time: "20:30",
    duration: 20,
    rrule: "FREQ=DAILY",
  },
  {
    key: "three-books",
    title: "Прочитати три книжки",
    kind: "measured",
    list: "reading",
    goals: ["three"],
    deadline: "2027-08-31",
    metric: ["Прочитано книжок", "кн.", 3, 1],
  },
  { key: "notebook", title: "Обрати новий зошит" },
  { key: "area-course", title: "Вибрати курс письма", list: "courses", goals: ["course"] },
  { key: "area-words", title: "Зібрати фрази для розмови", list: "languages", goals: ["english-c1"] },
  { key: "area-outing", title: "Обрати маршрут прогулянки", list: "loose-weekend" },
  { key: "area-present", title: "Записати ідею подарунка", list: "loose-gifts" },
  { key: "plan-minimal", title: "Повернути книжку до бібліотеки", list: "reading", date: 0 },
  {
    key: "plan-collected",
    title: "Забрати замовлення",
    list: "shopping",
    date: 0,
    time: "11:57",
    duration: 15,
    doneAt: [0, "12:12"],
  },
  { key: "plan-bring-book", title: "Узяти книжку на зустріч", date: 0, deadline: [0] },
  { key: "plan-confirm", title: "Підтвердити участь у клубі", deadline: [11] },
  { key: "follow-up", title: "Узгодити дату наступної зустрічі", importance: 2, list: "meetings", deadline: [-1] },
];

type Precision = "day" | "month" | "year";
const demoGoals: [key: string, title: string, importance: 3 | 2 | 1 | null, date: string | null, p: Precision | null, criterion?: string][] = [
  ["three", "Прочитати три книжки", 3, "2027-08-31", "day", "Три прочитані книжки"],
  ["english-c1", "Вивчити англійську до C1", 3, "2027-05-01", "month"],
  ["denmark", "Поїхати в Данію", 3, "2027-01-01", "month"],
  ["course", "Пройти курс письма", 2, "2027-02-28", "day", "Завершено всі модулі курсу"],
  ["dog", "Купити собаку", 2, "2027-07-01", "month"],
  ["hundred-books", "Прочитати 100 книг", 1, "2029-01-01", "year"],
  ["house", "Збудувати будинок", 1, "2028-01-01", "month"],
  ["weight-60", "Скинути вагу до 60 кг", 1, "2027-04-01", "month"],
  ["fifth-degree", "Отримати п’яту освіту", null, "2027-06-01", "month"],
  ["impala", "Купити Chevrolet Impala", null, "2028-01-01", "year"],
  ["library", "Зібрати домашню бібліотеку", 1, null, null, "Складено власну книжкову добірку"],
];

const demoWorld: [title: string, body: string][] = [
  ["Про мій шлях / куди я йду", "Хочу знаходити час на читання і ділитися прочитаним."],
  ["Картина світу / світогляд", ""],
  ["Сенс життя", ""],
  ["Ціль життя", ""],
  ["Першопричини / навіщо все", ""],
];

const demoNotes = [
  "Розібратись з секціями сина, вияснити які зручно відвідувати і які подобаються малому.",
  "Відкорегувати план на наступний тиждень",
  "Яке взуття для занять купити???",
  "Зробити добірку серіалів на вихідні, суші, виспатись)",
];

/** Fills an empty account with the prototype's sample life: areas, lists, goals, tasks, notes. */
export async function seedDemo(tx: Tx, userId: string) {
  const areaIds = new Map<string, string>();
  let position = 0;
  for (const [key, a] of Object.entries(catalogue.areas)) {
    const area = a as { name: string; motive?: string; description?: string; why?: string; importance?: string };
    const [row] = await tx
      .insert(areas)
      .values({
        userId,
        name: area.name,
        motive: area.motive || null,
        description: area.description || null,
        why: area.why || null,
        importance: area.importance === "high" ? 3 : null,
        position: position++,
      })
      .returning({ id: areas.id });
    areaIds.set(key, row.id);
  }

  const listIds = new Map<string, string>();
  position = 0;
  for (const [key, value] of Object.entries(catalogue.lists)) {
    const [name, areaKey] = value as [string, string | null];
    const [row] = await tx
      .insert(lists)
      .values({ userId, name, areaId: areaKey ? (areaIds.get(areaKey) ?? null) : null, position: position++ })
      .returning({ id: lists.id });
    listIds.set(key, row.id);
  }

  const goalIds = new Map<string, string>();
  for (const [key, title, importance, targetDate, targetPrecision, successCriteria] of demoGoals) {
    const [row] = await tx
      .insert(goals)
      .values({ userId, title, importance, targetDate, targetPrecision, successCriteria: successCriteria ?? null })
      .returning({ id: goals.id });
    goalIds.set(key, row.id);
  }

  for (const t of demoTasks) {
    const deadlineAt =
      typeof t.deadline === "string"
        ? new Date(`${t.deadline}T23:59:00`)
        : t.deadline
          ? at(t.deadline[0], t.deadline[1] ?? "23:59")
          : null;
    const [row] = await tx
      .insert(tasks)
      .values({
        userId,
        title: t.title,
        description: t.description ?? null,
        kind: t.kind ?? "simple",
        importance: t.importance ?? null,
        starred: t.starred ?? false,
        listId: t.list ? (listIds.get(t.list) ?? null) : null,
        plannedDate: t.date === undefined ? null : day(t.date),
        plannedTime: t.time ?? null,
        durationMin: t.duration ?? null,
        deadlineAt,
        rrule: t.rrule ?? null,
        metricName: t.metric?.[0] ?? null,
        metricUnit: t.metric?.[1] ?? null,
        metricTarget: t.metric ? String(t.metric[2]) : null,
        metricActual: t.metric ? String(t.metric[3]) : null,
        completedAt: t.doneAt ? at(...t.doneAt) : null,
        source: t.source ?? "manual",
      })
      .returning({ id: tasks.id });
    if (t.goals?.length) {
      await tx.insert(taskGoals).values(t.goals.map((g) => ({ taskId: row.id, goalId: goalIds.get(g)! })));
    }
    if (t.doneAt) {
      await tx.insert(completions).values({
        userId,
        taskId: row.id,
        occurrenceDate: day(t.doneAt[0]),
        completedAt: at(...t.doneAt),
      });
    }
  }

  await tx.insert(worldEntries).values(demoWorld.map(([title, body], i) => ({ userId, title, body, position: i })));
  await tx.insert(notes).values(
    demoNotes.map((text, i) => ({ userId, text, createdAt: at(0, `09:${10 + i * 3}`) })),
  );
  type DemoResource = { name: string; url?: string; about?: string; topic?: string; area?: string };
  const links = (Object.values(catalogue.resources) as DemoResource[]).filter(
    (r): r is DemoResource & { url: string } => Boolean(r.url),
  );
  await tx.insert(resources).values(
    links.map((r) => ({
      userId,
      name: r.name,
      url: r.url,
      about: r.about || null,
      topic: r.topic || null,
      areaId: r.area ? (areaIds.get(r.area) ?? null) : null,
    })),
  );
}

export async function hasData(tx: Tx, userId: string): Promise<boolean> {
  const [a] = await tx.select({ id: areas.id }).from(areas).where(eq(areas.userId, userId)).limit(1);
  const [t] = await tx.select({ id: tasks.id }).from(tasks).where(eq(tasks.userId, userId)).limit(1);
  return Boolean(a || t);
}
