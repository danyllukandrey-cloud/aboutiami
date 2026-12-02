import type { z } from "zod";
import { followupSchedule, onboardingFinish, resourceCreate, settingsUpdate, worldSave } from "./extra";
import { areaCreate, areaUpdate, goalCreate, goalUpdate, listCreate, listUpdate } from "./life";
import { noteArchive, noteCreate, noteToTask, noteUpdate } from "./notes";
import { taskComplete, taskCreate, taskDelete, taskUncomplete, taskUpdate } from "./tasks";

export const commands = {
  "note.create": noteCreate,
  "note.update": noteUpdate,
  "note.archive": noteArchive,
  "note.toTask": noteToTask,
  "task.create": taskCreate,
  "task.update": taskUpdate,
  "task.complete": taskComplete,
  "task.uncomplete": taskUncomplete,
  "task.delete": taskDelete,
  "area.create": areaCreate,
  "area.update": areaUpdate,
  "list.create": listCreate,
  "list.update": listUpdate,
  "goal.create": goalCreate,
  "goal.update": goalUpdate,
  "world.save": worldSave,
  "resource.create": resourceCreate,
  "followup.schedule": followupSchedule,
  "settings.update": settingsUpdate,
  "onboarding.finish": onboardingFinish,
} as const;

export type Commands = typeof commands;
export type CommandName = keyof Commands;
export type CommandInput<N extends CommandName> = z.input<Commands[N]["input"]>;
export type CommandResult<N extends CommandName> = Awaited<ReturnType<Commands[N]["run"]>>;

export function isCommandName(name: string): name is CommandName {
  return Object.hasOwn(commands, name);
}
