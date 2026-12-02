import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { db } from "./db";
import { getSettings } from "./scheduler/settings";
import {
  areas,
  completions,
  goals,
  lists,
  notes,
  resources,
  taskGoals,
  tasks,
  user,
  worldEntries,
} from "./db/schema";

const HISTORY_DAYS = 400;

/** Everything the client needs to render the app for one user. */
export async function loadBootstrap(userId: string) {
  const since = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10);

  const [me] = await db
    .select({ id: user.id, name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, userId));

  const [areaRows, listRows, goalRows, taskRows, noteRows, completionRows, worldRows, resourceRows] = await Promise.all([
    db.select().from(areas).where(eq(areas.userId, userId)).orderBy(areas.position, areas.createdAt),
    db.select().from(lists).where(eq(lists.userId, userId)).orderBy(lists.position, lists.createdAt),
    db.select().from(goals).where(eq(goals.userId, userId)).orderBy(goals.createdAt),
    db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(tasks.createdAt),
    db
      .select()
      .from(notes)
      .where(and(eq(notes.userId, userId), isNull(notes.archivedAt)))
      .orderBy(desc(notes.createdAt))
      .limit(500),
    db
      .select()
      .from(completions)
      .where(and(eq(completions.userId, userId), gte(completions.occurrenceDate, since))),
    db.select().from(worldEntries).where(eq(worldEntries.userId, userId)).orderBy(worldEntries.position, worldEntries.createdAt),
    db.select().from(resources).where(eq(resources.userId, userId)).orderBy(resources.createdAt),
  ]);

  const taskIds = taskRows.map((t) => t.id);
  const links = taskIds.length
    ? await db.select().from(taskGoals).where(inArray(taskGoals.taskId, taskIds))
    : [];
  const goalsByTask = new Map<string, string[]>();
  for (const l of links) goalsByTask.set(l.taskId, [...(goalsByTask.get(l.taskId) ?? []), l.goalId]);

  return {
    user: me,
    areas: areaRows,
    lists: listRows,
    goals: goalRows,
    tasks: taskRows.map((t) => ({ ...t, goalIds: goalsByTask.get(t.id) ?? [] })),
    notes: noteRows.reverse(),
    completions: completionRows,
    worldEntries: worldRows,
    resources: resourceRows,
    settings: await getSettings(userId),
  };
}
