"use client";

import { observer } from "mobx-react-lite";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { uk } from "date-fns/locale";
import { CalendarDaysIcon, FlagIcon, StarIcon } from "lucide-react";
import { useStore } from "@/stores/StoreProvider";

/** Right column on wide screens: today's progress, starred tasks, nearest deadlines. */
export const ContextPanel = observer(function ContextPanel() {
  const store = useStore();
  if (store.status !== "ready") return <aside className="hidden border-l bg-card xl:block" />;
  const o = store.overview;
  const today = parseISO(store.today);
  const pct = o.total ? Math.round((o.done / o.total) * 100) : 0;

  return (
    <aside aria-label="Огляд" data-tour="overview" className="hidden overflow-auto border-l bg-card px-6 pt-9 pb-6 xl:block">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <CalendarDaysIcon className="size-5" aria-hidden /> Огляд дня
      </h2>
      <div className="mt-3 flex items-end gap-3">
        <span className="text-5xl leading-none font-light tabular-nums">{format(today, "d")}</span>
        <span className="pb-0.5 text-sm text-muted-foreground">
          {format(today, "LLLL", { locale: uk })}
          <br />
          <span className="capitalize">{format(today, "EEEE", { locale: uk })}</span>
        </span>
      </div>
      <div className="mt-5 flex justify-between text-sm">
        <span className="text-muted-foreground">Виконано</span>
        <b className="font-semibold tabular-nums">
          {o.done} із {o.total}
        </b>
      </div>
      <div className="mt-1.5 h-1 rounded-full bg-border">
        <div className="h-1 rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>

      <h2 className="mt-8 mb-2 text-sm font-semibold">Зі зірочкою</h2>
      {o.starred.length === 0 && <p className="text-sm text-muted-foreground">Познач важливе зірочкою.</p>}
      {o.starred.map((t) => (
        <Link key={t.id} href="/tasks" className="flex gap-2 rounded-md py-1.5 text-sm hover:bg-secondary">
          <StarIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="font-medium">{t.title}</span>
        </Link>
      ))}

      <h2 className="mt-8 mb-2 text-sm font-semibold">Найближчі терміни</h2>
      {o.soon.length === 0 && <p className="text-sm text-muted-foreground">Дедлайнів немає.</p>}
      {o.soon.map((t) => (
        <Link key={t.id} href="/plan" className="flex gap-2 rounded-md py-1.5 text-sm hover:bg-secondary">
          <FlagIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>
            <span className="block font-medium">{t.title}</span>
            <span className="text-xs text-muted-foreground">
              {format(parseISO(t.deadlineAt!), "d MMMM", { locale: uk })}
            </span>
          </span>
        </Link>
      ))}
    </aside>
  );
});
