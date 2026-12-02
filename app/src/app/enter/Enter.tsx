"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { connectGoogle } from "@/lib/connections";

type Phase = "ask" | "working" | "expired";

/**
 * The landing page of a one-time link from Telegram. The person confirms with one tap
 * (so a link someone else sent cannot sign them in unnoticed), and continues either
 * into the app or straight on to Google, when that is what they left Telegram for.
 */
export function Enter() {
  const [phase, setPhase] = useState<Phase>("ask");

  async function go() {
    setPhase("working");
    const params = new URLSearchParams(window.location.search);
    const res = await fetch("/api/auth/telegram/enter", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: params.get("token") ?? "" }),
    });
    if (!res.ok) return setPhase("expired");
    const { guest } = (await res.json()) as { guest: boolean };
    // Only paths inside the app: the address comes from a link.
    const asked = params.get("back") ?? "";
    const back = asked.startsWith("/") && !asked.startsWith("//") ? asked : "/plan";
    if (params.get("then") !== "google") return window.location.replace(back);
    const scopes = params.get("scopes")?.split(",").filter(Boolean);
    const outcome = await connectGoogle(guest, back, scopes);
    if (outcome === "error") window.location.replace(back);
  }

  if (phase === "expired") {
    return (
      <>
        <p className="mb-4 text-sm text-muted-foreground">Посилання вже використано або воно застаріло. Повернися в Telegram і відкрий його ще раз.</p>
        <Link href="/plan" className="text-sm text-primary underline underline-offset-4">
          Відкрити застосунок
        </Link>
      </>
    );
  }
  return (
    <>
      <p className="mb-5 text-sm text-muted-foreground">Ти прийшов(ла) за посиланням із Telegram. Продовжуй — і відкриється той самий акаунт, що й у боті.</p>
      <Button onClick={go} disabled={phase === "working"} className="h-11 text-[15px]">
        {phase === "working" ? "Входимо…" : "Продовжити"}
      </Button>
    </>
  );
}
