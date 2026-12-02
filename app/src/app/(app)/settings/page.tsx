"use client";

import { observer } from "mobx-react-lite";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2Icon, CompassIcon, FlaskConicalIcon, LogOutIcon, SendIcon, ShieldIcon, UserPlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GoogleSection } from "@/components/app/GoogleSection";
import { GoogleTasksImport } from "@/components/app/GoogleTasksImport";
import { PageBody, PageHeader } from "@/components/app/PageHeader";
import { Ready } from "@/components/app/Ready";
import { startTour } from "@/components/app/Tour";
import { authClient } from "@/lib/auth-client";
import { useStore } from "@/stores/StoreProvider";

export default function SettingsPage() {
  return (
    <Ready>
      <SettingsView />
    </Ready>
  );
}

const SettingsView = observer(function SettingsView() {
  const store = useStore();
  const router = useRouter();

  async function signOut() {
    await authClient.signOut();
    router.replace("/sign-in");
  }

  return (
    <>
      <PageHeader title="Налаштування" subtitle={store.user?.name} />
      <PageBody>
        {store.user?.guest && !store.demo && (
          <section className="border-b py-4">
            <h2 className="text-[15px] font-semibold">Акаунт</h2>
            <p className="mt-1 mb-3 text-sm text-muted-foreground">
              Власного входу в тебе ще немає. Створи акаунт або підключи Google — щоб не втратити цілі й заходити з будь-якого пристрою.
            </p>
            <Button onClick={() => router.push("/sign-in")}>
              <UserPlusIcon /> Створити акаунт або увійти
            </Button>
          </section>
        )}
        <section className="border-b py-4">
          <h2 className="text-[15px] font-semibold">Демо</h2>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">
            Приклад заповненого застосунку: сфери, списки, цілі, завдання й нотатки. Живе окремо від твоїх даних — пробуй сміливо.
          </p>
          <Button variant="outline" onClick={() => store.setDemo(!store.demo)}>
            <FlaskConicalIcon /> {store.demo ? "Вийти з демо" : "Відкрити демо"}
          </Button>
        </section>
        <TelegramSection />
        <GoogleSection />
        <GoogleTasksImport backTo="/settings" />
        {store.settings && (
          <section className="border-b py-4">
            <h2 className="text-[15px] font-semibold">Нагадування в Telegram</h2>
            <p className="mt-1 mb-3 text-sm text-muted-foreground">
              Зранку — план дня, у час справи — нагадування з кнопками, ввечері — підсумок від Компаньйона. Вночі бот мовчить.
            </p>
            <label className="mb-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-[18px] accent-[var(--primary)]"
                checked={store.settings.remindersEnabled}
                onChange={(e) => store.updateSettings({ remindersEnabled: e.target.checked })}
              />
              Надсилати нагадування
            </label>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="grid gap-1">
                <span className="text-xs text-muted-foreground">Ранковий план</span>
                <input
                  type="time"
                  className="h-9 rounded-md border bg-transparent px-2"
                  value={store.settings.morningAt}
                  disabled={!store.settings.remindersEnabled}
                  onChange={(e) => e.target.value && store.updateSettings({ morningAt: e.target.value })}
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs text-muted-foreground">Вечірній підсумок</span>
                <input
                  type="time"
                  className="h-9 rounded-md border bg-transparent px-2"
                  value={store.settings.eveningAt}
                  disabled={!store.settings.remindersEnabled}
                  onChange={(e) => e.target.value && store.updateSettings({ eveningAt: e.target.value })}
                />
              </label>
              <span className="self-end pb-2 text-xs text-muted-foreground">Часовий пояс: {store.settings.timezone}</span>
            </div>
          </section>
        )}
        <section className="border-b py-4">
          <h2 className="text-[15px] font-semibold">Тур застосунком</h2>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">Вісім коротких підказок про те, що де лежить.</p>
          <Button
            variant="outline"
            onClick={() => {
              router.push("/plan");
              setTimeout(startTour, 600);
            }}
          >
            <CompassIcon /> Показати тур
          </Button>
        </section>
        {store.user?.admin && (
          <section className="border-b py-4">
            <h2 className="text-[15px] font-semibold">Адмінка</h2>
            <p className="mt-1 mb-3 text-sm text-muted-foreground">Користувачі застосунку: що підключено, скільки даних, стерти чи видалити.</p>
            <Button variant="outline" onClick={() => router.push("/admin")}>
              <ShieldIcon /> Відкрити адмінку
            </Button>
          </section>
        )}
        {/* A guest has nothing to sign back in to: signing out would throw their work away. */}
        {!store.user?.guest && (
          <section className="py-4">
            <Button variant="outline" onClick={signOut}>
              <LogOutIcon /> Вийти
            </Button>
          </section>
        )}
      </PageBody>
    </>
  );
});

interface TelegramStatus {
  enabled: boolean;
  bot?: string;
  linked?: { username: string | null; firstName: string | null } | null;
  connectUrl?: string | null;
}

/** Connect the Telegram bot in one tap: open the link, press Start, done. */
function TelegramSection() {
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [waiting, setWaiting] = useState(false);

  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    void fetch("/api/telegram/link")
      .then((res) => (res.ok ? (res.json() as Promise<TelegramStatus>) : null))
      .then((next) => {
        if (active && next) setStatus(next);
      });
    return () => {
      active = false;
    };
  }, [version]);

  // After the user opens Telegram, watch for the link to appear.
  useEffect(() => {
    if (!waiting || status?.linked) return;
    const timer = setInterval(async () => {
      const res = await fetch("/api/telegram/link");
      if (!res.ok) return;
      const next = (await res.json()) as TelegramStatus;
      if (next.linked) setStatus(next);
    }, 3000);
    return () => clearInterval(timer);
  }, [waiting, status?.linked]);

  async function disconnect() {
    await fetch("/api/telegram/link", { method: "DELETE", headers: { "content-type": "application/json" } });
    setWaiting(false);
    setVersion((v) => v + 1);
  }

  if (!status?.enabled) return null;
  const who = status.linked?.username ? `@${status.linked.username}` : status.linked?.firstName;

  return (
    <section className="border-b py-4">
      <h2 className="text-[15px] font-semibold">Telegram</h2>
      {status.linked ? (
        <>
          <p className="mt-1 mb-3 flex items-center gap-1.5 text-sm text-primary">
            <CheckCircle2Icon className="size-5" aria-hidden /> Підключено{who ? `: ${who}` : ""}
          </p>
          <p className="mb-3 text-sm text-muted-foreground">
            Пиши або надиктовуй боту, надсилай аудіо — Компаньйон допоможе оформити цілі, розкласти їх на кроки й дійти до кінця.
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://t.me/${status.bot}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium"
            >
              <SendIcon className="size-4" aria-hidden /> Відкрити бота
            </a>
            <Button variant="ghost" onClick={disconnect}>
              Відключити
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">
            Натисни кнопку — відкриється Telegram. Там натисни «Start» (Запустити), і бот підключиться до цього акаунта.
          </p>
          <a
            href={status.connectUrl ?? `https://t.me/${status.bot}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setWaiting(true)}
            className="inline-flex h-11 items-center gap-2 rounded-md bg-primary px-4 text-[15px] font-semibold text-primary-foreground"
          >
            <SendIcon className="size-5" aria-hidden /> Підключити Telegram
          </a>
          {waiting && <p className="mt-3 text-sm text-muted-foreground">Чекаю на підключення… Сторінка оновиться сама.</p>}
        </>
      )}
    </section>
  );
}
