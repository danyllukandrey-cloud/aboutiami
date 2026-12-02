import type { Importance, TaskKind } from "./types";

export const importanceLabel: Record<Importance, string> = {
  3: "Дуже важлива",
  2: "Важлива",
  1: "Звичайна",
};

export const taskKindLabel: Record<TaskKind, string> = {
  simple: "Разова",
  base: "Базовий рівень",
  process: "Регулярна",
  checklist: "Чекліст",
  measured: "Вимірювана",
};
