/**
 * The hero picture (direction C): the three things Nova joins, as stickers on an orbit.
 * Decoration only (aria-hidden): it carries no data, so there is nothing to invent or to keep current.
 * Pure markup, no script: it costs nothing to load and never needs a reduced-motion fallback.
 */
export function HeroArt({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`relative mx-auto aspect-[5/4] w-full max-w-md ${className ?? ""}`}>
      <svg viewBox="0 0 400 320" className="absolute inset-0 size-full">
        <ellipse cx="200" cy="160" rx="188" ry="74" transform="rotate(-22 200 160)" fill="none" stroke="var(--ink)" strokeWidth="3" />
        <circle cx="352" cy="82" r="11" fill="var(--brand-blue)" stroke="var(--ink)" strokeWidth="3" />
        <circle cx="48" cy="238" r="9" fill="var(--brand-green)" stroke="var(--ink)" strokeWidth="3" />
      </svg>

      <div className="sticker absolute top-[6%] left-[0%] w-[54%] -rotate-6 rounded-[1.25rem] bg-brand-purple p-4 text-white">
        <p className="font-heading text-lg leading-tight font-bold sm:text-xl">Desenvolvedores</p>
        <p className="mt-1 text-sm">mostram o que sabem</p>
      </div>
      <div className="sticker absolute right-[2%] bottom-[8%] w-[46%] rotate-3 rounded-[1.25rem] bg-brand-blue p-4 text-ink">
        <p className="font-heading text-xl leading-tight font-bold">Projetos</p>
        <p className="mt-1 text-sm">publicados com revisão</p>
      </div>
      <div className="sticker absolute top-[24%] right-[8%] grid size-24 rotate-6 place-items-center rounded-full bg-lime text-lime-foreground">
        <p className="font-heading text-lg font-bold">Equipes</p>
      </div>
    </div>
  );
}
