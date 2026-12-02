"use client";

import { observer } from "mobx-react-lite";
import Link from "next/link";
import { useState } from "react";
import { Empty, Group, PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { shiftISODate } from "@/domain/dates";
import { importanceLabel } from "@/domain/labels";
import type { Importance } from "@/domain/types";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";

export default function TrackerPage() {
  return (
    <Ready>
      <TrackerView />
    </Ready>
  );
}

const periods = [
  { days: 7, label: "7 днів" },
  { days: 30, label: "30 днів" },
  { days: 90, label: "Квартал" },
] as const;

function Bar({ value, className }: { value: number; className: string }) {
  return (
    <div className="h-2 rounded-full bg-border" role="presentation">
      <div className={cn("h-2 rounded-full", className)} style={{ width: `${Math.max(value, 0.5)}%` }} />
    </div>
  );
}

const TrackerView = observer(function TrackerView() {
  const store = useStore();
  const [days, setDays] = useState<number>(7);
  const from = shiftISODate(store.today, -(days - 1));
  const rows = store.declarationFact(days);
  const inPeriod = store.completions.filter((c) => c.occurrenceDate >= from && c.occurrenceDate <= store.today);
  const total = inPeriod.length;
  const doneTaskIds = new Set(inPeriod.map((c) => c.taskId));
  const topGoals = [...store.goals.values()].filter((g) => g.importance === 3);
  const goalActions = (goalId: string) =>
    [...store.tasks.values()].filter((t) => t.goalIds.includes(goalId) && doneTaskIds.has(t.id)).length;
  const worst = rows.filter((r) => r.areaId && r.importance).sort((a, b) => a.gap - b.gap)[0];

  return (
    <>
      <PageHeader title="Трекер" subtitle="Декларація — що ти вважаєш важливим. Факт — куди пішли справи." />
      <PageBody>
        <div className="mb-4 inline-flex overflow-hidden rounded-md border text-sm" role="group" aria-label="Період">
          {periods.map((p) => (
            <button
              key={p.days}
              onClick={() => setDays(p.days)}
              aria-pressed={days === p.days}
              className={cn("px-3 py-1.5", days === p.days ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground")}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mb-5 grid grid-cols-3 gap-3">
          {[
            [total, "Виконань"],
            [rows.filter((r) => r.areaId && r.completions > 0).length, "Сфер із діями"],
            [topGoals.filter((g) => goalActions(g.id) > 0).length + " / " + topGoals.length, "Дуже важливих цілей із діями"],
          ].map(([value, label]) => (
            <div key={String(label)} className="rounded-md bg-card p-3">
              <div className="text-3xl font-light text-primary tabular-nums">{value}</div>
              <div className="text-xs text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>

        <Group title="Декларація і факт за сферами">
          {store.activeAreas.length === 0 ? (
            <Empty>
              Спершу <Link href="/areas" className="underline">додай сфери життя</Link> і вкажи їхню важливість.
            </Empty>
          ) : (
            <>
              <div className="flex gap-4 px-3 pt-3 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm bg-violet-400" /> Декларація
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm bg-primary" /> Факт
                </span>
              </div>
              <ul className="divide-y px-3">
                {rows.map((r) => (
                  <li key={r.areaId ?? "none"} className="py-3">
                    <div className="mb-1 flex items-baseline justify-between text-sm">
                      <span className="font-medium">
                        {r.name}
                        {r.importance && (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            {importanceLabel[r.importance as Importance]}
                          </span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "text-xs tabular-nums",
                          r.gap <= -10 ? "text-destructive" : r.gap >= 10 ? "text-zone-due-ink" : "text-muted-foreground",
                        )}
                      >
                        {r.gap > 0 ? "+" : ""}
                        {Math.round(r.gap)} п.п.
                      </span>
                    </div>
                    <Bar value={r.declared} className="bg-violet-400" />
                    <Bar value={r.fact} className="mt-1 bg-primary" />
                  </li>
                ))}
              </ul>
              <p className="px-3 pb-3 text-sm">
                {total === 0
                  ? "За цей період ще немає виконаних справ."
                  : worst && worst.gap <= -10
                    ? `Найбільший розрив: «${worst.name}» отримує на ${Math.abs(Math.round(worst.gap))} п.п. менше уваги, ніж заявлено.`
                    : "Справи загалом відповідають заявленим пріоритетам."}
              </p>
            </>
          )}
        </Group>

        <Group title="Фокус на цілях" zone="day">
          {topGoals.length === 0 && <Empty>Познач цілі як «Дуже важливі», щоб бачити, чи є до них кроки.</Empty>}
          {topGoals.map((g) => (
            <div key={g.id} className="flex justify-between border-b px-3 py-2 text-sm">
              <span className="font-medium">{g.title}</span>
              <span className="text-muted-foreground tabular-nums">дій: {goalActions(g.id)}</span>
            </div>
          ))}
        </Group>
      </PageBody>
    </>
  );
});
