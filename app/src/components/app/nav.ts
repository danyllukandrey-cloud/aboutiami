import {
  BookmarkIcon,
  CalendarDaysIcon,
  ChartColumnIcon,
  CircleCheckBigIcon,
  GlobeIcon,
  LayoutGridIcon,
  ListTodoIcon,
  MessageSquareTextIcon,
  SettingsIcon,
  SparklesIcon,
  TargetIcon,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const item = (href: string, label: string, icon: LucideIcon): NavItem => ({ href, label, icon });

export const NOTES = item("/notes", "Нотатки", MessageSquareTextIcon);
export const TASKS = item("/tasks", "Завдання", CircleCheckBigIcon);
export const PLAN = item("/plan", "План", CalendarDaysIcon);
export const COMPANION = item("/companion", "Компаньйон", SparklesIcon);
export const SETTINGS = item("/settings", "Налаштування", SettingsIcon);

/** Sidebar groups: daily use, life structure, reflection. */
export const navGroups: NavItem[][] = [
  [NOTES, TASKS, PLAN],
  [item("/lists", "Списки", ListTodoIcon), item("/areas", "Сфери життя", LayoutGridIcon), item("/goals", "Цілі", TargetIcon)],
  [item("/world", "Картина світу", GlobeIcon), item("/tracker", "Трекер", ChartColumnIcon), item("/resources", "Ресурси", BookmarkIcon)],
];

/** Always visible on the phone. */
export const dockMain: NavItem[] = [NOTES, TASKS, PLAN, COMPANION];
/** Behind "Ще" on the phone. */
export const dockMore: NavItem[] = [...navGroups[1], ...navGroups[2], SETTINGS];
