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
    { href: "/painel", label: "Painel" },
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

// Staff's job here is moderation, not the marketplace: the sidebar shows only that, not the
// developer/client items of the account underneath (D-14: the staff role is separate from it).
const STAFF_ITEMS: readonly NavItem[] = [
  { href: "/moderacao", label: "Moderação" },
  { href: "/moderacao/denuncias", label: "Denúncias" },
  { href: "/moderacao/medidas", label: "Medidas" },
  { href: "/moderacao/imagens", label: "Imagens" },
];
const ADMIN_ITEMS: readonly NavItem[] = [
  { href: "/admin/equipe", label: "Equipe de staff" },
  { href: "/admin/auditoria", label: "Auditoria" },
  { href: "/admin/gamificacao", label: "Gamificação" },
];

/** Only routes that exist and work: nothing here is a placeholder. */
export function getNavItems(role: AccountRole, staffRole: StaffRole | null): NavItem[] {
  if (staffRole) return [...STAFF_ITEMS, ...(staffRole === "administrator" ? ADMIN_ITEMS : [])];
  return [...BY_ROLE[role], ...COMMON];
}

/** A link is active on its own path and below it. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
