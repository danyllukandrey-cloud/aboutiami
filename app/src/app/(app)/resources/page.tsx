"use client";

import { observer } from "mobx-react-lite";
import { useState, type FormEvent } from "react";
import { BookmarkIcon, ExternalLinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { useStore } from "@/stores/StoreProvider";

export default function ResourcesPage() {
  return (
    <Ready>
      <ResourcesView />
    </Ready>
  );
}

const ResourcesView = observer(function ResourcesView() {
  const store = useStore();
  const [error, setError] = useState<string | null>(null);
  const topics = new Map<string, typeof store.resources>();
  for (const r of store.resources) {
    const key = r.topic || "Без теми";
    topics.set(key, [...(topics.get(key) ?? []), r]);
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const url = String(data.get("url")).trim();
    if (!/^https?:\/\//i.test(url)) return setError("Посилання має починатися з http:// або https://");
    setError(null);
    const saved = await store.createResource({
      name: String(data.get("name")).trim(),
      url,
      topic: String(data.get("topic")).trim() || null,
    });
    if (saved) form.reset();
  }

  return (
    <>
      <PageHeader title="Ресурси" subtitle="Збережені посилання" />
      <PageBody>
        {store.resources.length === 0 && <Empty>Збери потрібні сервіси й посилання для кожної сфери життя.</Empty>}
        {[...topics.entries()].map(([topic, rows]) => (
          <section key={topic} className="mb-5">
            <h2 className="mb-1 text-[17px] font-semibold">{topic}</h2>
            <div className="border-t">
              {rows.map((r) => (
                <a
                  key={r.id}
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 border-b px-2 py-2.5 hover:bg-card"
                >
                  <BookmarkIcon className="size-6 shrink-0 text-muted-foreground" strokeWidth={1.7} aria-hidden />
                  <span className="flex-1">
                    <strong className="block text-[15px] font-semibold text-primary">{r.name}</strong>
                    <span className="text-xs text-muted-foreground">{r.about}</span>
                  </span>
                  <ExternalLinkIcon className="size-5 text-muted-foreground" aria-hidden />
                </a>
              ))}
            </div>
          </section>
        ))}
        <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1.4fr_0.8fr_auto]">
          <Input name="name" aria-label="Назва" placeholder="Назва" required className="h-10" />
          <Input name="url" aria-label="Посилання" placeholder="https://…" required className="h-10" />
          <Input name="topic" aria-label="Тема" placeholder="Тема" className="h-10" />
          <Button type="submit" className="h-10">
            Додати
          </Button>
          {error && (
            <p role="alert" className="text-sm text-destructive sm:col-span-4">
              {error}
            </p>
          )}
        </form>
      </PageBody>
    </>
  );
});
