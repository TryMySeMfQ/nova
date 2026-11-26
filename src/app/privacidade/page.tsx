import type { Metadata } from "next";
import { PageShell } from "@/components/layout/page-shell";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Política de privacidade" };

export default function PrivacyPage() {
  return (
    <PageShell title="Política de privacidade" width="wide">
      <Alert role="note">
        <AlertTitle>Versão provisória</AlertTitle>
        <AlertDescription>
          Este texto é um marcador. Ele não tem validade jurídica e será substituído por uma
          política revisada (incluindo a análise da LGPD) antes da abertura pública do beta.
        </AlertDescription>
      </Alert>
      <section className="grid gap-3">
        <h2 className="text-lg font-medium">Dados que a Nova coleta hoje</h2>
        <ul className="list-disc space-y-1 pl-6 text-muted-foreground">
          <li>E-mail e senha, para autenticação (a senha nunca é armazenada em texto).</li>
          <li>Nome de exibição e bio, que você escreve no seu perfil.</li>
          <li>Tipo de conta escolhido no cadastro.</li>
          <li>
            Data e versão do aceite dos termos e da declaração de ter 18 anos ou mais. A
            declaração é feita por você e não comprova a idade.
          </li>
        </ul>
      </section>
      <section className="grid gap-3">
        <h2 className="text-lg font-medium">O que ainda será definido</h2>
        <ul className="list-disc space-y-1 pl-6 text-muted-foreground">
          <li>Finalidades, bases legais e prazos de retenção.</li>
          <li>Como exercer seus direitos de acesso, correção e exclusão.</li>
          <li>Compartilhamento com provedores de infraestrutura e de e-mail.</li>
        </ul>
      </section>
    </PageShell>
  );
}
