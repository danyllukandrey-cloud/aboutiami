import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date());

/* ---------- Better Auth (model names must stay: user, session, account, verification) ---------- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  /** Login name (Better Auth username plugin), stored lowercase. */
  username: text("username").unique(),
  displayUsername: text("display_username"),
  /** A guest: came in without signing in (Better Auth anonymous plugin). */
  isAnonymous: boolean("is_anonymous").default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("account_user_idx").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ---------- Domain ---------- */

const owner = () =>
  text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

/** 3 = дуже важлива, 2 = важлива, 1 = звичайна, null = не вказано */
const importance = () => smallint("importance");

/** Сфера життя. Її важливість — це «Декларація». */
export const areas = pgTable(
  "areas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    name: text("name").notNull(),
    motive: text("motive"),
    description: text("description"),
    why: text("why"),
    importance: importance(),
    position: integer("position").default(0).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("areas_user_idx").on(t.userId)],
);

/** Тематичний список. Власної важливості немає — успадковує від сфери. */
export const lists = pgTable(
  "lists",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    areaId: uuid("area_id").references(() => areas.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    position: integer("position").default(0).notNull(),
    /** Id of the Google Tasks list this one was imported from; a repeated import lands in the same list. */
    externalId: text("external_id"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("lists_user_idx").on(t.userId), uniqueIndex("lists_user_external_idx").on(t.userId, t.externalId)],
);

export const goalStatus = pgEnum("goal_status", ["active", "achieved", "dropped"]);
export const datePrecision = pgEnum("date_precision", ["day", "month", "year"]);

/** Ціль. До сфери належить лише через завдання. */
export const goals = pgTable(
  "goals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    title: text("title").notNull(),
    outcome: text("outcome"),
    successCriteria: text("success_criteria"),
    importance: importance(),
    targetDate: date("target_date"),
    targetPrecision: datePrecision("target_precision"),
    status: goalStatus("status").default("active").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("goals_user_idx").on(t.userId)],
);

/**
 * Тип справи:
 * simple — звичайна; base — базовий щоденний рівень; process — тривалий процес;
 * checklist — процедура з кроків; measured — є показник і ціль.
 */
export const taskKind = pgEnum("task_kind", ["simple", "base", "process", "checklist", "measured"]);
export const taskSource = pgEnum("task_source", ["manual", "ai", "note", "google_tasks"]);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    listId: uuid("list_id").references(() => lists.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    kind: taskKind("kind").default("simple").notNull(),
    importance: importance(),
    starred: boolean("starred").default(false).notNull(),
    plannedDate: date("planned_date"),
    plannedTime: time("planned_time"),
    durationMin: integer("duration_min"),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    /** RFC 5545 RRULE (сумісно з Google Calendar) */
    rrule: text("rrule"),
    metricName: text("metric_name"),
    metricUnit: text("metric_unit"),
    metricTarget: numeric("metric_target"),
    metricActual: numeric("metric_actual"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    source: taskSource("source").default("manual").notNull(),
    externalId: text("external_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("tasks_user_idx").on(t.userId),
    index("tasks_user_planned_idx").on(t.userId, t.plannedDate),
    // One Google task is imported once, however many times the import runs.
    uniqueIndex("tasks_user_google_idx").on(t.userId, t.externalId).where(sql`${t.source} = 'google_tasks'`),
  ],
);

export const taskGoals = pgTable(
  "task_goals",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.goalId] })],
);

export const taskSteps = pgTable(
  "task_steps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    position: integer("position").default(0).notNull(),
  },
  (t) => [index("task_steps_task_idx").on(t.taskId)],
);

/** «Факт»: одне виконання (для повторюваних — одна поява). */
export const completions = pgTable(
  "completions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    occurrenceDate: date("occurrence_date").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow().notNull(),
    value: numeric("value"),
    focusMinutes: integer("focus_minutes"),
    note: text("note"),
  },
  (t) => [
    index("completions_user_date_idx").on(t.userId, t.occurrenceDate),
    index("completions_task_idx").on(t.taskId),
  ],
);

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    text: text("text").notNull(),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("notes_user_created_idx").on(t.userId, t.createdAt)],
);

/** «Картина світу»: власні записи про важливе. */
export const worldEntries = pgTable(
  "world_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    title: text("title").notNull(),
    body: text("body"),
    position: integer("position").default(0).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("world_entries_user_idx").on(t.userId)],
);

export const resources = pgTable(
  "resources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    name: text("name").notNull(),
    url: text("url").notNull(),
    about: text("about"),
    topic: text("topic"),
    areaId: uuid("area_id").references(() => areas.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("resources_user_idx").on(t.userId)],
);

/** Telegram account linked to an app user (bot chat + Mini App auto sign-in). */
export const telegramAccounts = pgTable("telegram_accounts", {
  telegramId: bigint("telegram_id", { mode: "number" }).primaryKey(),
  userId: owner().unique(),
  username: text("username"),
  firstName: text("first_name"),
  linkedAt: timestamp("linked_at", { withTimezone: true }).defaultNow().notNull(),
});

export const actorKind = pgEnum("actor_kind", ["user", "ai"]);

/** Журнал команд: для «скасувати» і щоб бачити, що зробив ШІ. */
export const commandLog = pgTable(
  "command_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    actor: actorKind("actor").notNull(),
    command: text("command").notNull(),
    input: jsonb("input").notNull(),
    result: jsonb("result"),
    undo: jsonb("undo"),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("command_log_user_created_idx").on(t.userId, t.createdAt)],
);

/** Облік витрат ШІ на користувача: ключі спільні, ліміти обов'язкові. */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_user_created_idx").on(t.userId, t.createdAt)],
);

/* ---------- Scheduler: reminders, coach follow-ups, day summaries ---------- */

/** Per-user reminder preferences. A missing row means defaults (see scheduler/settings.ts). */
export const userSettings = pgTable("user_settings", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  remindersEnabled: boolean("reminders_enabled").default(true).notNull(),
  timezone: text("timezone").default("Europe/Kyiv").notNull(),
  /** Local HH:MM of the morning plan and the evening summary. */
  morningAt: text("morning_at").default("08:30").notNull(),
  eveningAt: text("evening_at").default("21:00").notNull(),
  /** The one thing the person is working towards now, in their own words; set during onboarding. */
  focus: text("focus"),
  /** When the first conversation with the companion ended (or was skipped). Null: onboarding still ahead. */
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }),
  updatedAt: updatedAt(),
});

/** A message the companion promised to send later ("ask me in two hours how it went"). */
export const followups = pgTable(
  "followups",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    text: text("text").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("followups_due_idx").on(t.dueAt)],
);

/** One row per notification already sent, so a scheduler tick never sends it twice. */
export const notificationLog = pgTable(
  "notification_log",
  {
    userId: owner(),
    /** e.g. "morning:2026-12-01", "task:<id>:2026-12-01:0930:1" */
    key: text("key").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/** Evening summary of a day; recent ones are given back to the companion as memory. */
export const daySummaries = pgTable(
  "day_summaries",
  {
    userId: owner(),
    date: date("date").notNull(),
    text: text("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.date] })],
);

/** The Telegram conversation with the companion: survives restarts, and holds what the bot itself sent. */
export const chatTurns = pgTable(
  "chat_turns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: owner(),
    role: text("role").$type<"me" | "ai">().notNull(),
    text: text("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("chat_turns_user_created_idx").on(t.userId, t.createdAt)],
);

/* ---------- Google Calendar: tasks with a date are mirrored as events ---------- */

/** Per-user state of the calendar mirror. The Google tokens themselves live in `account`. */
export const googleSync = pgTable("google_sync", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").default(true).notNull(),
  /** The app's own calendar in the person's Google account; created on the first sync. */
  calendarId: text("calendar_id"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  lastError: text("last_error"),
});

/**
 * Which Google event mirrors which task. No foreign key to tasks on purpose:
 * the row must outlive a deleted task so that its event can be removed too.
 */
export const calendarEvents = pgTable(
  "calendar_events",
  {
    taskId: uuid("task_id").primaryKey(),
    userId: owner(),
    eventId: text("event_id").notNull(),
    /** Fingerprint of what was sent; an unchanged task is not sent again. */
    hash: text("hash").notNull(),
    syncedAt: timestamp("synced_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("calendar_events_user_idx").on(t.userId)],
);
