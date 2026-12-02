import { describe, expect, it } from "vitest";
import { occursOn } from "./recurrence";

describe("occursOn", () => {
  it("matches a one-off task only on its planned date", () => {
    const task = { plannedDate: "2026-12-01", rrule: null };
    expect(occursOn(task, "2026-12-01")).toBe(true);
    expect(occursOn(task, "2026-12-02")).toBe(false);
  });

  it("expands a weekly rule from the planned date", () => {
    // 2026-11-30 is a Monday
    const task = { plannedDate: "2026-11-30", rrule: "RRULE:FREQ=WEEKLY;BYDAY=MO,TH" };
    expect(occursOn(task, "2026-11-30")).toBe(true);
    expect(occursOn(task, "2026-12-03")).toBe(true);
    expect(occursOn(task, "2026-12-01")).toBe(false);
    expect(occursOn(task, "2026-11-26")).toBe(false);
  });

  it("respects COUNT", () => {
    const task = { plannedDate: "2026-12-01", rrule: "FREQ=DAILY;COUNT=2" };
    expect(occursOn(task, "2026-12-02")).toBe(true);
    expect(occursOn(task, "2026-12-03")).toBe(false);
  });
});
