import {
  Award,
  Handshake,
  Layers,
  Medal,
  PackageCheck,
  Send,
  Star,
  Trophy,
  UserCheck,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

/** Level names, in order. The thresholds live in the database (`gamification_thresholds`). */
export const LEVEL_NAMES = ["Iniciante", "Explorador", "Construtor", "Colaborador", "Especialista", "Referência"] as const;

export const levelName = (level: number) => LEVEL_NAMES[Math.min(Math.max(level, 1), LEVEL_NAMES.length) - 1];

const BADGE_ICONS: Record<string, LucideIcon> = {
  "user-check": UserCheck,
  send: Send,
  handshake: Handshake,
  "package-check": PackageCheck,
  layers: Layers,
  trophy: Trophy,
  star: Star,
  award: Award,
  users: Users,
  "users-round": UsersRound,
};

export const iconFor = (name: string): LucideIcon => BADGE_ICONS[name] ?? Medal;

/** Guided first steps (D-68). A mission is done when its badge is earned. */
export const MISSIONS = [
  { badge: "profile_complete", title: "Complete seu perfil", hint: "Escreva uma bio com 20 ou mais caracteres e mantenha o perfil público.", href: "/perfil" },
  { badge: "first_proposal", title: "Envie sua primeira proposta", hint: "Escolha um projeto e conte como você pode ajudar.", href: "/projetos" },
  { badge: "first_hire", title: "Seja contratado(a)", hint: "Uma proposta sua precisa ser aceita por um contratante.", href: "/minhas-propostas" },
  { badge: "first_delivery", title: "Conclua sua primeira entrega", hint: "Contratante e você confirmam a conclusão.", href: "/contratacoes" },
  { badge: "first_five_star", title: "Receba sua primeira avaliação 5 estrelas", hint: "Entregue bem e avalie a outra parte: a avaliação é publicada quando as duas existem.", href: "/contratacoes" },
] as const;

export const CONDITION_LABEL = {
  contracts_completed: "Contratações concluídas",
  ratings_received_high: "Avaliações 4 ou 5 recebidas",
  proposals_accepted: "Propostas aceitas",
} as const;

export type ConditionKind = keyof typeof CONDITION_LABEL;
export const CONDITION_KINDS = Object.keys(CONDITION_LABEL) as [ConditionKind, ...ConditionKind[]];

/** Form dates are typed in Brazil time (UTC-3, no daylight saving since 2019). */
export const BRAZIL_TIME_ZONE = "America/Sao_Paulo";
