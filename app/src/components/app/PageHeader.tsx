import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-none items-end justify-between gap-3 border-b px-5 pt-5 pb-4 lg:px-12 lg:pt-9">
      <div>
        <h1 className="text-[clamp(30px,3.1vw,46px)] leading-none font-normal">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-muted-foreground first-letter:uppercase">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

/** Scrollable page body with the prototype's side padding. */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className={cn("mx-auto w-full max-w-4xl px-5 py-4 lg:px-12", className)}>{children}</div>
    </div>
  );
}

const zones = {
  plain: "bg-zone-timed",
  day: "bg-zone-day",
  due: "bg-zone-due text-zone-due-ink",
};

/** A titled block of rows with a tinted header (plan zones, importance groups). */
export function Group({
  title,
  count,
  zone = "plain",
  children,
}: {
  title: string;
  count?: number;
  zone?: keyof typeof zones;
  children: ReactNode;
}) {
  return (
    <section className={cn("mb-4", zone === "due" && "bg-zone-due/50", zone === "day" && "bg-zone-day/40")}>
      <h2 className={cn("flex min-h-9 items-center justify-between border-y px-3 text-[15px] font-semibold", zones[zone])}>
        {title}
        {count !== undefined && <span className="text-xs font-normal tabular-nums">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-3 py-3 text-sm text-muted-foreground">{children}</p>;
}
