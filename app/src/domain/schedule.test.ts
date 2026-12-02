import { describe, expect, it } from "vitest";
import { dueNotifications, minutesUntilQuietEnds, type SchedulableTask } from "./schedule";

const settings = { remindersEnabled: true, morningAt: "08:30", eveningAt: "21:00" };
const task = (over: Partial<SchedulableTask> = {}): SchedulableTask => ({
  id: "t1",
  title: "Читати",
  plannedDate: "2026-12-01",
  plannedTime: "10:00:00",
  rrule: null,
  ...over,
});
const at = (hhmm: string, date = "2026-12-01") => ({ date, minutes: Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) });
const kinds = (now: ReturnType<typeof at>, tasks: SchedulableTask[], done: string[] = [], s = settings) =>
  dueNotifications(now, s, tasks, (id) => done.includes(id)).map((d) => d.kind);

describe("dueNotifications", () => {
  it("sends the morning plan and the evening summary inside their windows only", () => {
    expect(kinds(at("08:30"), [])).toEqual(["morning"]);
    expect(kinds(at("08:59"), [])).toEqual(["morning"]);
    expect(kinds(at("09:00"), [])).toEqual([]);
    expect(kinds(at("21:10"), [])).toEqual(["evening"]);
  });

  it("reminds about a timed task at its time, then nudges once if it is still open", () => {
    expect(kinds(at("09:59"), [task()])).toEqual([]);
    expect(kinds(at("10:00"), [task()])).toEqual(["task"]);
    expect(kinds(at("11:30"), [task()])).toEqual(["nudge"]);
    expect(kinds(at("12:00"), [task()])).toEqual([]);
  });

  it("stays silent for done tasks, untimed tasks and other days", () => {
    expect(kinds(at("10:00"), [task()], ["t1"])).toEqual([]);
    expect(kinds(at("10:00"), [task({ plannedTime: null })])).toEqual([]);
    expect(kinds(at("10:00", "2026-12-02"), [task()])).toEqual([]);
  });

  it("follows recurring tasks and uses the time in the key", () => {
    const daily = task({ rrule: "FREQ=DAILY" });
    const [due] = dueNotifications(at("10:05", "2026-12-05"), settings, [daily], () => false);
    expect(due).toMatchObject({ kind: "task", key: "task:t1:2026-12-05:1000:1" });
  });

  it("does not nudge at night, but still reminds about a task timed at night", () => {
    const late = task({ plannedTime: "21:00:00" });
    expect(kinds(at("22:30"), [late])).toEqual([]);
    expect(kinds(at("23:00"), [task({ plannedTime: "23:00:00" })])).toEqual(["task"]);
  });

  it("sends nothing when reminders are off", () => {
    expect(kinds(at("10:00"), [task()], [], { ...settings, remindersEnabled: false })).toEqual([]);
  });
});

describe("minutesUntilQuietEnds", () => {
  it("is zero in the daytime and counts to 08:00 at night", () => {
    expect(minutesUntilQuietEnds(12 * 60)).toBe(0);
    expect(minutesUntilQuietEnds(23 * 60)).toBe(9 * 60);
    expect(minutesUntilQuietEnds(6 * 60 + 30)).toBe(90);
  });
});
