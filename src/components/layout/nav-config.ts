import type { AccountRole } from "@/features/identity/constants";
import type { StaffRole } from "@/features/identity/server/viewer";

export type NavItem = { href: string; label: string };

const COMMON: readonly NavItem[] = [
  { href: "/contratacoes", label: "Contratações" },
  { href: "/conversas", label: "Conversas" },
  { href: "/desenvolvedores", label: "Desenvolvedores" },
];

const BY_ROLE: Record<AccountRole, readonly NavItem[]> = {
  developer: [
    { href: "/projetos", label: "Projetos" },
    { href: "/minhas-propostas", label: "Minhas propostas" },
    { href: "/convites", label: "Convites" },
    { href: "/equipes", label: "Equipes" },
    { href: "/progresso", label: "Progresso" },
  ],
  client: [
    { href: "/meus-projetos", label: "Meus projetos" },
    { href: "/equipes/explorar", label: "Equipes" },
    { href: "/favoritos", label: "Favoritos" },
  ],
};

/** Only routes that exist and work: nothing here is a placeholder. */
export function getNavItems(role: AccountRole, staffRole: StaffRole | null): NavItem[] {
  return [...BY_ROLE[role], ...COMMON, ...(staffRole ? [{ href: "/moderacao", label: "Moderação" }] : [])];
}

/** A link is active on its own path and below it. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
