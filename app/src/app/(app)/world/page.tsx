"use client";

import { observer } from "mobx-react-lite";
import Link from "next/link";
import { GlobeIcon } from "lucide-react";
import { Composer } from "@/components/app/Composer";
import { PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { Textarea } from "@/components/ui/textarea";
import { useStore } from "@/stores/StoreProvider";

export default function WorldPage() {
  return (
    <Ready>
      <WorldView />
    </Ready>
  );
}

const WorldView = observer(function WorldView() {
  const store = useStore();
  const filled = store.worldEntries.filter((e) => e.body?.trim()).length;
  return (
    <>
      <PageHeader title="Картина світу" subtitle="Мої записи про важливе" />
      <PageBody>
        <h2 className="mb-2 text-sm font-semibold">
          Мої описи <span className="font-normal text-muted-foreground">· {filled} заповнено</span>
        </h2>
        <div className="border-t">
          {store.worldEntries.map((e) => (
            <details key={e.id} className="border-b" open={Boolean(e.body?.trim())}>
              <summary className="flex cursor-pointer items-center gap-3 px-2 py-2.5 hover:bg-card">
                <GlobeIcon className="size-6 shrink-0 text-muted-foreground" strokeWidth={1.7} aria-hidden />
                <span>
                  <strong className="block text-[15px] font-semibold">{e.title}</strong>
                  {!e.body?.trim() && <span className="text-xs text-muted-foreground">Запису поки немає.</span>}
                </span>
              </summary>
              <div className="px-2 pb-3 pl-11">
                <Textarea
                  aria-label={e.title}
                  defaultValue={e.body ?? ""}
                  placeholder="Напиши своїми словами…"
                  rows={3}
                  onBlur={(ev) => {
                    if (ev.target.value !== (e.body ?? "")) void store.saveWorld(e, ev.target.value);
                  }}
                />
              </div>
            </details>
          ))}
        </div>
        <div className="mt-4">
          <Composer label="Нове поле" placeholder="Додати поле, наприклад «Мої цінності»" onSubmit={store.addWorldEntry} />
        </div>
        <p className="mt-6 text-sm text-muted-foreground">
          Те, що ти заявляєш тут і у важливості сфер, порівнюється з виконаними справами у{" "}
          <Link href="/tracker" className="underline">
            Трекері
          </Link>
          .
        </p>
      </PageBody>
    </>
  );
});
