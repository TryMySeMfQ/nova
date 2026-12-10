"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import type { NavItem } from "./nav-config";

/** Navigation for screens without the sidebar. */
export function MobileNav({ items }: { items: readonly NavItem[] }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="rounded-lg p-2 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden">
        <Menu aria-hidden="true" className="size-5" />
        <span className="sr-only">Abrir menu de navegação</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-60 rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
        >
          {items.map((item) => (
            <DropdownMenu.Item
              key={item.href}
              asChild
              className="flex cursor-pointer items-center rounded-lg px-3 py-2 text-sm outline-none select-none data-[highlighted]:bg-muted"
            >
              <Link href={item.href}>{item.label}</Link>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
