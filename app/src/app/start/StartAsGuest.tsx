"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { telegramInitData } from "@/lib/telegram";

/** One guest per page load, even if the effect runs twice (React StrictMode in development). */
let started = false;

export function StartAsGuest() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    // Inside Telegram the person is known already: the sign-in page logs them in by itself.
    if (telegramInitData()) return window.location.replace("/sign-in");
    if (started) return;
    started = true;
    void authClient.signIn.anonymous().then(({ error }) => {
      if (error) setFailed(true);
      else window.location.replace("/companion");
    });
  }, []);

  if (!failed) return <p className="text-sm text-muted-foreground">Готую твій простір…</p>;
  return (
    <p className="text-sm text-muted-foreground">
      Не вдалося почати без акаунта.{" "}
      <Link href="/sign-in" className="text-primary underline underline-offset-4">
        Увійти або створити акаунт
      </Link>
    </p>
  );
}
