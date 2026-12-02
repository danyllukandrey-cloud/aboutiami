"use client";

import { observer } from "mobx-react-lite";
import { Composer } from "@/components/app/Composer";
import { GoogleTasksImport } from "@/components/app/GoogleTasksImport";
import { Group, PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { TaskRow } from "@/components/app/TaskRow";
import { useStore } from "@/stores/StoreProvider";

export default function TasksPage() {
  return (
    <Ready>
      <TasksView />
    </Ready>
  );
}

const groups = [
  { title: "Дуже важливі", match: (i: number | null) => i === 3 },
  { title: "Важливі", match: (i: number | null) => i === 2 },
  { title: "Звичайні", match: (i: number | null) => i === 1 },
  { title: "Важливість не вказано", match: (i: number | null) => i === null },
];

const TasksView = observer(function TasksView() {
  const store = useStore();
  const all = [...store.tasks.values()];
  const open = all.filter((t) => !store.isDone(t));
  const done = all.filter((t) => store.isDone(t));

  return (
    <>
      <PageHeader title="Завдання" subtitle={`Усі твої завдання · ${open.length}`} />
      <PageBody>
        <div className="mb-4">
          <Composer label="Нове завдання" placeholder="Що потрібно зробити?" onSubmit={(title) => store.createTask({ title })} />
        </div>
        <GoogleTasksImport backTo="/tasks" invite />
        {groups.map((g) => {
          const rows = open.filter((t) => g.match(t.importance));
          if (rows.length === 0) return null;
          return (
            <Group key={g.title} title={g.title} count={rows.length}>
              {rows.map((t) => (
                <TaskRow key={t.id} task={t} planButton />
              ))}
            </Group>
          );
        })}
        {done.length > 0 && (
          <details>
            <summary className="cursor-pointer px-3 py-2 text-sm text-muted-foreground">Виконані · {done.length}</summary>
            {done.map((t) => (
              <TaskRow key={t.id} task={t} planButton />
            ))}
          </details>
        )}
      </PageBody>
    </>
  );
});
