"use client";

import { observer } from "mobx-react-lite";
import { useEffect, useRef } from "react";
import { format, parseISO } from "date-fns";
import { uk } from "date-fns/locale";
import { ArchiveIcon, CheckCircle2Icon, ListPlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Composer } from "@/components/app/Composer";
import { PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import type { Note } from "@/domain/types";
import { useStore } from "@/stores/StoreProvider";

export default function NotesPage() {
  return (
    <Ready>
      <NotesView />
    </Ready>
  );
}

const NotesView = observer(function NotesView() {
  const store = useStore();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [store.notes.length]);

  return (
    <>
      <PageHeader title="Нотатки" subtitle={`Мій особистий чат · ${store.notes.length}`} />
      <PageBody className="flex flex-col gap-2">
        {store.notes.length === 0 && <p className="text-sm text-muted-foreground">Запиши першу думку внизу.</p>}
        {store.notes.map((note) => (
          <NoteBubble key={note.id} note={note} />
        ))}
        <div ref={end} />
      </PageBody>
      <div className="flex-none border-t px-5 py-2.5 lg:px-12">
        <Composer label="Нова нотатка" placeholder="Запиши думку або справу" onSubmit={store.addNote} />
      </div>
    </>
  );
});

const NoteBubble = observer(function NoteBubble({ note }: { note: Note }) {
  const store = useStore();
  const task = note.taskId ? store.tasks.get(note.taskId) : undefined;
  const pending = note.id.startsWith("temp-");

  return (
    <article className="ml-auto max-w-[min(82%,540px)] rounded-[13px_13px_3px_13px] bg-signal-soft px-3.5 py-2">
      <p className="whitespace-pre-wrap">{note.text}</p>
      <div className="mt-1 flex items-center justify-end gap-1 text-xs text-muted-foreground">
        {task && (
          <span className="mr-auto flex items-center gap-1">
            <CheckCircle2Icon className="size-3" /> У завданнях
          </span>
        )}
        {!pending && !task && (
          <Button variant="ghost" size="xs" onClick={() => store.noteToTask(note)}>
            <ListPlusIcon className="size-4" /> У завдання
          </Button>
        )}
        {!pending && (
          <Button variant="ghost" size="xs" aria-label="В архів" onClick={() => store.archiveNote(note)}>
            <ArchiveIcon />
          </Button>
        )}
        <time dateTime={note.createdAt}>{format(parseISO(note.createdAt), "d MMM, HH:mm", { locale: uk })}</time>
      </div>
    </article>
  );
});
