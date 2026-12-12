"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { isActivePath, type NavItem } from "./nav-config";
import type { NavBadges } from "./nav-badges";

/** Vertical list of links for the sidebar; marks the current page. */
export function NavLinks({ items, badges }: { items: readonly NavItem[]; badges?: NavBadges }) {
  const pathname = usePathname();
  return (
    <ul className="grid gap-1">
      {items.map((item) => {
        const active = isActivePath(pathname, item.href);
        const count = badges?.[item.href];
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 ${
                active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              }`}
            >
              {item.label}
              {count ? <Badge>{count}</Badge> : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
