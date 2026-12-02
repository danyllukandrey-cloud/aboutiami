"use client";

import { observer } from "mobx-react-lite";
import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { uk } from "date-fns/locale";
import { TargetIcon } from "lucide-react";
import { Composer } from "@/components/app/Composer";
import { PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { importanceLabel } from "@/domain/labels";
import type { Goal, Importance } from "@/domain/types";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";

export default function GoalsPage() {
  return (
    <Ready>
      <GoalsView />
    </Ready>
  );
}

function when(goal: Goal): string {
  if (!goal.targetDate) return "Без дати";
  const d = parseISO(goal.targetDate);
  if (goal.targetPrecision === "year") return format(d, "yyyy");
  if (goal.targetPrecision === "month") return format(d, "LLLL yyyy", { locale: uk });
  return format(d, "d MMM yyyy", { locale: uk });
}

const GoalsView = observer(function GoalsView() {
  const store = useStore();
  const goals = [...store.goals.values()].sort(
    (a, b) => (b.importance ?? 0) - (a.importance ?? 0) || (a.targetDate ?? "9").localeCompare(b.targetDate ?? "9"),
  );
  const dated = goals.filter((g) => g.targetDate);
  const start = parseISO(store.today);
  const span = Math.max(365, ...dated.map((g) => differenceInCalendarDays(parseISO(g.targetDate!), start))) + 30;
  const pos = (iso: string) => Math.min(100, Math.max(0, (differenceInCalendarDays(parseISO(iso), start) / span) * 100));
  const years = Array.from({ length: Math.ceil(span / 365) }, (_, i) => start.getFullYear() + 1 + i);

  return (
    <>
      <PageHeader title="Цілі" subtitle="Мої цілі за пріоритетом" />
      <PageBody>
        <div className="border-t">
          {goals.map((g) => {
            const linked = [...store.tasks.values()].filter((t) => t.goalIds.includes(g.id));
            return (
              <div key={g.id} className="relative flex items-center gap-3 border-b px-3 py-2.5">
                {g.importance === 3 && <span className="absolute inset-y-0 left-0 border-l-[5px] border-foreground" />}
                {g.importance === 2 && <span className="absolute inset-y-0 left-0 border-l-2 border-dashed border-foreground" />}
                <TargetIcon className="size-6 shrink-0 text-muted-foreground" strokeWidth={1.7} aria-hidden />
                <span className="flex-1">
                  <strong className="block text-[15px] font-semibold">{g.title}</strong>
                  <span className="text-xs text-muted-foreground first-letter:uppercase">
                    {[g.importance && importanceLabel[g.importance as Importance], when(g), g.successCriteria].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {linked.filter((t) => store.isDone(t)).length} / {linked.length} справ
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-4">
          <Composer label="Нова ціль" placeholder="Бажаний результат" onSubmit={store.createGoal} />
        </div>
      </PageBody>
      {dated.length > 0 && (
        <div className="flex-none border-t px-5 pt-2 pb-3 lg:px-12">
          <h2 className="text-sm font-semibold">Цілі на шкалі часу</h2>
          <div className="relative mt-7 mb-5 h-px bg-edge" role="img" aria-label="Шкала часу з цілями">
            <span className="absolute -top-6 left-0 rounded bg-signal px-1.5 text-[11px] font-bold text-primary-foreground">Сьогодні</span>
            {years.map((y) => (
              <span
                key={y}
                className="absolute top-2 -translate-x-1/2 text-[11px] text-muted-foreground tabular-nums"
                style={{ left: `${pos(`${y}-01-01`)}%` }}
              >
                {y}
              </span>
            ))}
            {dated.map((g) => (
              <span
                key={g.id}
                title={`${g.title} · ${when(g)}`}
                className={cn(
                  "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-background",
                  g.importance === 3 && "size-4 bg-primary",
                )}
                style={{ left: `${pos(g.targetDate!)}%` }}
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
});
