"use client";

import { observer } from "mobx-react-lite";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { FlaskConicalIcon, XIcon } from "lucide-react";
import { StoreProvider, useStore } from "@/stores/StoreProvider";
import { ContextPanel } from "./ContextPanel";
import { MobileDock } from "./MobileDock";
import { Sidebar } from "./Sidebar";
import { Tour } from "./Tour";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <Shell>{children}</Shell>
    </StoreProvider>
  );
}

const ONBOARDING_OFFERED = "iami-onboarding-offered";

const Shell = observer(function Shell({ children }: { children: ReactNode }) {
  const store = useStore();
  const router = useRouter();
  const pathname = usePathname();
  // Someone on their way to import Google Tasks asked for that page; the newcomer redirect lets them through.
  // Read once: the page removes the mark from the address as soon as it starts.
  const [importing] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("import"));

  useEffect(() => {
    if (store.status !== "idle") return;
    store.restoreSpace();
    void store.load();
  }, [store]);

  // A newcomer starts with the companion, which leads them to a focus. Offered once per visit.
  useEffect(() => {
    if (store.status !== "ready" || !store.onboarding) return;
    try {
      if (sessionStorage.getItem(ONBOARDING_OFFERED) === "1") return;
      // Seeing the companion counts as the offer: leaving it afterwards must not bounce back.
      sessionStorage.setItem(ONBOARDING_OFFERED, "1");
    } catch {}
    if (pathname === "/companion" || importing) return;
    router.replace("/companion");
  }, [store.status, store.onboarding, pathname, router, importing]);

  useEffect(() => {
    if (store.status === "unauthorized") router.replace("/sign-in");
  }, [store.status, router]);

  useEffect(() => {
    const timer = setInterval(store.tick, 30_000);
    return () => clearInterval(timer);
  }, [store]);

  return (
    <div className="mx-auto grid h-dvh max-w-[1630px] overflow-hidden lg:grid-cols-[232px_minmax(0,1fr)] xl:grid-cols-[232px_minmax(0,1fr)_290px]">
      <Sidebar />
      <main className="relative flex min-h-0 min-w-0 flex-col">
        {store.error && store.status === "ready" && (
          <div
            role="alert"
            className="m-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
          >
            <span className="flex-1">Не вдалося зберегти: {store.error}</span>
            <button aria-label="Закрити" onClick={store.dismissError}>
              <XIcon className="size-4" />
            </button>
          </div>
        )}
        {store.demo && (
          <div role="status" className="flex flex-none flex-wrap items-center gap-x-3 gap-y-1 border-b bg-signal-soft px-5 py-2 text-sm lg:px-12">
            <FlaskConicalIcon className="size-5 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1">
              <b>Демо.</b> Приклад заповненого застосунку — пробуй що завгодно, твої дані окремо.
            </span>
            <button onClick={store.resetDemo} className="text-muted-foreground underline underline-offset-4">
              Скинути
            </button>
            <button onClick={() => store.setDemo(false)} className="font-semibold text-primary underline underline-offset-4">
              До моїх даних
            </button>
          </div>
        )}
        {children}
        <MobileDock />
      </main>
      <ContextPanel />
      {/* The tour of the screens waits until the first conversation is over. */}
      <Tour ready={store.status === "ready" && !store.onboarding && pathname !== "/companion"} />
    </div>
  );
});
