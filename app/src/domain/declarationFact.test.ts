import { describe, expect, it } from "vitest";
import { declarationFact } from "./declarationFact";

const areas = [
  { id: "learn", name: "Навчання", importance: 3, archivedAt: null },
  { id: "health", name: "Здоров'я", importance: 1, archivedAt: null },
  { id: "old", name: "Архів", importance: 3, archivedAt: "2026-01-01T00:00:00Z" },
];
const lists = [
  { id: "reading", areaId: "learn" },
  { id: "sport", areaId: "health" },
  { id: "misc", areaId: null },
];
const tasks = [
  { id: "t1", listId: "reading" },
  { id: "t2", listId: "sport" },
  { id: "t3", listId: "misc" },
  { id: "t4", listId: null },
];

describe("declarationFact", () => {
  it("compares declared weight with completed share", () => {
    const rows = declarationFact({
      areas,
      lists,
      tasks,
      completions: [
        { taskId: "t2", occurrenceDate: "2026-11-02" },
        { taskId: "t2", occurrenceDate: "2026-11-03" },
        { taskId: "t2", occurrenceDate: "2026-11-04" },
        { taskId: "t1", occurrenceDate: "2026-11-05" },
      ],
      from: "2026-11-01",
      to: "2026-11-07",
    });
    const learn = rows.find((r) => r.areaId === "learn")!;
    const health = rows.find((r) => r.areaId === "health")!;
    expect(learn.declared).toBe(75);
    expect(learn.fact).toBe(25);
    expect(learn.gap).toBe(-50);
    expect(health.declared).toBe(25);
    expect(health.fact).toBe(75);
    expect(rows.some((r) => r.areaId === "old")).toBe(false);
  });

  it("puts tasks without an area into a separate row and ignores out-of-period completions", () => {
    const rows = declarationFact({
      areas,
      lists,
      tasks,
      completions: [
        { taskId: "t3", occurrenceDate: "2026-11-02" },
        { taskId: "t4", occurrenceDate: "2026-11-02" },
        { taskId: "t1", occurrenceDate: "2026-10-01" },
      ],
      from: "2026-11-01",
      to: "2026-11-07",
    });
    const loose = rows.find((r) => r.areaId === null)!;
    expect(loose.completions).toBe(2);
    expect(loose.fact).toBe(100);
    expect(rows.find((r) => r.areaId === "learn")!.completions).toBe(0);
  });

  it("returns zero shares when nothing is declared or done", () => {
    const rows = declarationFact({
      areas: [{ id: "a", name: "A", importance: null, archivedAt: null }],
      lists: [],
      tasks: [],
      completions: [],
      from: "2026-11-01",
      to: "2026-11-07",
    });
    expect(rows).toEqual([
      { areaId: "a", name: "A", importance: null, declared: 0, fact: 0, completions: 0, gap: 0 },
    ]);
  });
});
