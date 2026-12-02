import { and, eq, inArray, max } from "drizzle-orm";
import { planImport, type GoogleTask, type ImportedTask } from "@/domain/googleTasks";
import { db } from "@/server/db";
import { commandLog, lists, tasks } from "@/server/db/schema";
import { accessTokenFor, GoogleError, readTasks } from "./api";

interface GoogleList {
  id: string;
  title?: string;
}

interface Page<T> {
  items?: T[];
  nextPageToken?: string;
}

const MAX_PAGES = 30;
const MAX_LISTS = 100;
/** One import brings at most this many tasks; more than that is a sign to pick fewer lists. */
const MAX_TASKS = 2000;

export type TasksPreview =
  | { status: "needs-permission" }
  | { status: "ready"; lists: { id: string; title: string; total: number; fresh: number }[] };

export type TasksImport = { status: "needs-permission" } | { status: "done"; lists: number; tasks: number };

async function readAll<T>(token: string, path: string): Promise<T[]> {
  const items: T[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query = `${path.includes("?") ? "&" : "?"}maxResults=100${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
    const body = await readTasks<Page<T>>(token, `${path}${query}`);
    items.push(...(body?.items ?? []));
    pageToken = body?.nextPageToken;
    if (!pageToken) break;
  }
  return items;
}

const listTitle = (list: GoogleList) => list.title?.trim().slice(0, 100) || "Без назви";

async function readLists(token: string): Promise<GoogleList[]> {
  return (await readAll<GoogleList>(token, "/users/@me/lists")).slice(0, MAX_LISTS);
}

/** The open tasks of one Google list, ready to be stored. */
async function readPlan(token: string, listId: string): Promise<ImportedTask[]> {
  const items = await readAll<GoogleTask>(token, `/lists/${encodeURIComponent(listId)}/tasks?showCompleted=false&showHidden=false`);
  return planImport(items);
}

/** Google is not connected, the access has run out, or reading tasks was never allowed. */
function needsPermission(error: unknown): boolean {
  if (!(error instanceof GoogleError)) return false;
  if (error.status === 401) return true;
  return error.status === 403 && ["ACCESS_TOKEN_SCOPE_INSUFFICIENT", "insufficientPermissions"].includes(error.reason ?? "");
}

/** Turns "the Tasks API is switched off in the Google Cloud project" into words for a person. */
function readable(error: unknown): unknown {
  if (error instanceof GoogleError && error.status === 403 && ["SERVICE_DISABLED", "accessNotConfigured"].includes(error.reason ?? "")) {
    return new GoogleError("Імпорт із Google Tasks ще не ввімкнено на боці застосунку. Спробуй пізніше.", 503);
  }
  return error;
}

/** The person's Google lists with how many open tasks each has and how many of them are not here yet. */
export async function previewGoogleTasks(userId: string): Promise<TasksPreview> {
  try {
    const token = await accessTokenFor(userId);
    const googleLists = await readLists(token);
    const [plans, known] = await Promise.all([
      Promise.all(googleLists.map((l) => readPlan(token, l.id))),
      db
        .select({ externalId: tasks.externalId })
        .from(tasks)
        .where(and(eq(tasks.userId, userId), eq(tasks.source, "google_tasks"))),
    ]);
    const have = new Set(known.map((t) => t.externalId));
    return {
      status: "ready",
      lists: googleLists.map((l, i) => ({
        id: l.id,
        title: listTitle(l),
        total: plans[i].length,
        fresh: plans[i].filter((t) => !have.has(t.externalId)).length,
      })),
    };
  } catch (error) {
    if (needsPermission(error)) return { status: "needs-permission" };
    throw readable(error);
  }
}

/**
 * Copies the chosen Google lists and their open tasks here. Nothing changes in Google.
 * Safe to repeat: a list lands in the same list as before and a task already imported is left alone.
 */
export async function importGoogleTasks(userId: string, listIds: string[]): Promise<TasksImport> {
  let chosen: GoogleList[];
  let plans: ImportedTask[][];
  try {
    const token = await accessTokenFor(userId);
    // Only lists that really are this person's: the ids come from the browser.
    chosen = (await readLists(token)).filter((l) => listIds.includes(l.id));
    plans = await Promise.all(chosen.map((l) => readPlan(token, l.id)));
  } catch (error) {
    if (needsPermission(error)) return { status: "needs-permission" };
    throw readable(error);
  }
  const total = plans.reduce((sum, p) => sum + p.length, 0);
  if (total > MAX_TASKS) throw new GoogleError(`Забагато справ за один раз (${total}). Обери менше списків.`, 413);

  const imported = await db.transaction(async (tx) => {
    const existing = chosen.length
      ? await tx
          .select()
          .from(lists)
          .where(
            and(
              eq(lists.userId, userId),
              inArray(
                lists.externalId,
                chosen.map((l) => l.id),
              ),
            ),
          )
      : [];
    const [{ last }] = await tx
      .select({ last: max(lists.position) })
      .from(lists)
      .where(eq(lists.userId, userId));
    let position = last ?? 0;
    // Tasks are shown oldest first, so the creation time carries Google's order.
    let createdAt = Date.now() - total;
    let count = 0;

    for (const [i, googleList] of chosen.entries()) {
      let row = existing.find((l) => l.externalId === googleList.id);
      if (!row) {
        [row] = await tx
          .insert(lists)
          .values({ userId, name: listTitle(googleList), externalId: googleList.id, position: ++position })
          .returning();
      } else if (row.archivedAt) {
        // The person asked for this list again.
        await tx.update(lists).set({ archivedAt: null }).where(eq(lists.id, row.id));
      }
      if (plans[i].length === 0) continue;
      const listId = row.id;
      const added = await tx
        .insert(tasks)
        .values(
          plans[i].map((t) => ({
            userId,
            listId,
            title: t.title,
            description: t.description,
            // Noon UTC is the same calendar day almost everywhere.
            deadlineAt: t.deadline ? new Date(`${t.deadline}T12:00:00Z`) : null,
            source: "google_tasks" as const,
            externalId: t.externalId,
            createdAt: new Date(createdAt++),
          })),
        )
        .onConflictDoNothing()
        .returning({ id: tasks.id });
      count += added.length;
    }

    await tx.insert(commandLog).values({
      userId,
      actor: "user",
      command: "google.tasks.import",
      input: { listIds: chosen.map((l) => l.id) },
      result: { lists: chosen.length, tasks: count },
    });
    return count;
  });
  return { status: "done", lists: chosen.length, tasks: imported };
}
