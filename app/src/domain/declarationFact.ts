import { inRange } from "./dates";
import type { Area, Completion, List, Task } from "./types";

/** Weight of an area's declared importance. Unset importance declares nothing. */
const weight = (importance: number | null) => importance ?? 0;

export interface DeclarationFactRow {
  /** null = справи поза сферами життя */
  areaId: string | null;
  name: string;
  importance: number | null;
  /** Share of declared weight, 0..100 */
  declared: number;
  /** Share of completions in the period, 0..100 */
  fact: number;
  completions: number;
  /** fact - declared, percentage points */
  gap: number;
}

export interface DeclarationFactInput {
  areas: Pick<Area, "id" | "name" | "importance" | "archivedAt">[];
  lists: Pick<List, "id" | "areaId">[];
  tasks: Pick<Task, "id" | "listId">[];
  completions: Pick<Completion, "taskId" | "occurrenceDate">[];
  from: string;
  to: string;
}

/**
 * «Декларація / Факт»: how attention split across life areas compares
 * with how important the user said each area is.
 */
export function declarationFact(input: DeclarationFactInput): DeclarationFactRow[] {
  const areas = input.areas.filter((a) => !a.archivedAt);
  const areaByList = new Map(input.lists.map((l) => [l.id, l.areaId]));
  const areaByTask = new Map(
    input.tasks.map((t) => [t.id, t.listId ? (areaByList.get(t.listId) ?? null) : null]),
  );

  const counts = new Map<string | null, number>();
  let total = 0;
  for (const c of input.completions) {
    if (!inRange(c.occurrenceDate, input.from, input.to)) continue;
    if (!areaByTask.has(c.taskId)) continue;
    const areaId = areaByTask.get(c.taskId) ?? null;
    counts.set(areaId, (counts.get(areaId) ?? 0) + 1);
    total++;
  }

  const totalWeight = areas.reduce((sum, a) => sum + weight(a.importance), 0);
  const pct = (part: number, whole: number) => (whole === 0 ? 0 : (part / whole) * 100);

  const rows: DeclarationFactRow[] = areas.map((a) => {
    const n = counts.get(a.id) ?? 0;
    const declared = pct(weight(a.importance), totalWeight);
    const fact = pct(n, total);
    return {
      areaId: a.id,
      name: a.name,
      importance: a.importance,
      declared,
      fact,
      completions: n,
      gap: fact - declared,
    };
  });

  const loose = counts.get(null) ?? 0;
  if (loose > 0) {
    const fact = pct(loose, total);
    rows.push({
      areaId: null,
      name: "Поза сферами",
      importance: null,
      declared: 0,
      fact,
      completions: loose,
      gap: fact,
    });
  }
  return rows;
}
