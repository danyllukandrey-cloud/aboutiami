import { makeAutoObservable, runInAction } from "mobx";
import { declarationFact } from "@/domain/declarationFact";
import { shiftISODate, toISODate } from "@/domain/dates";
import { onboardingOpener } from "@/domain/onboarding";
import { occursOn } from "@/domain/recurrence";
import type {
  Area,
  Bootstrap,
  Completion,
  Goal,
  Importance,
  List,
  Note,
  ReminderPrefs,
  Resource,
  Task,
  WorldEntry,
} from "@/domain/types";
import type { CommandInput } from "@/server/commands/registry";
import {
  ApiError,
  askCompanion,
  fetchBootstrap,
  fetchCompanionProviders,
  resetDemoSpace,
  runCommand,
  transcribeVoice,
  setDemoSpace,
  type CompanionProvider,
} from "./api";

const DEMO_KEY = "iami-demo";

export interface ChatMessage {
  id: string;
  role: "me" | "ai";
  text: string;
  /** Number of commands the companion ran for this reply. */
  actions?: number;
  provider?: CompanionProvider["id"];
  error?: boolean;
}

type Status = "idle" | "loading" | "ready" | "unauthorized" | "error";

const byTime = (a: Task, b: Task) => (a.plannedTime ?? "").localeCompare(b.plannedTime ?? "");
/** Stable order regardless of which server response arrived first. */
const byPosition = <T extends { position: number; createdAt: string }>(a: T, b: T) =>
  a.position - b.position || a.createdAt.localeCompare(b.createdAt);

export class RootStore {
  status: Status = "idle";
  /** Last failed action, shown as a banner. */
  error: string | null = null;
  /** Local calendar date, set on the client only (no Date during prerender). */
  today = "";
  user: Bootstrap["user"] | null = null;

  areas = new Map<string, Area>();
  lists = new Map<string, List>();
  goals = new Map<string, Goal>();
  tasks = new Map<string, Task>();
  notes: Note[] = [];
  completions: Completion[] = [];
  worldEntries: WorldEntry[] = [];
  resources: Resource[] = [];
  settings: ReminderPrefs | null = null;
  /** Day shown on the Plan screen. */
  planDay = "";
  /** Local time HH:MM, refreshed by the shell (for the "now" line). */
  clock = "";

  /** Conversation with the companion (kept for the session). */
  chat: ChatMessage[] = [];
  /** The Demo tab is on: everything shown and changed belongs to the sample sandbox. */
  demo = false;
  chatBusy = false;
  /** A voice message is being transcribed. */
  chatHearing = false;
  providers: CompanionProvider[] = [];
  provider: CompanionProvider["id"] | null = null;

  constructor() {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  /* ---------- loading ---------- */

  async load() {
    if (this.status !== "ready") this.status = "loading";
    try {
      const data = await fetchBootstrap();
      runInAction(() => {
        this.tick();
        if (!this.planDay) this.planDay = this.today;
        this.user = data.user;
        this.demo = data.demo;
        this.areas = new Map(data.areas.map((a) => [a.id, a]));
        this.lists = new Map(data.lists.map((l) => [l.id, l]));
        this.goals = new Map(data.goals.map((g) => [g.id, g]));
        this.tasks = new Map(data.tasks.map((t) => [t.id, t]));
        this.notes = data.notes;
        this.completions = data.completions;
        this.worldEntries = data.worldEntries;
        this.resources = data.resources;
        this.settings = data.settings;
        this.status = "ready";
      });
    } catch (e) {
      runInAction(() => {
        this.status = e instanceof ApiError && e.status === 401 ? "unauthorized" : "error";
        this.error = e instanceof Error ? e.message : String(e);
      });
    }
  }

  tick() {
    const now = new Date();
    this.clock = now.toTimeString().slice(0, 5);
    this.today = toISODate(now);
  }

  dismissError() {
    this.error = null;
  }

  /** Run a command; on failure roll back and show the error. */
  private async attempt<T>(action: () => Promise<T>, rollback?: () => void): Promise<T | undefined> {
    try {
      return await action();
    } catch (e) {
      runInAction(() => {
        rollback?.();
        this.error = e instanceof Error ? e.message : String(e);
      });
      return undefined;
    }
  }

  /* ---------- derived ---------- */

  get activeAreas(): Area[] {
    return [...this.areas.values()].filter((a) => !a.archivedAt).sort(byPosition);
  }

  listsOf(areaId: string | null): List[] {
    return [...this.lists.values()].filter((l) => !l.archivedAt && l.areaId === areaId).sort(byPosition);
  }

  areaOfTask(task: Task): Area | null {
    const list = task.listId ? this.lists.get(task.listId) : undefined;
    return list?.areaId ? (this.areas.get(list.areaId) ?? null) : null;
  }

  private get doneKeys(): Set<string> {
    return new Set(this.completions.map((c) => `${c.taskId}|${c.occurrenceDate}`));
  }

  isDone(task: Task, date = this.today): boolean {
    if (this.doneKeys.has(`${task.id}|${date}`)) return true;
    return !task.rrule && task.completedAt !== null;
  }

  tasksOn(date: string): Task[] {
    return [...this.tasks.values()].filter((t) => occursOn(t, date));
  }

  setPlanDay(day: string) {
    this.planDay = day;
  }

  /** Plan for the selected day: timed, untimed, and open tasks with a deadline. */
  get plan() {
    const date = this.planDay || this.today;
    const planned = this.tasksOn(date);
    const plannedIds = new Set(planned.map((t) => t.id));
    const deadlines = [...this.tasks.values()]
      .filter((t) => t.deadlineAt && !plannedIds.has(t.id) && !this.isDone(t, date))
      .sort((a, b) => a.deadlineAt!.localeCompare(b.deadlineAt!));
    return {
      date,
      timed: planned.filter((t) => t.plannedTime).sort(byTime),
      untimed: planned.filter((t) => !t.plannedTime),
      deadlines,
      done: planned.filter((t) => this.isDone(t, date)).length,
      total: planned.length,
    };
  }

  /** Right-hand "day overview": progress, starred and nearest deadlines. */
  get overview() {
    const planned = this.tasksOn(this.today);
    const open = [...this.tasks.values()].filter((t) => !this.isDone(t));
    return {
      done: planned.filter((t) => this.isDone(t)).length,
      total: planned.length,
      starred: open.filter((t) => t.starred).slice(0, 3),
      soon: open
        .filter((t) => t.deadlineAt && t.deadlineAt.slice(0, 10) >= this.today)
        .sort((a, b) => a.deadlineAt!.localeCompare(b.deadlineAt!))
        .slice(0, 3),
    };
  }

  /** Open tasks of a list. */
  tasksOfList(listId: string | null): Task[] {
    return [...this.tasks.values()].filter((t) => t.listId === listId);
  }

  /** Tasks not yet placed on any day. */
  get unplanned(): Task[] {
    return [...this.tasks.values()].filter((t) => !t.plannedDate && !this.isDone(t));
  }

  get scheduled(): Task[] {
    return [...this.tasks.values()]
      .filter((t) => t.plannedDate && !this.isDone(t, t.plannedDate))
      .sort((a, b) => a.plannedDate!.localeCompare(b.plannedDate!));
  }

  declarationFact(days: number) {
    return declarationFact({
      areas: this.activeAreas,
      lists: [...this.lists.values()],
      tasks: [...this.tasks.values()],
      completions: this.completions,
      from: shiftISODate(this.today, -(days - 1)),
      to: this.today,
    });
  }

  /* ---------- notes ---------- */

  async addNote(text: string) {
    const temp: Note = {
      id: `temp-${crypto.randomUUID()}`,
      userId: this.user?.id ?? "",
      text,
      taskId: null,
      archivedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.notes.push(temp);
    const saved = await this.attempt(
      () => runCommand("note.create", { text }),
      () => (this.notes = this.notes.filter((n) => n !== temp)),
    );
    if (saved) runInAction(() => (this.notes = this.notes.map((n) => (n.id === temp.id ? saved : n))));
  }

  async archiveNote(note: Note) {
    const before = this.notes;
    this.notes = this.notes.filter((n) => n.id !== note.id);
    await this.attempt(() => runCommand("note.archive", { id: note.id }), () => (this.notes = before));
  }

  async noteToTask(note: Note, plannedDate: string | null = null) {
    const result = await this.attempt(() => runCommand("note.toTask", { id: note.id, plannedDate }));
    if (!result) return;
    runInAction(() => {
      this.tasks.set(result.task.id, result.task);
      this.notes = this.notes.map((n) => (n.id === note.id ? result.note : n));
    });
  }

  /* ---------- tasks ---------- */

  async createTask(input: CommandInput<"task.create">) {
    const task = await this.attempt(() => runCommand("task.create", input));
    if (task) runInAction(() => this.tasks.set(task.id, task));
    return task;
  }

  async updateTask(task: Task, patch: Omit<CommandInput<"task.update">, "id">) {
    const before = task;
    this.tasks.set(task.id, { ...task, ...(patch as Partial<Task>) });
    const saved = await this.attempt(
      () => runCommand("task.update", { id: task.id, ...patch }),
      () => this.tasks.set(task.id, before),
    );
    if (saved) runInAction(() => this.tasks.set(saved.id, saved));
  }

  planForToday(task: Task) {
    return this.updateTask(task, { plannedDate: this.today });
  }

  async toggleDone(task: Task, date = this.today) {
    if (this.isDone(task, date)) {
      const before = { completions: this.completions, task };
      this.completions = this.completions.filter((c) => !(c.taskId === task.id && c.occurrenceDate === date));
      this.tasks.set(task.id, { ...task, completedAt: null });
      await this.attempt(
        () => runCommand("task.uncomplete", { id: task.id, occurrenceDate: date }),
        () => {
          this.completions = before.completions;
          this.tasks.set(task.id, before.task);
        },
      );
      return;
    }
    const now = new Date().toISOString();
    const temp: Completion = {
      id: `temp-${crypto.randomUUID()}`,
      userId: task.userId,
      taskId: task.id,
      occurrenceDate: date,
      completedAt: now,
      value: null,
      focusMinutes: null,
      note: null,
    };
    this.completions.push(temp);
    if (!task.rrule) this.tasks.set(task.id, { ...task, completedAt: now });
    const result = await this.attempt(
      () => runCommand("task.complete", { id: task.id, occurrenceDate: date }),
      () => {
        this.completions = this.completions.filter((c) => c !== temp);
        this.tasks.set(task.id, task);
      },
    );
    if (result) {
      runInAction(() => {
        this.completions = this.completions.map((c) => (c.id === temp.id ? result.completion : c));
      });
    }
  }

  async deleteTask(task: Task) {
    this.tasks.delete(task.id);
    await this.attempt(() => runCommand("task.delete", { id: task.id }), () => this.tasks.set(task.id, task));
  }

  /* ---------- life ---------- */

  async createArea(name: string) {
    const area = await this.attempt(() => runCommand("area.create", { name }));
    if (area) runInAction(() => this.areas.set(area.id, area));
  }

  async setAreaImportance(area: Area, importance: Importance | null) {
    this.areas.set(area.id, { ...area, importance });
    await this.attempt(
      () => runCommand("area.update", { id: area.id, importance }),
      () => this.areas.set(area.id, area),
    );
  }

  async createList(name: string, areaId: string | null) {
    const list = await this.attempt(() => runCommand("list.create", { name, areaId }));
    if (list) runInAction(() => this.lists.set(list.id, list));
  }

  async saveWorld(entry: WorldEntry, body: string) {
    const before = this.worldEntries;
    this.worldEntries = before.map((e) => (e.id === entry.id ? { ...e, body } : e));
    await this.attempt(() => runCommand("world.save", { id: entry.id, body }), () => (this.worldEntries = before));
  }

  async addWorldEntry(title: string) {
    const entry = await this.attempt(() => runCommand("world.save", { title }));
    if (entry) runInAction(() => this.worldEntries.push(entry));
  }

  async createResource(input: CommandInput<"resource.create">) {
    const resource = await this.attempt(() => runCommand("resource.create", input));
    if (resource) runInAction(() => this.resources.push(resource));
    return resource;
  }

  async updateSettings(patch: Partial<ReminderPrefs>) {
    const before = this.settings;
    if (before) this.settings = { ...before, ...patch };
    const saved = await this.attempt(() => runCommand("settings.update", patch), () => (this.settings = before));
    if (saved) runInAction(() => (this.settings = saved));
  }

  /* ---------- demo sandbox ---------- */

  /** Remembers the Demo tab across a page reload within the same browser tab. */
  restoreSpace() {
    try {
      if (sessionStorage.getItem(DEMO_KEY) === "1") setDemoSpace(true);
    } catch {}
  }

  /** Switches between the person's own data and the demo sandbox. */
  async setDemo(on: boolean) {
    setDemoSpace(on);
    try {
      if (on) sessionStorage.setItem(DEMO_KEY, "1");
      else sessionStorage.removeItem(DEMO_KEY);
    } catch {}
    // The conversation belongs to the data it was about.
    this.chat = [];
    this.planDay = "";
    await this.load();
  }

  async resetDemo() {
    const ok = await this.attempt(() => resetDemoSpace());
    if (ok) {
      runInAction(() => (this.chat = []));
      await this.load();
    }
  }

  /* ---------- companion ---------- */

  async loadProviders() {
    if (this.providers.length) return;
    try {
      const { providers } = await fetchCompanionProviders();
      runInAction(() => {
        this.providers = providers;
        this.provider = providers[0]?.id ?? null;
      });
    } catch {
      // The chat shows its own error on the first message.
    }
  }

  setProvider(id: CompanionProvider["id"]) {
    this.provider = id;
  }

  async ask(text: string) {
    if (this.chatBusy) return;
    const history = this.chat.filter((m) => !m.error).map(({ role, text }) => ({ role, text }));
    this.chat.push({ id: crypto.randomUUID(), role: "me", text });
    this.chatBusy = true;
    try {
      const res = await askCompanion({ message: text, history, provider: this.provider ?? undefined });
      const done = res.actions.filter((a) => a.ok).length;
      runInAction(() => {
        this.chat.push({ id: crypto.randomUUID(), role: "ai", text: res.reply, actions: done, provider: res.provider });
      });
      // The companion changed data through commands: show it everywhere.
      if (done > 0) await this.load();
    } catch (e) {
      runInAction(() => {
        this.chat.push({
          id: crypto.randomUUID(),
          role: "ai",
          text: e instanceof Error ? e.message : String(e),
          error: true,
        });
      });
    } finally {
      runInAction(() => (this.chatBusy = false));
    }
  }

  /** A voice message from the chat: transcribe it, then send it as an ordinary message. */
  async sayByVoice(audio: Blob) {
    if (this.chatBusy || this.chatHearing) return;
    this.chatHearing = true;
    try {
      const { text } = await transcribeVoice(audio);
      runInAction(() => (this.chatHearing = false));
      await this.ask(text);
    } catch (e) {
      runInAction(() => (this.chatHearing = false));
      this.chatProblem(e instanceof Error ? e.message : String(e));
    }
  }

  chatProblem(text: string) {
    this.chat.push({ id: crypto.randomUUID(), role: "ai", text, error: true });
  }

  /* ---------- onboarding ---------- */

  /** True until the first conversation with the companion is finished or skipped. */
  get onboarding(): boolean {
    return this.settings !== null && !this.settings.onboarded;
  }

  /** Opens the chat with the companion's first question; the conversation then leads to a focus. */
  beginOnboarding() {
    if (!this.onboarding || this.chat.length > 0) return;
    const firstName = this.user?.guest ? undefined : this.user?.name?.trim().split(/\s+/)[0];
    this.chat.push({ id: crypto.randomUUID(), role: "ai", text: onboardingOpener(firstName) });
  }

  async skipOnboarding() {
    const saved = await this.attempt(() => runCommand("onboarding.finish", {}));
    if (saved) runInAction(() => (this.settings = saved));
  }

  async createGoal(title: string) {
    const goal = await this.attempt(() => runCommand("goal.create", { title }));
    if (goal) runInAction(() => this.goals.set(goal.id, goal));
  }
}
