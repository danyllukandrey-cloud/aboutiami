import { describe, expect, it } from "vitest";
import { planImport, type GoogleTask } from "./googleTasks";

const task = (id: string, extra: Partial<GoogleTask> = {}): GoogleTask => ({ id, title: id, status: "needsAction", ...extra });

describe("planImport", () => {
  it("keeps Google's order, each task followed by its subtasks", () => {
    const plan = planImport([
      task("b", { position: "00000000000000000002" }),
      task("a2", { parent: "a", position: "00000000000000000002" }),
      task("a", { position: "00000000000000000001" }),
      task("a1", { parent: "a", position: "00000000000000000001" }),
    ]);
    expect(plan.map((t) => t.externalId)).toEqual(["a", "a1", "a2", "b"]);
  });

  it("names the parent in a subtask's description, before its notes", () => {
    const [, child] = planImport([task("Ремонт"), task("Купити фарбу", { parent: "Ремонт", notes: "біла, 5 л" })]);
    expect(child.description).toBe("Частина справи «Ремонт»\n\nбіла, 5 л");
  });

  it("skips done, deleted, hidden and untitled tasks", () => {
    const plan = planImport([
      task("open"),
      task("done", { status: "completed" }),
      task("deleted", { deleted: true }),
      task("hidden", { hidden: true }),
      task("blank", { title: "   " }),
    ]);
    expect(plan.map((t) => t.externalId)).toEqual(["open"]);
  });

  it("keeps a subtask whose parent is already done, as a task of its own", () => {
    const plan = planImport([task("parent", { status: "completed" }), task("child", { parent: "parent" })]);
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ externalId: "child", description: "Частина справи «parent»" });
  });

  it("takes the date from due and leaves the rest empty", () => {
    const [dated, plain] = planImport([task("dated", { due: "2026-12-05T00:00:00.000Z", position: "1" }), task("plain", { position: "2" })]);
    expect(dated.deadline).toBe("2026-12-05");
    expect(plain).toMatchObject({ deadline: null, description: null });
  });

  it("trims a title that is too long", () => {
    expect(planImport([task("x", { title: "я".repeat(400) })])[0].title).toHaveLength(300);
  });
});
