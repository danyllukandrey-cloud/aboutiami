"use client";

import { observer } from "mobx-react-lite";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2Icon, ListChecksIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { connectGoogle, fetchGoogleStatus, fetchGoogleTasks, importGoogleTasks, type GoogleTaskList } from "@/lib/connections";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";

/** Set once the person has imported or said "not now": the invitation stops showing on the pages. */
const HIDDEN = "iami-google-tasks-hidden";
/** Marks the way back from Google, so the list picker opens by itself. */
const RETURN_PARAM = "import";
/** Address that opens the Tasks page and starts the import right away. */
const START_URL = `/tasks?${RETURN_PARAM}=start`;
/** Better Auth's code for "this Google account already belongs to another user here". */
const TAKEN = "account_already_linked_to_different_user";

type Phase =
  | { at: "idle" }
  | { at: "loading" }
  /** Came back from Google without the permission. */
  | { at: "blocked" }
  /** Inside Telegram: Google opened in the phone's browser, the import continues there. */
  | { at: "elsewhere" }
  | { at: "picking"; lists: GoogleTaskList[] }
  | { at: "importing"; lists: GoogleTaskList[] }
  | { at: "done"; lists: number; tasks: number }
  | { at: "error"; message: string };

const plural = (n: number, [one, few, many]: [string, string, string]) => {
  const tens = n % 100;
  const units = n % 10;
  if (tens >= 11 && tens <= 14) return many;
  return units === 1 ? one : units >= 2 && units <= 4 ? few : many;
};
const tasksWord = (n: number) => `${n} ${plural(n, ["справа", "справи", "справ"])}`;
const listsWord = (n: number) => `${n} ${plural(n, ["список", "списки", "списків"])}`;

function remember() {
  try {
    localStorage.setItem(HIDDEN, "1");
  } catch {}
}

/**
 * Asks Google for the person's task lists. Without the permission a first try goes to Google
 * to ask for it; on the way back the same answer means the person said no.
 */
async function openPicker(guest: boolean, backTo: string, returning: boolean): Promise<Phase | "unavailable"> {
  const answer = await fetchGoogleTasks();
  if (answer.status === "ready") return { at: "picking", lists: answer.lists };
  if (answer.status === "unavailable") return "unavailable";
  if (answer.status === "needs-permission") {
    if (returning) return { at: "blocked" };
    const trip = await connectGoogle(guest, `${backTo}?${RETURN_PARAM}=google`, [answer.scope]);
    if (trip === "error") return { at: "error", message: "Не вдалося відкрити Google. Спробуй ще раз." };
    // "redirecting": the browser is already leaving for Google. "external": it went on in another browser.
    return trip === "external" ? { at: "elsewhere" } : { at: "loading" };
  }
  return { at: "error", message: answer.status === "error" ? answer.message : "Щось пішло не так. Спробуй ще раз." };
}

/**
 * «Імпортувати з Google Tasks»: pick the Google lists to copy, and their open tasks appear here.
 * `invite` is the card on the Tasks and Lists pages — shown until used or dismissed;
 * without it this is the permanent section in Settings.
 * Renders nothing while Google is not set up on the server or in the demo.
 */
export const GoogleTasksImport = observer(function GoogleTasksImport({ backTo, invite = false }: { backTo: string; invite?: boolean }) {
  const store = useStore();
  const guest = Boolean(store.user?.guest);
  const [shown, setShown] = useState(false);
  const [phase, setPhase] = useState<Phase>({ at: "idle" });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Read once: the mark is removed from the address right away, and the effect may run twice.
  const [arrival] = useState(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get(RETURN_PARAM) : null));
  const returning = arrival === "google";
  // Sent here by the link on the first screen: behave as if the button was pressed.
  const autostart = arrival === "start";
  const [refusal] = useState(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("error") : null));

  function show(next: Phase | "unavailable") {
    if (next === "unavailable") return setShown(false);
    if (next.at === "picking") setPicked(new Set(next.lists.filter((l) => l.fresh > 0).map((l) => l.id)));
    setPhase(next);
  }

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has(RETURN_PARAM)) {
      url.searchParams.delete(RETURN_PARAM);
      url.searchParams.delete("error");
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    let hidden = false;
    try {
      hidden = localStorage.getItem(HIDDEN) === "1";
    } catch {}
    if (invite && hidden && !arrival) return;

    let active = true;
    void fetchGoogleStatus().then(async (status) => {
      if (!active || !status?.available) return;
      setShown(true);
      if (!returning && !autostart) return;
      // The sign-in itself was refused: asking Google again would end the same way.
      if (refusal === TAKEN) {
        return setPhase({ at: "error", message: "Цей Google-акаунт уже підключено до іншого акаунта тут. Вийди й увійди через Google — тоді імпорт запрацює." });
      }
      setPhase({ at: "loading" });
      const next = await openPicker(guest, backTo, returning);
      if (active) show(next);
    });
    return () => {
      active = false;
    };
    // Runs once per page: `guest` and `backTo` do not change while the page is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!shown || store.demo) return null;

  async function start() {
    setPhase({ at: "loading" });
    show(await openPicker(guest, backTo, false));
  }

  async function run(lists: GoogleTaskList[]) {
    setPhase({ at: "importing", lists });
    const answer = await importGoogleTasks([...picked]);
    if (answer.status === "done") {
      remember();
      await store.load();
      return setPhase({ at: "done", lists: answer.lists, tasks: answer.tasks });
    }
    if (answer.status === "needs-permission") return setPhase({ at: "blocked" });
    setPhase({ at: "error", message: answer.status === "error" ? answer.message : "Щось пішло не так. Спробуй ще раз." });
  }

  function dismiss() {
    remember();
    setShown(false);
  }

  const close = () => (invite && phase.at === "done" ? setShown(false) : setPhase({ at: "idle" }));
  const busy = phase.at === "loading" || phase.at === "importing";

  return (
    <section
      aria-label="Імпорт із Google Tasks"
      aria-busy={busy}
      className={cn(invite ? "mb-4 rounded-md border bg-card px-4 py-3" : "border-b py-4")}
    >
      {phase.at === "idle" && (
        <div className={cn(invite && "flex items-start gap-3")}>
          {invite && <ListChecksIcon className="mt-0.5 size-6 shrink-0 text-primary" strokeWidth={1.7} aria-hidden />}
          {/* The button sits under the text, so a narrow phone screen never squeezes the words into a column. */}
          <div className="min-w-0 flex-1">
            <h2 className={invite ? "font-semibold" : "text-[15px] font-semibold"}>{invite ? "Маєш справи в Google Tasks?" : "Google Tasks"}</h2>
            <p className="mt-1 mb-3 text-sm text-muted-foreground">
              Перенеси сюди списки й відкриті справи — обереш, які саме. У Google нічого не зміниться.
            </p>
            <Button size={invite ? "sm" : "default"} variant={invite ? "default" : "outline"} onClick={start}>
              {!invite && <ListChecksIcon />} Імпортувати з Google Tasks
            </Button>
          </div>
          {invite && (
            <button
              onClick={dismiss}
              aria-label="Не зараз"
              title="Не зараз"
              className="-mt-1 -mr-1.5 shrink-0 rounded-md p-1.5 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-5" aria-hidden />
            </button>
          )}
        </div>
      )}

      {phase.at === "loading" && <p className="text-sm text-muted-foreground">Читаю твої списки в Google…</p>}

      {phase.at === "elsewhere" && (
        <>
          <p className="text-sm">Продовж у браузері, що відкрився: там Google попросить доступ, а після вибору списків справи з&apos;являться й тут.</p>
          <Button size="sm" variant="ghost" className="mt-2" onClick={close}>
            Гаразд
          </Button>
        </>
      )}

      {phase.at === "blocked" && (
        <>
          <p className="text-sm">
            Google не дав доступу до справ. Щоб перенести їх, на екрані Google залиш позначку біля перегляду завдань.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={start}>
              Спробувати ще раз
            </Button>
            <Button size="sm" variant="ghost" onClick={close}>
              Скасувати
            </Button>
          </div>
        </>
      )}

      {(phase.at === "picking" || phase.at === "importing") && (
        <Picker
          lists={phase.lists}
          picked={picked}
          setPicked={setPicked}
          busy={phase.at === "importing"}
          onRun={() => run(phase.lists)}
          onCancel={close}
          // Nothing to bring over: the invitation has done its job, the button stays in Settings.
          onNothing={invite ? dismiss : close}
        />
      )}

      {phase.at === "done" && (
        <>
          <p className="flex items-start gap-1.5 text-sm">
            <CheckCircle2Icon className="size-5 shrink-0 text-primary" aria-hidden />
            <span>
              {phase.tasks > 0
                ? `Перенесено ${tasksWord(phase.tasks)} у ${listsWord(phase.lists)}. Признач справі день — і вона з'явиться в Плані.`
                : "Нових справ не було: усе з обраних списків уже тут."}
            </span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {backTo !== "/lists" && (
              <Link href="/lists" className="inline-flex h-8 items-center rounded-md border px-3 text-sm font-medium">
                Відкрити списки
              </Link>
            )}
            <Button size="sm" variant="ghost" onClick={close}>
              Гаразд
            </Button>
          </div>
        </>
      )}

      {phase.at === "error" && (
        <>
          <p role="alert" className="text-sm text-destructive">
            {phase.message}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={start}>
              Спробувати ще раз
            </Button>
            <Button size="sm" variant="ghost" onClick={close}>
              Скасувати
            </Button>
          </div>
        </>
      )}
    </section>
  );
});

function Picker({
  lists,
  picked,
  setPicked,
  busy,
  onRun,
  onCancel,
  onNothing,
}: {
  lists: GoogleTaskList[];
  picked: Set<string>;
  setPicked: (next: Set<string>) => void;
  busy: boolean;
  onRun: () => void;
  onCancel: () => void;
  onNothing: () => void;
}) {
  const fresh = lists.filter((l) => picked.has(l.id)).reduce((sum, l) => sum + l.fresh, 0);

  function toggle(id: string, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  }

  // An empty Google Tasks, or everything already here: say so instead of offering boxes with nothing to tick.
  const nothing = lists.every((l) => l.total === 0)
    ? "У твоєму Google Tasks зараз немає відкритих справ — переносити нічого. Справи можна додавати просто тут; імпорт лишається в Налаштуваннях."
    : lists.every((l) => l.fresh === 0)
      ? "Усі відкриті справи з Google Tasks уже тут. Нові можна буде перенести з Налаштувань."
      : null;
  if (nothing) {
    return (
      <>
        <p className="text-sm">{nothing}</p>
        <Button size="sm" variant="ghost" className="mt-2" onClick={onNothing}>
          Гаразд
        </Button>
      </>
    );
  }

  return (
    <>
      <h2 className="font-semibold">Які списки перенести?</h2>
      <ul className="mt-1 divide-y">
        {lists.map((l) => (
          <li key={l.id}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-sm">
              <input
                type="checkbox"
                className="size-[18px] shrink-0 accent-[var(--primary)]"
                checked={picked.has(l.id)}
                disabled={busy}
                onChange={(e) => toggle(l.id, e.target.checked)}
              />
              <span className="min-w-0 flex-1 truncate font-medium">{l.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {l.total === 0 ? "порожній" : l.fresh === 0 ? "усе вже тут" : l.fresh === l.total ? tasksWord(l.total) : `${l.fresh} нових із ${l.total}`}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={busy || picked.size === 0} onClick={onRun}>
          {busy ? "Переношу…" : fresh > 0 ? `Перенести ${tasksWord(fresh)}` : "Перенести списки"}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>
          Скасувати
        </Button>
      </div>
    </>
  );
}
/**
 * The quiet way in on the first screen: one line of text that leads to the Tasks page and starts the import there.
 * Renders nothing while Google is not set up on the server, in the demo, or once the import was used or dismissed.
 */
export const GoogleTasksLink = observer(function GoogleTasksLink({ className }: { className?: string }) {
  const store = useStore();
  const [shown, setShown] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(HIDDEN) === "1") return;
    } catch {}
    let active = true;
    void fetchGoogleStatus().then((status) => {
      if (active && status?.available) setShown(true);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!shown || store.demo) return null;
  return (
    // A full page load: the Tasks page reads the mark from the address as it starts.
    <a href={START_URL} className={cn("inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:underline", className)}>
      <ListChecksIcon className="size-4" aria-hidden /> Імпортувати з Google Tasks
    </a>
  );
});
