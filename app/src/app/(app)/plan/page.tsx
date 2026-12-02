"use client";

import { observer } from "mobx-react-lite";
import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { uk } from "date-fns/locale";
import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon, TargetIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Composer } from "@/components/app/Composer";
import { Empty, Group, PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { TaskRow } from "@/components/app/TaskRow";
import { shiftISODate, toISODate } from "@/domain/dates";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";

export default function PlanPage() {
  return (
    <Ready>
      <PlanView />
    </Ready>
  );
}

function NowLine({ clock }: { clock: string }) {
  return (
    <div className="flex items-center px-2 py-1">
      <span className="rounded bg-signal px-2 py-0.5 text-[13px] font-bold text-primary-foreground tabular-nums">
        Зараз {clock}
      </span>
      <i className="h-[3px] flex-1 bg-signal" />
    </div>
  );
}

const PlanView = observer(function PlanView() {
  const store = useStore();
  const plan = store.plan;
  const isToday = plan.date === store.today;
  const weekStart = startOfWeek(parseISO(plan.date), { weekStartsOn: 1 });
  const week = Array.from({ length: 7 }, (_, i) => toISODate(addDays(weekStart, i)));
  // The "now" line sits before the first task that starts later than the current time.
  const nowIndex = plan.timed.findIndex((t) => (t.plannedTime ?? "") > store.clock);

  return (
    <>
      <PageHeader
        title="План"
        subtitle={format(parseISO(plan.date), "EEEE, d MMMM", { locale: uk })}
        action={
          !isToday && (
            <Button variant="outline" onClick={() => store.setPlanDay(store.today)}>
              Сьогодні
            </Button>
          )
        }
      />
      <PageBody>
        {store.settings?.focus && (
          <Link href="/companion" className="mb-3 flex items-start gap-2 rounded-md border bg-card px-3 py-2 text-sm hover:bg-secondary">
            <TargetIcon className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={1.8} aria-hidden />
            <span>
              <span className="text-muted-foreground">Фокус: </span>
              {store.settings.focus}
            </span>
          </Link>
        )}
        {plan.timed.length > 0 && (
          <Group title="За часом" count={plan.timed.length}>
            {plan.timed.map((t, i) => (
              <div key={t.id}>
                {isToday && i === nowIndex && <NowLine clock={store.clock} />}
                <TaskRow task={t} date={plan.date} />
              </div>
            ))}
            {isToday && nowIndex === -1 && <NowLine clock={store.clock} />}
          </Group>
        )}
        <Group title="На цей день — без часу" zone="day" count={plan.untimed.length}>
          {plan.untimed.length === 0 && <Empty>Справ без часу немає.</Empty>}
          {plan.untimed.map((t) => (
            <TaskRow key={t.id} task={t} date={plan.date} />
          ))}
          <div className="p-2">
            <Composer
              label="Нова справа на цей день"
              placeholder="Додати справу на цей день"
              onSubmit={(title) => store.createTask({ title, plannedDate: plan.date })}
            />
          </div>
        </Group>
        {plan.deadlines.length > 0 && (
          <Group title="До визначеної дати" zone="due" count={plan.deadlines.length}>
            {plan.deadlines.map((t) => (
              <TaskRow key={t.id} task={t} />
            ))}
          </Group>
        )}
      </PageBody>
      <div className="flex flex-none items-center gap-1 border-t px-2 py-1.5 lg:px-10">
        <Button variant="ghost" size="icon" aria-label="Попередній тиждень" onClick={() => store.setPlanDay(shiftISODate(plan.date, -7))}>
          <ChevronLeftIcon className="size-5" />
        </Button>
        {week.map((d) => {
          const count = store.tasksOn(d).length;
          return (
            <button
              key={d}
              onClick={() => store.setPlanDay(d)}
              aria-pressed={d === plan.date}
              className={cn(
                "flex flex-1 flex-col items-center rounded-md py-1 text-xs text-muted-foreground",
                d === plan.date && "bg-secondary text-primary",
                d === store.today && "font-bold",
              )}
            >
              <span className="capitalize">{format(parseISO(d), "EEEEEE", { locale: uk })}</span>
              <span className="text-base text-foreground tabular-nums">{format(parseISO(d), "d")}</span>
              <span className="h-3 text-[10px] tabular-nums">{count || ""}</span>
            </button>
          );
        })}
        <Button variant="ghost" size="icon" aria-label="Наступний тиждень" onClick={() => store.setPlanDay(shiftISODate(plan.date, 7))}>
          <ChevronRightIcon className="size-5" />
        </Button>
      </div>
    </>
  );
});
