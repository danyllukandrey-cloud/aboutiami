"use client";

import { observer } from "mobx-react-lite";
import { useEffect, useState } from "react";
import { CalendarDaysIcon, CheckCircle2Icon, RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectGoogle, fetchGoogleStatus, googleAction, type GoogleStatus } from "@/lib/connections";
import { useStore } from "@/stores/StoreProvider";

/** Settings: the Google account and the calendar mirror. Hidden while Google is not set up on the server. */
export const GoogleSection = observer(function GoogleSection() {
  const store = useStore();
  const [status, setStatus] = useState<GoogleStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchGoogleStatus().then(async (next) => {
      // Just connected and never mirrored yet: do the first run now.
      if (next?.connected && next.calendarAllowed && next.enabled && !next.lastSyncedAt && !next.lastError) next = await googleAction("sync");
      if (active) setStatus(next);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!status?.available || store.demo) return null;
  const guest = Boolean(store.user?.guest);

  async function run(action: "sync" | "enable" | "disable") {
    setBusy(true);
    const next = await googleAction(action);
    if (next) setStatus(next);
    setBusy(false);
  }

  return (
    <section className="border-b py-4">
      <h2 className="text-[15px] font-semibold">Google</h2>
      {!status.connected ? (
        <>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">
            Підключи Google: справи з днем з&apos;являться в окремому календарі «AboutIAmI», а дані збережуться в акаунті. Інших твоїх
            подій застосунок не бачить.
          </p>
          <Button onClick={() => connectGoogle(guest, "/settings")}>
            <CalendarDaysIcon /> Підключити Google
          </Button>
        </>
      ) : (
        <>
          <p className="mt-1 mb-3 flex items-center gap-1.5 text-sm text-primary">
            <CheckCircle2Icon className="size-5" aria-hidden /> Підключено
          </p>
          {!status.calendarAllowed ? (
            <>
              <p className="mb-3 text-sm text-muted-foreground">Доступу до календаря немає. Дозволь його — і справи з&apos;являться в Google Календарі.</p>
              <Button variant="outline" onClick={() => connectGoogle(false, "/settings")}>
                <CalendarDaysIcon /> Дозволити календар
              </Button>
            </>
          ) : (
            <>
              <label className="mb-3 flex items-center gap-2 text-sm">
                <input type="checkbox" className="size-4 accent-primary" checked={status.enabled} disabled={busy} onChange={(e) => run(e.target.checked ? "enable" : "disable")} />
                Показувати справи в Google Календарі (календар «AboutIAmI»)
              </label>
              {status.enabled && (
                <Button variant="outline" disabled={busy} onClick={() => run("sync")}>
                  <RefreshCwIcon /> Синхронізувати зараз
                </Button>
              )}
              {status.lastError ? (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {status.lastError}
                </p>
              ) : (
                status.lastSyncedAt && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Остання синхронізація: {new Date(status.lastSyncedAt).toLocaleString("uk-UA", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                )
              )}
            </>
          )}
        </>
      )}
    </section>
  );
});
