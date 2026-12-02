"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RefreshCwIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AdminUser } from "@/server/admin";

type State = { at: "loading" } | { at: "forbidden" } | { at: "error" } | { at: "ready"; me: string; users: AdminUser[] };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("uk-UA", { dateStyle: "short", timeStyle: "short" }) : "—");

function Tag({ children, tone = "plain" }: { children: React.ReactNode; tone?: "plain" | "on" | "warn" }) {
  const tones = { plain: "border text-muted-foreground", on: "bg-primary/15 text-primary", warn: "bg-destructive/15 text-destructive" };
  return <span className={`rounded px-1.5 py-0.5 text-xs ${tones[tone]}`}>{children}</span>;
}

async function fetchUsers(): Promise<State> {
  const res = await fetch("/api/admin/users");
  if (res.status === 401 || res.status === 403) return { at: "forbidden" };
  if (!res.ok) return { at: "error" };
  const body = (await res.json()) as { me: string; users: AdminUser[] };
  return { at: "ready", ...body };
}

/** The admin page: who is in the app, what they have connected, and two ways to start someone over. */
export function AdminUsers() {
  const [state, setState] = useState<State>({ at: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void fetchUsers().then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, []);

  const load = async () => setState(await fetchUsers());

  async function act(user: AdminUser, action: "reset" | "delete") {
    const who = user.username ?? user.email ?? user.telegram ?? user.name;
    const question =
      action === "reset"
        ? `Стерти всі дані «${who}»? Цілі, справи, нотатки й налаштування зникнуть, знайомство почнеться заново. Вхід, Telegram і Google лишаться.`
        : `Видалити «${who}» повністю? Дані, вхід, зв'язок із Telegram і доступ до Google зникнуть. Це не можна скасувати.`;
    if (!window.confirm(question)) return;
    setBusy(user.id);
    setMessage(null);
    const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const body = (await res.json().catch(() => null)) as { error?: string; notes?: string[] } | null;
    setMessage(
      res.ok
        ? [action === "reset" ? `Дані «${who}» стерто.` : `«${who}» видалено.`, ...(body?.notes ?? [])].join(" ")
        : (body?.error ?? "Не вдалося виконати."),
    );
    setBusy(null);
    await load();
  }

  if (state.at === "loading") return <p className="text-sm text-muted-foreground">Завантажую…</p>;
  if (state.at === "forbidden") {
    return (
      <div className="space-y-3">
        <h1 className="text-3xl">Адмінка</h1>
        <p className="text-sm text-muted-foreground">Сюди можна лише з обліковим записом адміністратора.</p>
        <Link href="/sign-in" className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium">
          Увійти
        </Link>
      </div>
    );
  }
  if (state.at === "error") return <p className="text-sm text-destructive">Не вдалося завантажити список. Онови сторінку.</p>;

  return (
    <>
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">Адмінка</h1>
          <p className="mt-1 text-sm text-muted-foreground">Користувачі · {state.users.length}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCwIcon /> Оновити
          </Button>
          <Link href="/plan" className="inline-flex h-8 items-center rounded-md border px-3 text-sm font-medium">
            До застосунку
          </Link>
        </div>
      </header>

      {message && (
        <p role="status" className="mb-4 rounded-md border bg-card px-3 py-2 text-sm">
          {message}
        </p>
      )}

      <ul className="space-y-3">
        {state.users.map((u) => (
          <li key={u.id} className="rounded-md border bg-card px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {u.name} {u.id === state.me && <span className="font-normal text-muted-foreground">(це ти)</span>}
                </p>
                <p className="truncate text-sm text-muted-foreground">{u.username ? `@${u.username}` : (u.email ?? "без входу")}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => act(u, "reset")}>
                  <RotateCcwIcon /> Стерти дані
                </Button>
                {u.id !== state.me && (
                  <Button variant="destructive" size="sm" disabled={busy !== null} onClick={() => act(u, "delete")}>
                    <Trash2Icon /> Видалити
                  </Button>
                )}
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {u.admin && <Tag tone="warn">адмін</Tag>}
              {u.guest ? <Tag>гість</Tag> : <Tag tone="on">акаунт</Tag>}
              {u.password && <Tag>пароль</Tag>}
              {u.telegram ? <Tag tone="on">Telegram {u.telegram}</Tag> : <Tag>без Telegram</Tag>}
              {u.google ? (
                <Tag tone="on">
                  Google{u.google.calendar ? " · календар" : ""}
                  {u.google.tasks ? " · Tasks" : ""}
                </Tag>
              ) : (
                <Tag>без Google</Tag>
              )}
              <Tag>{u.onboarded ? "знайомство пройдено" : "знайомство попереду"}</Tag>
              {u.google?.lastError && <Tag tone="warn">календар: {u.google.lastError}</Tag>}
            </div>

            <p className="mt-2 text-sm text-muted-foreground">
              Сфери {u.counts.areas} · списки {u.counts.lists} · цілі {u.counts.goals} · справи {u.counts.tasks}
              {u.counts.fromGoogleTasks > 0 && ` (з Google Tasks ${u.counts.fromGoogleTasks})`} · нотатки {u.counts.notes} · у календарі {u.counts.inCalendar}
            </p>
            {u.focus && <p className="mt-1 text-sm">Фокус: {u.focus}</p>}
            <p className="mt-1 text-xs text-muted-foreground">
              Створено {when(u.createdAt)} · був(ла) {when(u.lastSeenAt)}
              {u.google?.lastSyncedAt && ` · календар оновлено ${when(u.google.lastSyncedAt)}`}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
