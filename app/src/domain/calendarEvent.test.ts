import { describe, expect, it } from "vitest";
import { toCalendarEvent, type CalendarTask } from "./calendarEvent";

const task = (patch: Partial<CalendarTask>): CalendarTask => ({
  title: "Пробіжка",
  description: null,
  plannedDate: "2026-12-03",
  plannedTime: null,
  durationMin: null,
  rrule: null,
  completedAt: null,
  ...patch,
});

describe("toCalendarEvent", () => {
  it("skips a task without a day", () => {
    expect(toCalendarEvent(task({ plannedDate: null }), "Europe/Kyiv")).toBeNull();
  });

  it("makes an all-day event when there is no time", () => {
    expect(toCalendarEvent(task({}), "Europe/Kyiv")).toEqual({
      summary: "Пробіжка",
      start: { date: "2026-12-03" },
      end: { date: "2026-12-04" },
    });
  });

  it("uses the time and duration, half an hour by default, across midnight too", () => {
    const short = toCalendarEvent(task({ plannedTime: "07:00:00" }), "Europe/Kyiv");
    expect(short?.start).toEqual({ dateTime: "2026-12-03T07:00:00", timeZone: "Europe/Kyiv" });
    expect(short?.end).toEqual({ dateTime: "2026-12-03T07:30:00", timeZone: "Europe/Kyiv" });
    const late = toCalendarEvent(task({ plannedDate: "2026-12-31", plannedTime: "23:30", durationMin: 60 }), "Europe/Kyiv");
    expect(late?.end).toEqual({ dateTime: "2027-01-01T00:30:00", timeZone: "Europe/Kyiv" });
  });

  it("carries the repeat rule, with a date-only end for all-day series", () => {
    const timed = toCalendarEvent(task({ plannedTime: "07:00", rrule: "FREQ=WEEKLY;BYDAY=TU,TH,SA" }), "Europe/Kyiv");
    expect(timed?.recurrence).toEqual(["RRULE:FREQ=WEEKLY;BYDAY=TU,TH,SA"]);
    const allDay = toCalendarEvent(task({ rrule: "FREQ=DAILY;UNTIL=20261210T235959Z" }), "Europe/Kyiv");
    expect(allDay?.recurrence).toEqual(["RRULE:FREQ=DAILY;UNTIL=20261210"]);
  });

  it("marks a finished one-off task, and adds the note and the link", () => {
    const event = toCalendarEvent(task({ completedAt: new Date(), description: " Парк " }), "Europe/Kyiv", "https://app/plan");
    expect(event?.summary).toBe("✓ Пробіжка");
    expect(event?.description).toBe("Парк\n\nhttps://app/plan");
  });
});
