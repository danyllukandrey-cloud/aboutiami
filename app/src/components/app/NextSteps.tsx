"use client";

import { observer } from "mobx-react-lite";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { CalendarDaysIcon, CheckCircle2Icon, SendIcon, UserPlusIcon, type LucideIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { connectGoogle, fetchGoogleStatus, fetchTelegramStatus, type GoogleStatus, type TelegramStatus } from "@/lib/connections";
import { useStore } from "@/stores/StoreProvider";

const LATER = "iami-connect-later";

function Row({ icon: Icon, title, text, done, children }: { icon: LucideIcon; title: string; text: string; done: boolean; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Icon className="size-6 shrink-0 text-primary" strokeWidth={1.7} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{text}</p>
      </div>
      {done ? (
        <span className="flex shrink-0 items-center gap-1 text-sm text-primary">
          <CheckCircle2Icon className="size-5" aria-hidden /> Підключено
        </span>
      ) : (
        children
      )}
    </div>
  );
}

/**
 * Shown in the chat once the person has a focus: connect Telegram (talking and reminders)
 * and Google (the account and the calendar) now, or leave it for later.
 */
export const NextSteps = observer(function NextSteps() {
  const store = useStore();
  const [telegram, setTelegram] = useState<TelegramStatus | null>(null);
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [later, setLater] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([fetchTelegramStatus(), fetchGoogleStatus()]).then(([t, g]) => {
      if (!active) return;
      setTelegram(t);
      setGoogle(g);
      try {
        setLater(localStorage.getItem(LATER) === "1");
      } catch {}
    });
    return () => {
      active = false;
    };
  }, []);

  // After the person opens Telegram, watch for the link to appear.
  const linked = Boolean(telegram?.linked);
  useEffect(() => {
    if (!waiting || linked) return;
    const timer = setInterval(async () => {
      const next = await fetchTelegramStatus();
      if (next?.linked) setTelegram(next);
    }, 3000);
    return () => clearInterval(timer);
  }, [waiting, linked]);

  if (!telegram || !google || later) return null;
  const guest = Boolean(store.user?.guest);
  const showTelegram = telegram.enabled;
  // Without Google on the server a guest can still keep their work with an ordinary account.
  const showGoogle = google.available || guest;
  const allDone = (!showTelegram || linked) && (!showGoogle || (google.available ? google.connected : !guest));
  if (allDone || (!showTelegram && !showGoogle)) return null;

  function postpone() {
    try {
      localStorage.setItem(LATER, "1");
    } catch {}
    setLater(true);
  }

  return (
    <section aria-label="Підключення" className="mr-auto w-full max-w-[620px] rounded-md border bg-card px-4 py-3">
      <h2 className="font-semibold">Щоб не загубити фокус</h2>
      <div className="divide-y">
        {showTelegram && (
          <Row icon={SendIcon} title="Telegram" text="Зручно спілкуватися зі мною і отримувати нагадування." done={linked}>
            {telegram.connectUrl && (
              <a
                href={telegram.connectUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setWaiting(true)}
                className={buttonVariants({ size: "sm" })}
              >
                Підключити
              </a>
            )}
          </Row>
        )}
        {showGoogle &&
          (google.available ? (
            <Row icon={CalendarDaysIcon} title="Google" text="Справи з'являться в Google Календарі, а дані збережуться в акаунті." done={google.connected}>
              <Button size="sm" onClick={() => connectGoogle(guest, "/companion")}>
                Підключити
              </Button>
            </Row>
          ) : (
            <Row icon={UserPlusIcon} title="Акаунт" text="Щоб не втратити зроблене й заходити з інших пристроїв." done={false}>
              <Link href="/sign-in" className={buttonVariants({ size: "sm" })}>
                Створити
              </Link>
            </Row>
          ))}
      </div>
      <button onClick={postpone} className="mt-1 text-sm text-muted-foreground underline-offset-4 hover:underline">
        Пізніше — це є в Налаштуваннях
      </button>
    </section>
  );
});
