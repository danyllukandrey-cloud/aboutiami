"use client";

import { observer } from "mobx-react-lite";
import { useState } from "react";
import { ChevronRightIcon, ListTodoIcon } from "lucide-react";
import { Composer } from "@/components/app/Composer";
import { GoogleTasksImport } from "@/components/app/GoogleTasksImport";
import { Empty, PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { TaskRow } from "@/components/app/TaskRow";
import type { List } from "@/domain/types";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";

export default function ListsPage() {
  return (
    <Ready>
      <ListsView />
    </Ready>
  );
}

const plural = (n: number) => (n === 1 ? "завдання" : "завдань");

const ListsView = observer(function ListsView() {
  const store = useStore();
  const [loose, setLoose] = useState(false);
  const lists = [...store.lists.values()].filter((l) => !l.archivedAt && (!loose || !l.areaId));

  return (
    <>
      <PageHeader title="Списки" subtitle="Твої тематичні списки" />
      <PageBody>
        <GoogleTasksImport backTo="/lists" invite />
        <div className="mb-3 inline-flex overflow-hidden rounded-md border text-sm" role="group" aria-label="Фільтр">
          {[
            ["Усі", false],
            ["Поза сферою життя", true],
          ].map(([label, value]) => (
            <button
              key={String(label)}
              aria-pressed={loose === value}
              onClick={() => setLoose(value as boolean)}
              className={cn("px-3 py-1.5", loose === value ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground")}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="border-t">
          {lists.length === 0 && <Empty>Списків поки немає.</Empty>}
          {lists.map((l) => (
            <ListRow key={l.id} list={l} />
          ))}
        </div>
        <div className="mt-4">
          <Composer label="Новий список" placeholder="Новий список, наприклад «Читання»" onSubmit={(name) => store.createList(name, null)} />
        </div>
      </PageBody>
    </>
  );
});

const ListRow = observer(function ListRow({ list }: { list: List }) {
  const store = useStore();
  const [open, setOpen] = useState(false);
  const tasks = store.tasksOfList(list.id);
  const area = list.areaId ? store.areas.get(list.areaId) : undefined;

  return (
    <div className="border-b">
      <button className="flex w-full items-center gap-3 px-2 py-2.5 text-left hover:bg-card" onClick={() => setOpen(!open)} aria-expanded={open}>
        <ListTodoIcon className="size-6 shrink-0 text-muted-foreground" strokeWidth={1.7} aria-hidden />
        <span className="flex-1">
          <strong className="block text-[15px] font-semibold">{list.name}</strong>
          <span className="text-xs text-muted-foreground">
            {area?.name ?? "Поза сферою життя"} · {tasks.length} {plural(tasks.length)}
          </span>
        </span>
        <ChevronRightIcon className={cn("size-5 text-muted-foreground transition-transform", open && "rotate-90")} aria-hidden />
      </button>
      {open && (
        <div className="pb-2 pl-4">
          {tasks.map((t) => (
            <TaskRow key={t.id} task={t} planButton />
          ))}
          <div className="pt-2 pr-2">
            <Composer
              label={`Нове завдання у списку ${list.name}`}
              placeholder="Додати завдання у список"
              onSubmit={(title) => store.createTask({ title, listId: list.id })}
            />
          </div>
        </div>
      )}
    </div>
  );
});
