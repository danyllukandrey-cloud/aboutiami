"use client";

import { observer } from "mobx-react-lite";
import { useEffect, useRef } from "react";
import { CheckCircle2Icon, SparklesIcon } from "lucide-react";
import { Composer } from "@/components/app/Composer";
import { GoogleTasksLink } from "@/components/app/GoogleTasksImport";
import { NextSteps } from "@/components/app/NextSteps";
import { VoiceButton } from "@/components/app/VoiceButton";
import { PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";

export default function CompanionPage() {
  return (
    <Ready>
      <CompanionView />
    </Ready>
  );
}

const starters = ["Підсумуй мій день", "Розбери мої нотатки", "Склади план на завтра", "Чи збігаються мої справи з важливим?"];

const CompanionView = observer(function CompanionView() {
  const store = useStore();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void store.loadProviders();
    store.beginOnboarding();
  }, [store]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [store.chat.length, store.chatBusy, store.chatHearing]);

  return (
    <>
      <PageHeader
        title="Компаньйон"
        subtitle={
          store.onboarding
            ? "Кілька запитань — і в тебе є фокус та перший крок"
            : store.settings?.focus
              ? `Фокус: ${store.settings.focus}`
              : "Допомагає оформити цілі, розкласти їх на кроки й дійти до кінця"
        }
        action={
          store.providers.length > 1 && (
            <div className="inline-flex overflow-hidden rounded-md border text-sm" role="group" aria-label="Модель">
              {store.providers.map((p) => (
                <button
                  key={p.id}
                  aria-pressed={store.provider === p.id}
                  onClick={() => store.setProvider(p.id)}
                  className={cn("px-3 py-1.5", store.provider === p.id ? "bg-primary font-semibold text-primary-foreground" : "text-muted-foreground")}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )
        }
      />
      <PageBody className="flex flex-col gap-2">
        {store.chat.length === 0 && (
          <div className="flex items-start gap-3 rounded-md border bg-card p-4">
            <SparklesIcon className="size-7 shrink-0 text-primary" strokeWidth={1.7} aria-hidden />
            <div>
              <p className="font-semibold">Напиши, що тобі потрібно — звичайними словами.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Текстом або голосом. Я бачу твої цілі, завдання, нотатки та сфери: допоможу сформулювати ціль, розкласти її на кроки, спланувати день.
              </p>
            </div>
          </div>
        )}
        {store.chat.map((m) => (
          <article
            key={m.id}
            className={cn(
              "max-w-[min(86%,620px)] px-3.5 py-2 whitespace-pre-wrap",
              m.role === "me" ? "ml-auto rounded-[13px_13px_3px_13px] bg-signal-soft" : "mr-auto rounded-[13px_13px_13px_3px] bg-card",
              m.error && "border border-destructive/50 text-destructive",
            )}
          >
            {m.text}
            {m.actions ? (
              <p className="mt-1.5 flex items-center gap-1 text-xs text-primary">
                <CheckCircle2Icon className="size-3.5" aria-hidden /> Виконано дій у застосунку: {m.actions}
              </p>
            ) : null}
          </article>
        ))}
        {!store.demo && !store.onboarding && !store.chatBusy && <NextSteps />}
        {store.chatHearing && <p className="ml-auto rounded-[13px] bg-signal-soft px-3.5 py-2 text-sm text-muted-foreground">Слухаю запис…</p>}
        {store.chatBusy && <p className="mr-auto rounded-[13px] bg-card px-3.5 py-2 text-sm text-muted-foreground">Думаю…</p>}
        <div ref={end} />
      </PageBody>
      <div className="flex-none border-t px-5 py-2.5 lg:px-12">
        {store.chat.length === 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {starters.map((s) => (
              <button key={s} onClick={() => store.ask(s)} className="rounded-full border px-3 py-1 text-sm text-muted-foreground hover:bg-secondary">
                {s}
              </button>
            ))}
          </div>
        )}
        <Composer
          label="Повідомлення компаньйону"
          placeholder="Напиши або надиктуй…"
          onSubmit={store.ask}
          leading={<VoiceButton onRecorded={store.sayByVoice} onProblem={store.chatProblem} disabled={store.chatBusy || store.chatHearing} />}
        />
        {store.onboarding && (
          <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1">
            <button onClick={store.skipOnboarding} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
              Пропустити знайомство
            </button>
            <GoogleTasksLink />
          </div>
        )}
      </div>
    </>
  );
});
