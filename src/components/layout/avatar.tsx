import { AVATAR_COLORS } from "@/features/gamification/avatar-options";

const PALETTE = ["var(--primary)", "var(--info)", "var(--success)"] as const;
const GOLD = "#facc15";

// Rings are drawn with box-shadow so they never change the size of the avatar.
const FRAMES: Record<string, string> = {
  anel: "0 0 0 2px var(--background), 0 0 0 4px var(--primary)",
  duplo: "0 0 0 2px var(--background), 0 0 0 4px var(--primary), 0 0 0 6px var(--background), 0 0 0 8px var(--info)",
  brilho: "0 0 0 2px var(--background), 0 0 0 4px var(--success), 0 0 22px 4px color-mix(in oklab, var(--success) 65%, transparent)",
  coroa: `0 0 0 2px var(--background), 0 0 0 4px ${GOLD}, 0 0 18px 3px color-mix(in oklab, ${GOLD} 45%, transparent)`,
};

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

type AvatarProps = { name: string; color?: string | null; frame?: string | null; imageUrl?: string | null; className?: string };

/**
 * Initials on a gradient, or the developer's photo when a moderator approved one (D-96, D-97). A developer
 * can choose the color and a frame they unlocked; without a choice the color comes from the name, so the
 * same person always looks the same.
 */
export function Avatar({ name, color, frame, imageUrl, className = "size-20 text-3xl" }: AvatarProps) {
  const seed = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const chosen = AVATAR_COLORS.find((option) => option.code === color)?.gradient;
  // Ink on the gold gradient: white on yellow is unreadable.
  const labelTone = color === "ouro" ? "text-ink" : "text-white";
  const fallback = `linear-gradient(135deg, ${PALETTE[seed % PALETTE.length]}, ${PALETTE[(seed + 1) % PALETTE.length]})`;

  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center rounded-full font-heading font-semibold ${labelTone} ${className}`}
      style={{ background: chosen ?? fallback, boxShadow: frame ? FRAMES[frame] : undefined }}
    >
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL; decorative, the name is next to it.
        <img src={imageUrl} alt="" className="size-full rounded-full object-cover" />
      ) : (
        initialsOf(name)
      )}
      {frame === "coroa" ? (
        <span className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full text-[0.7rem] text-black" style={{ background: GOLD }}>
          ★
        </span>
      ) : null}
    </span>
  );
}
