import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>Nova: seu talento merece uma oportunidade. Beta em desenvolvimento.</p>
        <nav aria-label="Rodapé">
          <ul className="flex gap-4">
            <li>
              <Link className="underline-offset-4 hover:underline" href="/termos">
                Termos de uso
              </Link>
            </li>
            <li>
              <Link className="underline-offset-4 hover:underline" href="/privacidade">
                Privacidade
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
