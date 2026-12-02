import type { InferSelectModel } from "drizzle-orm";
import type * as s from "@/server/db/schema";

/** JSON over the wire turns Date into an ISO string. */
export type Dto<T> = {
  [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K];
};

export type Area = Dto<InferSelectModel<typeof s.areas>>;
export type List = Dto<InferSelectModel<typeof s.lists>>;
export type Goal = Dto<InferSelectModel<typeof s.goals>>;
export type Task = Dto<InferSelectModel<typeof s.tasks>> & { goalIds: string[] };
export type Completion = Dto<InferSelectModel<typeof s.completions>>;
export type Note = Dto<InferSelectModel<typeof s.notes>>;
export type WorldEntry = Dto<InferSelectModel<typeof s.worldEntries>>;
export type Resource = Dto<InferSelectModel<typeof s.resources>>;

export type Importance = 1 | 2 | 3;
export type TaskKind = Task["kind"];

export interface Bootstrap {
  user: { id: string; name: string; email: string; guest: boolean; admin: boolean };
  /** True when this is the demo sandbox, not the person's own data. */
  demo: boolean;
  areas: Area[];
  lists: List[];
  goals: Goal[];
  tasks: Task[];
  notes: Note[];
  completions: Completion[];
  worldEntries: WorldEntry[];
  resources: Resource[];
  settings: ReminderPrefs;
}

export interface ReminderPrefs {
  remindersEnabled: boolean;
  timezone: string;
  morningAt: string;
  eveningAt: string;
  focus: string | null;
  onboarded: boolean;
}
