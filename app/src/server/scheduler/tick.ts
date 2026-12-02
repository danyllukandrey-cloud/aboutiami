import { and, eq, isNull, lte } from "drizzle-orm";
import { shiftISODate } from "@/domain/dates";
import { occursOn } from "@/domain/recurrence";
import { dueNotifications, isQuiet, minutesUntilQuietEnds, type Due } from "@/domain/schedule";
import { runCompanion } from "@/server/companion/run";
import { db } from "@/server/db";
import { completions, daySummaries, followups, notificationLog, tasks, telegramAccounts } from "@/server/db/schema";
import { escapeHtml, tg, type InlineKeyboard } from "@/server/telegram/api";
import { syncAllCalendars } from "@/server/google/sync";
import { removeStaleGuests } from "@/server/guest";
import { remember } from "@/server/telegram/memory";
import { renderToday } from "@/server/telegram/today";
import { getSettings, localNow } from "./settings";

type TaskRow = typeof tasks.$inferSelect;

async function send(chatId: number, text: string, keyboard?: InlineKeyboard) {
  await tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", reply_markup: keyboard });
}

/** Records the key as sent. False means another tick already took it. */
async function claim(userId: string, key: string): Promise<boolean> {
  const rows = await db.insert(notificationLog).values({ userId, key }).onConflictDoNothing().returning({ key: notificationLog.key });
  return rows.length > 0;
}

async function release(userId: string, key: string) {
  await db.delete(notificationLog).where(and(eq(notificationLog.userId, userId), eq(notificationLog.key, key)));
}

const time = (t: TaskRow) => (t.plannedTime ? t.plannedTime.slice(0, 5) : "");

function taskReminder(t: TaskRow): [string, InlineKeyboard] {
  return [
    `⏰ <b>${time(t)}</b> · ${escapeHtml(t.title)}`,
    {
      inline_keyboard: [
        [
          { text: "✓ Готово", callback_data: `rdone:${t.id}` },
          { text: "+1 год", callback_data: `snooze:${t.id}` },
          { text: "На завтра", callback_data: `tmrw:${t.id}` },
        ],
      ],
    },
  ];
}

function taskNudge(t: TaskRow): [string, InlineKeyboard] {
  return [
    `Ще актуально: <b>${escapeHtml(t.title)}</b>?\nЯкщо не сьогодні — перенесу на завтра одним дотиком.`,
    {
      inline_keyboard: [
        [
          { text: "✓ Зроблено", callback_data: `rdone:${t.id}` },
          { text: "На завтра", callback_data: `tmrw:${t.id}` },
        ],
      ],
    },
  ];
}

async function morning(userId: string, chatId: number) {
  const [{ text, keyboard }, settings] = await Promise.all([renderToday(userId), getSettings(userId)]);
  const focus = settings.focus ? `\n🎯 ${escapeHtml(settings.focus)}` : "";
  await send(chatId, `☀️ Доброго ранку.${focus}\n\n${text}`, keyboard.inline_keyboard.length ? keyboard : undefined);
}

async function evening(userId: string, chatId: number, date: string, today: TaskRow[], isDone: (id: string) => boolean) {
  const done = today.filter((t) => isDone(t.id));
  const left = today.filter((t) => !isDone(t.id));
  let summary: string;
  try {
    // The coach's own words; no tools here, a scheduled job must not change data by itself.
    const result = await runCompanion(
      userId,
      "Підсумуй мій сьогоднішній день як тренер: два-три речення — що вдалося, що лишилося, і один конкретний крок на завтра. Без списків і без привітань.",
      [],
      undefined,
      "telegram",
      { noTools: true },
    );
    summary = result.reply;
  } catch {
    summary =
      today.length === 0
        ? "Сьогодні в плані нічого не було. Напиши, що хочеш зробити завтра, — я розкладу."
        : `Сьогодні виконано ${done.length} із ${today.length}.${left.length ? ` Лишилося: ${left.map((t) => t.title).join(", ")}.` : " Усе заплановане зроблено."}`;
  }
  await db
    .insert(daySummaries)
    .values({ userId, date, text: summary })
    .onConflictDoUpdate({ target: [daySummaries.userId, daySummaries.date], set: { text: summary } });

  const movable = left.filter((t) => !t.rrule);
  await send(
    chatId,
    `🌙 <b>Підсумок дня</b>\n\n${escapeHtml(summary)}`,
    movable.length ? { inline_keyboard: [[{ text: `Перенести незроблене на завтра (${movable.length})`, callback_data: "tmrwall" }]] } : undefined,
  );
  await remember(userId, { role: "ai", text: `Підсумок дня: ${summary}` }).catch(() => undefined);
}

async function deliver(due: Due, userId: string, chatId: number, date: string, today: TaskRow[], isDone: (id: string) => boolean) {
  if (!("taskId" in due)) {
    return due.kind === "morning" ? morning(userId, chatId) : evening(userId, chatId, date, today, isDone);
  }
  const task = today.find((t) => t.id === due.taskId);
  if (!task) return;
  const [text, keyboard] = due.kind === "task" ? taskReminder(task) : taskNudge(task);
  await send(chatId, text, keyboard);
  // So that a plain-text answer ("зробив", "не встигаю") has something to refer to.
  await remember(userId, { role: "ai", text: due.kind === "task" ? `Нагадав про справу: ${task.title}` : `Спитав, чи ще актуальна справа: ${task.title}` }).catch(() => undefined);
}

/** Coach follow-ups whose time has come. At night they wait until the morning. */
async function sendFollowups(now: Date): Promise<number> {
  const due = await db
    .select({ f: followups, chatId: telegramAccounts.telegramId })
    .from(followups)
    .innerJoin(telegramAccounts, eq(telegramAccounts.userId, followups.userId))
    .where(and(isNull(followups.sentAt), lte(followups.dueAt, now)));
  let sent = 0;
  for (const { f, chatId } of due) {
    const settings = await getSettings(f.userId);
    const local = localNow(settings.timezone, now);
    if (isQuiet(local.minutes)) {
      const later = new Date(now.getTime() + minutesUntilQuietEnds(local.minutes) * 60_000);
      await db.update(followups).set({ dueAt: later }).where(eq(followups.id, f.id));
      continue;
    }
    // Claim first so a parallel tick cannot send it twice.
    const [mine] = await db
      .update(followups)
      .set({ sentAt: now })
      .where(and(eq(followups.id, f.id), isNull(followups.sentAt)))
      .returning({ id: followups.id });
    if (!mine) continue;
    try {
      await send(chatId, `💬 ${escapeHtml(f.text)}`);
      sent++;
      await remember(f.userId, { role: "ai", text: f.text }).catch(() => undefined);
    } catch (error) {
      console.error("followup send failed", error instanceof Error ? error.message : error);
      await db.update(followups).set({ sentAt: null }).where(eq(followups.id, f.id));
    }
  }
  return sent;
}

/** One scheduler pass. Called every minute; safe to call more often or in parallel. */
export async function runTick(now = new Date()): Promise<{ users: number; sent: number; failed: number }> {
  const linked = await db.select({ userId: telegramAccounts.userId, chatId: telegramAccounts.telegramId }).from(telegramAccounts);
  let sent = 0;
  let failed = 0;

  // Housekeeping once an hour: guests who never came back.
  if (now.getUTCMinutes() === 0) {
    await removeStaleGuests(now).catch((error) => console.error("guest cleanup failed", error));
  }

  // A safety net for the calendar mirror: catches whatever a direct sync missed.
  if (now.getUTCMinutes() % 10 === 0) void syncAllCalendars().catch((error) => console.error("calendar sync failed", error));

  for (const { userId, chatId } of linked) {
    const settings = await getSettings(userId);
    if (!settings.remindersEnabled) continue;
    const local = localNow(settings.timezone, now);

    const [rows, doneRows] = await Promise.all([
      db.select().from(tasks).where(eq(tasks.userId, userId)),
      db
        .select({ taskId: completions.taskId })
        .from(completions)
        .where(and(eq(completions.userId, userId), eq(completions.occurrenceDate, local.date))),
    ]);
    const doneIds = new Set(doneRows.map((r) => r.taskId));
    const byId = new Map(rows.map((t) => [t.id, t]));
    const isDone = (id: string) => {
      const t = byId.get(id);
      return doneIds.has(id) || Boolean(t && !t.rrule && t.completedAt);
    };
    const today = rows.filter((t) => occursOn(t, local.date));

    for (const due of dueNotifications(local, settings, today, isDone)) {
      if (!(await claim(userId, due.key))) continue;
      try {
        await deliver(due, userId, chatId, local.date, today, isDone);
        sent++;
      } catch (error) {
        failed++;
        console.error(`notification ${due.key} failed`, error instanceof Error ? error.message : error);
        await release(userId, due.key);
      }
    }
  }

  sent += await sendFollowups(now);
  return { users: linked.length, sent, failed };
}

/** Moves a task (or every open one-off task of the day) to the next day. Used by the reminder buttons. */
export function tomorrowOf(date: string): string {
  return shiftISODate(date, 1);
}
