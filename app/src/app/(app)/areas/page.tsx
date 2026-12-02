"use client";

import { observer } from "mobx-react-lite";
import { Composer } from "@/components/app/Composer";
import { PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { importanceLabel } from "@/domain/labels";
import type { Area, Importance } from "@/domain/types";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";

export default function AreasPage() {
  return (
    <Ready>
      <AreasView />
    </Ready>
  );
}

const AreasView = observer(function AreasView() {
  const store = useStore();
  const loose = store.listsOf(null);
  return (
    <>
      <PageHeader title="Сфери життя" subtitle="Списки й завдання за сферами життя" />
      <PageBody className="max-w-5xl">
        <div className="grid gap-4 sm:grid-cols-2">
          {store.activeAreas.map((a) => (
            <AreaCard key={a.id} area={a} />
          ))}
        </div>
        <div className="mt-5 max-w-md">
          <Composer label="Нова сфера" placeholder="Нова сфера, наприклад «Здоров'я»" onSubmit={store.createArea} />
        </div>
        {loose.length > 0 && (
          <p className="mt-6 text-sm text-muted-foreground">
            <b className="font-semibold text-foreground">Списки поза сферою життя:</b> {loose.map((l) => l.name).join(" · ")}
          </p>
        )}
      </PageBody>
    </>
  );
});

const AreaCard = observer(function AreaCard({ area }: { area: Area }) {
  const store = useStore();
  const lists = store.listsOf(area.id);
  return (
    <article className="overflow-hidden rounded-md border">
      <div className="bg-zone-timed px-3 py-1.5 text-[13px] font-semibold">Мотив — {area.motive || "ще не вказано"}</div>
      <div
        className={cn(
          "p-3",
          area.importance === 3 && "border-l-[5px] border-foreground",
          area.importance === 2 && "border-l-2 border-dashed border-foreground",
        )}
      >
        <div className="flex items-start justify-between gap-2 border-b pb-2">
          <h2 className="text-[22px] leading-tight font-normal">{area.name}</h2>
          <select
            aria-label={`Важливість сфери ${area.name}`}
            className="h-8 rounded-md border bg-transparent px-1.5 text-xs"
            value={area.importance ?? ""}
            onChange={(e) => store.setAreaImportance(area, e.target.value ? (Number(e.target.value) as Importance) : null)}
          >
            <option value="">Важливість</option>
            {([3, 2, 1] as const).map((v) => (
              <option key={v} value={v}>
                {importanceLabel[v]}
              </option>
            ))}
          </select>
        </div>
        {area.description && <p className="mt-2 text-sm">{area.description}</p>}
        {area.why && <p className="mt-1 text-sm text-muted-foreground">{area.why}</p>}
        <h3 className="mt-3 text-sm font-semibold">Списки</h3>
        <ul className="mt-1 text-sm">
          {lists.length === 0 && <li className="text-muted-foreground">Списків поки немає</li>}
          {lists.map((l) => (
            <li key={l.id} className="flex justify-between py-0.5 pl-3">
              {l.name}
              <span className="text-xs text-muted-foreground tabular-nums">{store.tasksOfList(l.id).length}</span>
            </li>
          ))}
        </ul>
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-muted-foreground">Додати список</summary>
          <div className="mt-2">
            <Composer label={`Новий список у сфері ${area.name}`} placeholder="Назва списку" onSubmit={(name) => store.createList(name, area.id)} />
          </div>
        </details>
      </div>
    </article>
  );
});
