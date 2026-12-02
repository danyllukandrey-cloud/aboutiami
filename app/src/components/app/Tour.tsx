"use client";

import { useEffect } from "react";
import { driver } from "driver.js";
import "driver.js/dist/driver.css";

const SEEN = "iami-tour-seen";
const START_TOUR = "iami:start-tour";

/** Start the tour from anywhere (e.g. the Settings button). */
export function startTour() {
  window.dispatchEvent(new Event(START_TOUR));
}

/** The first visible element among the candidates: the sidebar link on desktop, the dock on a phone. */
function visible(...names: string[]): Element | undefined {
  for (const name of names) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
      if (el.offsetParent !== null) return el;
    }
  }
  return undefined;
}

const steps: { target?: string[]; title: string; text: string }[] = [
  {
    title: "Як це працює",
    text: "Думка стає нотаткою, нотатка — справою, справа потрапляє в план дня. А кожна справа знає, навіщо вона: до якої сфери життя й цілі веде. Покажу за хвилину.",
  },
  {
    target: ["notes"],
    title: "1. Нотатки — записуй усе",
    text: "Думки, ідеї, справи — як у месенджері, не розбираючи. З будь-якої нотатки одним дотиком робиться завдання.",
  },
  {
    target: ["tasks"],
    title: "2. Завдання — що треба зробити",
    text: "Усі справи в одному місці, згруповані за важливістю. Смуга зліва: суцільна — дуже важлива, пунктир — важлива.",
  },
  {
    target: ["plan"],
    title: "3. План — що сьогодні",
    text: "Справи на обраний день: за часом, без часу і ті, що мають дедлайн. Унизу — тиждень: торкнись дня, щоб перейти.",
  },
  {
    target: ["areas", "more"],
    title: "4. Навіщо: сфери, списки, цілі",
    text: "Сфери життя — що для тебе важливе. Списки збирають справи за темою, цілі — це результат, до якого справи ведуть.",
  },
  {
    target: ["tracker", "more"],
    title: "5. Чесна картина",
    text: "Трекер порівнює, що ти назвав важливим, із тим, куди насправді пішли виконані справи.",
  },
  {
    target: ["companion"],
    title: "6. Компаньйон",
    text: "ШІ-тренер, який бачить твої нотатки, плани й цілі. Напиши звичайними словами — він сам створить справи, складе план чи підсумує день.",
  },
  {
    target: ["settings", "more"],
    title: "7. Telegram і приклад",
    text: "У Налаштуваннях підключи Telegram-бота: пиши або надиктовуй йому на ходу. Там же можна завантажити приклад даних і пройти цей тур ще раз.",
  },
];

function run() {
  const tour = driver({
    animate: true,
    showProgress: true,
    overlayOpacity: 0.6,
    stagePadding: 6,
    stageRadius: 8,
    popoverClass: "iami-tour",
    progressText: "{{current}} з {{total}}",
    nextBtnText: "Далі",
    prevBtnText: "Назад",
    doneBtnText: "Зрозуміло",
    steps: steps.map((s) => ({
      // No target (or it is not on screen) -> a centered popover.
      element: s.target ? () => visible(...s.target!) ?? document.body : undefined,
      popover: { title: s.title, description: s.text },
    })),
    onDestroyed: () => {
      try {
        localStorage.setItem(SEEN, "1");
      } catch {}
    },
  });
  tour.drive();
}

/** Onboarding tour: starts once for a new user, and on demand from Settings. */
export function Tour({ ready }: { ready: boolean }) {
  useEffect(() => {
    window.addEventListener(START_TOUR, run);
    return () => window.removeEventListener(START_TOUR, run);
  }, []);

  useEffect(() => {
    if (!ready) return;
    let seen = true;
    try {
      seen = localStorage.getItem(SEEN) === "1";
    } catch {}
    if (seen) return;
    const timer = setTimeout(run, 600);
    return () => clearTimeout(timer);
  }, [ready]);

  return null;
}
