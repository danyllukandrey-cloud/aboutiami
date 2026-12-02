"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { linkTelegram, signInWithTelegram, telegramInitData } from "@/lib/telegram";

const noSubscribe = () => () => {};

export function SignInForm({ google, guest = false }: { google: boolean; guest?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">(guest ? "up" : "in");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Inside Telegram: try the linked account first; show the form only if that fails.
  const inTelegram = useSyncExternalStore(
    noSubscribe,
    () => telegramInitData() !== null,
    () => false,
  );
  const [telegramFailed, setTelegramFailed] = useState(false);
  const telegram = !inTelegram ? null : telegramFailed ? "unlinked" : "checking";

  useEffect(() => {
    const initData = telegramInitData();
    if (!initData) return;
    void signInWithTelegram(initData).then((ok) => {
      if (ok) window.location.replace("/plan");
      else setTelegramFailed(true);
    });
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const login = String(form.get("login")).trim();
    const password = String(form.get("password"));
    setBusy(true);
    setError(null);
    const { error } =
      mode === "up"
        ? await authClient.signUp.email({ email: login, password, name: String(form.get("name") || login) })
        : login.includes("@")
          ? await authClient.signIn.email({ email: login, password, rememberMe: true })
          : await authClient.signIn.username({ username: login, password, rememberMe: true });
    if (error) {
      setBusy(false);
      return setError(error.message ?? "Не вдалося увійти");
    }
    const initData = telegramInitData();
    if (initData) await linkTelegram(initData);
    router.replace("/plan");
  }

  if (telegram === "checking") {
    return <p className="text-sm text-muted-foreground">Входимо через Telegram…</p>;
  }

  return (
    <div className="grid gap-4">
      {telegram === "unlinked" && (
        <p className="rounded-md bg-secondary px-3 py-2 text-sm">
          Увійди один раз — Telegram запам&apos;ятає акаунт, і наступного разу вхід буде автоматичним.
        </p>
      )}
      {guest && (
        <p className="rounded-md bg-secondary px-3 py-2 text-sm">
          Створи акаунт — і все, що ти вже зробив як гість, збережеться в ньому. Якщо входиш в акаунт, де вже є дані, залишаться вони.
        </p>
      )}
      {google && (
        <>
          <Button
            variant="outline"
            size="lg"
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: "/plan" })}
          >
            Увійти через Google
          </Button>
          <p className="text-center text-xs text-muted-foreground">або поштою</p>
        </>
      )}
      <form onSubmit={submit} className="grid gap-3">
        {mode === "up" && (
          <div className="grid gap-1.5">
            <Label htmlFor="name">Ім&apos;я</Label>
            <Input id="name" name="name" autoComplete="name" />
          </div>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor="login">{mode === "in" ? "Логін або пошта" : "Пошта"}</Label>
          <Input
            id="login"
            name="login"
            type={mode === "in" ? "text" : "email"}
            autoComplete={mode === "in" ? "username" : "email"}
            autoCapitalize="none"
            required
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="password">Пароль</Label>
          <Input
            id="password"
            name="password"
            type="password"
            minLength={mode === "up" ? 8 : undefined}
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            required
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy}>
          {mode === "in" ? "Увійти" : "Створити акаунт"}
        </Button>
      </form>
      <button
        className="text-sm text-muted-foreground underline"
        onClick={() => {
          setMode(mode === "in" ? "up" : "in");
          setError(null);
        }}
      >
        {mode === "in" ? "Ще немає акаунта? Зареєструватися" : "Вже є акаунт? Увійти"}
      </button>
      {guest ? (
        <Link href="/companion" className="text-sm text-muted-foreground underline">
          Повернутися без акаунта
        </Link>
      ) : (
        !telegram && (
          <Link href="/start" className="text-sm text-muted-foreground underline">
            Спробувати без акаунта
          </Link>
        )
      )}
    </div>
  );
}
