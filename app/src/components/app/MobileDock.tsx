"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { observer } from "mobx-react-lite";
import { EllipsisIcon, FlaskConicalIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";
import { dockMain, dockMore, type NavItem } from "./nav";

function DockLink({ item, pathname, onClick }: { item: NavItem; pathname: string; onClick?: () => void }) {
  const active = pathname.startsWith(item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      data-tour={item.href.slice(1)}
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-[11px] leading-tight text-muted-foreground",
        active && "font-semibold text-primary",
      )}
    >
      <Icon className="size-[26px]" strokeWidth={1.7} aria-hidden />
      <span className="max-w-full truncate">{item.label}</span>
    </Link>
  );
}

/** Phone navigation: four daily tabs plus "Ще" for the rest. */
export const MobileDock = observer(function MobileDock() {
  const store = useStore();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const inMore = dockMore.some((i) => pathname.startsWith(i.href));

  return (
    <nav
      aria-label="Нижні вкладки"
      className="flex-none border-t border-edge bg-shell px-1.5 pt-1 pb-[max(4px,env(safe-area-inset-bottom))] lg:hidden"
    >
      {open && (
        <div className="grid grid-cols-4 gap-y-1 border-b py-1.5">
          {dockMore.map((item) => (
            <DockLink key={item.href} item={item} pathname={pathname} onClick={() => setOpen(false)} />
          ))}
          <button
            onClick={() => {
              setOpen(false);
              void store.setDemo(!store.demo);
            }}
            aria-pressed={store.demo}
            className={cn(
              "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-[11px] leading-tight text-muted-foreground",
              store.demo && "font-semibold text-foreground",
            )}
          >
            <FlaskConicalIcon className="size-[26px]" strokeWidth={1.7} aria-hidden />
            <span className="max-w-full truncate">{store.demo ? "Вийти з демо" : "Демо"}</span>
          </button>
        </div>
      )}
      <div className="flex">
        {dockMain.map((item) => (
          <DockLink key={item.href} item={item} pathname={pathname} onClick={() => setOpen(false)} />
        ))}
        <button
          onClick={() => setOpen(!open)}
          data-tour="more"
          aria-expanded={open}
          className={cn(
            "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-md py-1.5 text-[11px] leading-tight text-muted-foreground",
            (open || inMore) && "font-semibold text-primary",
          )}
        >
          <EllipsisIcon className="size-[26px]" strokeWidth={1.7} aria-hidden />
          Ще
        </button>
      </div>
    </nav>
  );
});
