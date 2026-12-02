"use client";

import { observer } from "mobx-react-lite";
import { useState } from "react";
import { format, parseISO } from "date-fns";
import { uk } from "date-fns/locale";
import { CalendarPlusIcon, FlagIcon, RepeatIcon, StarIcon, Trash2Icon } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { importanceLabel, taskKindLabel } from "@/domain/labels";
import type { Importance, Task, TaskKind } from "@/domain/types";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";

const selectClass = "h-9 w-full rounded-md border bg-transparent px-2 text-sm";

const num = (v: string | null) => (v === null ? null : Number(v));

/**
 * One task line: importance rail, checkbox, title, star. Under the title only
 * what helps to decide: a deadline, progress of a measured task, the list.
 * Click the title to edit everything else.
 */
export const TaskRow = observer(function TaskRow({
  task,
  date,
  planButton = false,
}: {
  task: Task;
  /** Day the row is shown for (Plan). Without it the row shows its own date. */
  date?: string;
  /** Show the "plan for today" shortcut (task lists, not the Plan itself). */
  planButton?: boolean;
}) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const on = date ?? task.plannedDate ?? store.today;
  const done = store.isDone(task, on);
  const list = task.listId ? store.lists.get(task.listId) : undefined;
  const target = num(task.metricTarget);
  const hint = [
    !date && task.plannedDate && !task.rrule && format(parseISO(task.plannedDate), "d MMM", { locale: uk }),
    target !== null && `${num(task.metricActual) ?? 0} із ${target} ${task.metricUnit ?? ""}`.trim(),
    list?.name,
  ].filter(Boolean);
  const hasMeta = Boolean(task.deadlineAt) || hint.length > 0;

  return (
    <div className="relative border-b">
      {task.importance === 3 && <span className="absolute inset-y-0 left-0 border-l-[5px] border-foreground" />}
      {task.importance === 2 && <span className="absolute inset-y-0 left-0 border-l-2 border-dashed border-foreground" />}
      <div className="flex items-center pl-1.5 hover:bg-card">
        <span className="flex h-12 w-9 shrink-0 items-center justify-center">
          <Checkbox
            className="size-[18px]"
            checked={done}
            onCheckedChange={() => store.toggleDone(task, on)}
            aria-label={done ? `Зняти позначку: ${task.title}` : `Позначити виконаною: ${task.title}`}
          />
        </span>
        <button
          className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 text-left"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
        >
          {date && task.plannedTime && (
            <time className="min-w-10 text-sm text-muted-foreground tabular-nums">{task.plannedTime.slice(0, 5)}</time>
          )}
          <span className="min-w-0 flex-1">
            <strong className={cn("flex items-center gap-1.5 text-[15px] leading-snug font-semibold", done && "font-normal text-muted-foreground line-through")}>
              <span className="min-w-0">{task.title}</span>
              {task.rrule && <RepeatIcon className="size-3.5 shrink-0 text-muted-foreground" aria-label="Повторюється" />}
            </strong>
            {hasMeta && (
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {task.deadlineAt && (
                  <span className="inline-flex items-center gap-1 font-medium text-zone-due-ink">
                    <FlagIcon className="size-3.5" aria-hidden /> до {format(parseISO(task.deadlineAt), "d MMMM", { locale: uk })}
                  </span>
                )}
                {hint.map((m, i) => (
                  <span key={String(m)}>
                    {(i > 0 || task.deadlineAt) && "· "}
                    {m}
                  </span>
                ))}
              </span>
            )}
          </span>
        </button>
        {planButton && !task.plannedDate && (
          <Button variant="ghost" size="icon" aria-label={`На сьогодні: ${task.title}`} onClick={() => store.planForToday(task)}>
            <CalendarPlusIcon className="size-5" />
          </Button>
        )}
        <button
          className="flex h-12 w-9 shrink-0 items-center justify-center text-muted-foreground"
          aria-pressed={task.starred}
          aria-label={`Зірочка: ${task.title}`}
          onClick={() => store.updateTask(task, { starred: !task.starred })}
        >
          <StarIcon className={cn("size-5", task.starred ? "fill-primary text-primary" : "opacity-40")} />
        </button>
      </div>
      {open && <TaskEditor task={task} />}
    </div>
  );
});

const TaskEditor = observer(function TaskEditor({ task }: { task: Task }) {
  const store = useStore();
  const update = store.updateTask.bind(store, task);

  return (
    <div className="grid grid-cols-2 gap-2 bg-card px-4 pt-1 pb-3 pl-11 text-sm">
      <label className="col-span-2 grid gap-1">
        <span className="text-xs text-muted-foreground">Список</span>
        <select
          className={selectClass}
          value={task.listId ?? ""}
          onChange={(e) => update({ listId: e.target.value || null })}
        >
          <option value="">Без списку</option>
          {[...store.lists.values()].map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
              {l.areaId ? ` · ${store.areas.get(l.areaId)?.name ?? ""}` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span className="text-xs text-muted-foreground">День</span>
        <input
          type="date"
          className={selectClass}
          value={task.plannedDate ?? ""}
          onChange={(e) => update({ plannedDate: e.target.value || null })}
        />
      </label>
      <label className="grid gap-1">
        <span className="text-xs text-muted-foreground">Час</span>
        <input
          type="time"
          className={selectClass}
          value={task.plannedTime?.slice(0, 5) ?? ""}
          onChange={(e) => update({ plannedTime: e.target.value || null })}
        />
      </label>
      <label className="grid gap-1">
        <span className="text-xs text-muted-foreground">Важливість</span>
        <select
          className={selectClass}
          value={task.importance ?? ""}
          onChange={(e) => update({ importance: e.target.value ? (Number(e.target.value) as Importance) : null })}
        >
          <option value="">Не вказано</option>
          {([3, 2, 1] as const).map((v) => (
            <option key={v} value={v}>
              {importanceLabel[v]}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1">
        <span className="text-xs text-muted-foreground">Тип</span>
        <select
          className={selectClass}
          value={task.kind}
          onChange={(e) => update({ kind: e.target.value as TaskKind })}
        >
          {Object.entries(taskKindLabel).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="col-span-2 grid gap-1">
        <span className="text-xs text-muted-foreground">Цілі</span>
        <select
          multiple
          className={`${selectClass} h-20`}
          value={task.goalIds}
          onChange={(e) => update({ goalIds: [...e.target.selectedOptions].map((o) => o.value) })}
        >
          {[...store.goals.values()].map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </select>
      </label>
      <div className="col-span-2 flex items-center justify-between gap-3">
        <span className="text-xs text-muted-foreground">{task.description}</span>
        <Button variant="ghost" size="sm" onClick={() => store.deleteTask(task)}>
          <Trash2Icon /> Видалити
        </Button>
      </div>
    </div>
  );
});
