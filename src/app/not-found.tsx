import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <PageShell
      title="Página não encontrada"
      description="O endereço pode ter mudado, ou o conteúdo não está disponível para você."
    >
      <Button asChild className="justify-self-start">
        <Link href="/">Voltar para o início</Link>
      </Button>
    </PageShell>
  );
}
