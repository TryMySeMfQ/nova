import Link from "next/link";
import { NovaMark } from "./nova-mark";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-card/40">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-3">
          <NovaMark className="size-6 shrink-0" />
          <p>Nova: seu talento merece uma oportunidade. Beta em desenvolvimento.</p>
        </div>
        <nav aria-label="Rodapé">
          <ul className="flex gap-5">
            <li>
              <Link className="underline-offset-4 hover:text-foreground hover:underline" href="/termos">
                Termos de uso
              </Link>
            </li>
            <li>
              <Link className="underline-offset-4 hover:text-foreground hover:underline" href="/privacidade">
                Privacidade
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
