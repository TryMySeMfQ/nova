/**
 * What a developer can pick for their avatar. The database decides what is unlocked
 * (`my_avatar_unlocks`); this only names things and says how to unlock them.
 */
export type AvatarColor = { code: string; label: string; gradient: string; unlock: string | null };
export type AvatarFrame = { code: string; label: string; level: number };

export const AVATAR_COLORS: readonly AvatarColor[] = [
  { code: "aurora", label: "Aurora", gradient: "linear-gradient(135deg, #7657f6, #3995ff)", unlock: null },
  { code: "mar", label: "Mar", gradient: "linear-gradient(135deg, #3995ff, #32c98a)", unlock: null },
  { code: "brasa", label: "Brasa", gradient: "linear-gradient(135deg, #f97316, #ef4444)", unlock: "Ganhe a medalha “Contratado(a)”" },
  { code: "mata", label: "Mata", gradient: "linear-gradient(135deg, #32c98a, #15803d)", unlock: "Ganhe a medalha “Primeira entrega”" },
  { code: "ouro", label: "Ouro", gradient: "linear-gradient(135deg, #facc15, #d97706)", unlock: "Ganhe a medalha “Cinco estrelas”" },
];

export const AVATAR_FRAMES: readonly AvatarFrame[] = [
  { code: "anel", label: "Anel", level: 2 },
  { code: "duplo", label: "Duplo", level: 3 },
  { code: "brilho", label: "Brilho", level: 4 },
  { code: "coroa", label: "Coroa", level: 5 },
];

export type AvatarUnlocks = { colors: string[]; frames: string[] };

/** The next frame to work towards, for the progress page. */
export const nextFrameFor = (unlocked: string[]) => AVATAR_FRAMES.find((frame) => !unlocked.includes(frame.code));
