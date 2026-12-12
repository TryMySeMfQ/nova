"use client";

import { DropdownMenu } from "radix-ui";
import { LogOut, ShieldAlert, UserRound } from "lucide-react";
import Link from "next/link";
import { Avatar } from "./avatar";

type AccountMenuProps = {
  name: string;
  color: string | null;
  frame: string | null;
  email: string | null;
  signOut: () => Promise<void>;
};

const itemClass =
  "flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none select-none data-[highlighted]:bg-muted";

/** The account entry of the header: the avatar opens the profile, progress and sign-out. */
export function AccountMenu({ name, color, frame, email, signOut }: AccountMenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="ml-1 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:ring-2 data-[state=open]:ring-primary"
      >
        <Avatar name={name} color={color} frame={frame} className="size-9 text-sm" />
        <span className="sr-only">Menu da conta de {name}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-64 rounded-lg border border-border bg-popover p-1.5 text-popover-foreground"
        >
          <div className="grid gap-0.5 px-3 py-2">
            <p className="truncate font-medium">{name}</p>
            {email ? <p className="truncate text-xs text-muted-foreground">{email}</p> : null}
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/perfil">
              <UserRound aria-hidden="true" className="size-4" />
              Meu perfil e edição
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/conta/medidas">
              <ShieldAlert aria-hidden="true" className="size-4" />
              Medidas recebidas
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <form action={signOut}>
            {/* Keep the menu open on select: closing it unmounts this form before the browser
                submits it, so the sign-out action would never run. The redirect leaves the page. */}
            <DropdownMenu.Item asChild className={itemClass} onSelect={(event) => event.preventDefault()}>
              <button type="submit" className={`${itemClass} w-full`}>
                <LogOut aria-hidden="true" className="size-4" />
                Sair
              </button>
            </DropdownMenu.Item>
          </form>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
