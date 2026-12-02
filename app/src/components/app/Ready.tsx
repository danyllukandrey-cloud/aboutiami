"use client";

import { observer } from "mobx-react-lite";
import type { ReactNode } from "react";
import { useStore } from "@/stores/StoreProvider";

/**
 * Shows page content only after the store has loaded user data.
 * The page segment itself always renders, so Next.js can prerender its shell.
 */
export const Ready = observer(function Ready({ children }: { children: ReactNode }) {
  const store = useStore();
  if (store.status === "ready") return children;
  if (store.status === "error") {
    return <p className="p-5 text-sm text-muted-foreground lg:px-12">Не вдалося завантажити дані: {store.error}</p>;
  }
  return <p className="p-5 text-sm text-muted-foreground lg:px-12">Завантаження…</p>;
});
