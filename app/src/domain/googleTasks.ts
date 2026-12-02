/** A task as the Google Tasks API returns it (only the fields the import reads). */
export interface GoogleTask {
  id: string;
  title?: string;
  notes?: string;
  status?: "needsAction" | "completed";
  /** RFC 3339; Google keeps only the date part. */
  due?: string;
  /** Id of the parent task when this one is a subtask. */
  parent?: string;
  /** Order among siblings; compared as a string. */
  position?: string;
  deleted?: boolean;
  hidden?: boolean;
}

/** What one Google task becomes here. */
export interface ImportedTask {
  externalId: string;
  title: string;
  description: string | null;
  /** YYYY-MM-DD from Google's "due", kept as the deadline; the day in the plan is chosen here. */
  deadline: string | null;
}

const TITLE_MAX = 300;
const DESCRIPTION_MAX = 5000;

const byPosition = (a: GoogleTask, b: GoogleTask) => (a.position ?? "").localeCompare(b.position ?? "");
const isOpen = (t: GoogleTask) => !t.deleted && !t.hidden && t.status !== "completed" && Boolean(t.title?.trim());

/**
 * The open tasks of one Google list in the order Google shows them:
 * each task followed by its subtasks. A subtask becomes a task of its own
 * and names its parent in the description, since there are no subtasks here.
 */
export function planImport(tasks: GoogleTask[]): ImportedTask[] {
  const open = tasks.filter(isOpen);
  const ids = new Set(open.map((t) => t.id));
  const titles = new Map(tasks.map((t) => [t.id, t.title?.trim() ?? ""]));
  const children = new Map<string, GoogleTask[]>();
  const top: GoogleTask[] = [];
  for (const t of open) {
    // A subtask whose parent is done or gone stands on its own.
    if (t.parent && ids.has(t.parent)) children.set(t.parent, [...(children.get(t.parent) ?? []), t]);
    else top.push(t);
  }

  const result: ImportedTask[] = [];
  const add = (t: GoogleTask) => {
    const parent = t.parent ? titles.get(t.parent) : "";
    const description = [parent && `Частина справи «${parent}»`, t.notes?.trim()].filter(Boolean).join("\n\n");
    result.push({
      externalId: t.id,
      title: t.title!.trim().slice(0, TITLE_MAX),
      description: description ? description.slice(0, DESCRIPTION_MAX) : null,
      deadline: /^\d{4}-\d{2}-\d{2}/.test(t.due ?? "") ? t.due!.slice(0, 10) : null,
    });
  };
  for (const t of top.sort(byPosition)) {
    add(t);
    for (const child of (children.get(t.id) ?? []).sort(byPosition)) add(child);
  }
  return result;
}
