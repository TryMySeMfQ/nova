import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Termos de uso" };

export default function TermsPage() {
  return (
    <PageShell title="Termos de uso" width="wide">
      <Alert role="note">
        <AlertTitle>Versão provisória</AlertTitle>
        <AlertDescription>
          Este texto é um marcador. Ele não tem validade jurídica e será substituído por termos
          revisados por profissionais de direito antes da abertura pública do beta.
        </AlertDescription>
      </Alert>
      <section className="grid gap-3">
        <h2 className="text-lg font-medium">O que os termos definitivos vão tratar</h2>
        <ul className="list-disc space-y-1 pl-6 text-muted-foreground">
          <li>Quem pode usar a Nova: maiores de 18 anos.</li>
          <li>O papel da Nova: conectar pessoas, sem ser parte dos acordos entre elas.</li>
          <li>Pagamentos: a Nova não processa pagamentos no lançamento.</li>
          <li>Conteúdo e conduta, denúncias e moderação.</li>
          <li>Suspensão e encerramento de contas.</li>
        </ul>
      </section>
    </PageShell>
  );
}
