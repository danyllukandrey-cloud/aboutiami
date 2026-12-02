"use client";

import { observer } from "mobx-react-lite";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConicalIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/stores/StoreProvider";
import { COMPANION, SETTINGS, navGroups, type NavItem } from "./nav";

function NavLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = pathname.startsWith(item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      data-tour={item.href.slice(1)}
      aria-current={active ? "page" : undefined}
      className={cn(
        "my-0.5 flex h-11 items-center gap-3 rounded-md px-3 text-[15px] font-medium text-muted-foreground hover:bg-secondary",
        active && "bg-secondary font-semibold text-primary shadow-[inset_3px_0_0_var(--primary)]",
      )}
    >
      <Icon className="size-[22px] shrink-0" strokeWidth={1.8} aria-hidden />
      {item.label}
    </Link>
  );
}

/** The Demo tab: switches the whole app to the sample sandbox and back. */
const DemoTab = observer(function DemoTab() {
  const store = useStore();
  return (
    <button
      onClick={() => store.setDemo(!store.demo)}
      aria-pressed={store.demo}
      className={cn(
        "my-0.5 flex h-11 w-full items-center gap-3 rounded-md px-3 text-[15px] font-medium text-muted-foreground hover:bg-secondary",
        store.demo && "bg-signal-soft font-semibold text-foreground",
      )}
    >
      <FlaskConicalIcon className="size-[22px] shrink-0" strokeWidth={1.8} aria-hidden />
      {store.demo ? "Вийти з демо" : "Демо"}
    </button>
  );
});

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside
      aria-label="Розділи застосунку"
      className="hidden min-h-0 flex-col overflow-auto border-r bg-shell px-4 pt-7 pb-5 lg:flex"
    >
      <div className="mb-7 ml-3 text-2xl font-semibold tracking-tighter">AboutIAmI</div>
      <nav className="flex-1">
        {navGroups.map((group, i) => (
          <div key={i} className="border-b py-2.5 first:pt-0 last:border-b-0">
            {group.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} />
            ))}
          </div>
        ))}
      </nav>
      <div>
        <DemoTab />
        <NavLink item={COMPANION} pathname={pathname} />
        <NavLink item={SETTINGS} pathname={pathname} />
      </div>
    </aside>
  );
}
