import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const AVAILABLE = [
  "Criar conta com verificação de e-mail",
  "Perfil com controle de privacidade",
  "Publicar projetos (com revisão da moderação) e receber propostas",
  "Contratação individual e de equipes, com registro das condições",
  "Equipes e convites",
  "Chat privado e comentários nos projetos",
  "Denúncias e moderação",
  "Avaliações entre contratante e desenvolvedor",
];

const COMING_SOON = [
  "Conquistas, desafios e missões",
];

const PRINCIPLES = [
  {
    title: "Sem promessa de emprego ou renda",
    text: "A Nova abre caminhos de oportunidade para quem está começando, mas não garante contratação nem ganhos.",
  },
  {
    title: "Sem pagamentos na plataforma",
    text: "No lançamento a Nova não processa pagamentos. Qualquer acordo financeiro acontece entre as partes.",
  },
  {
    title: "Gratuita no lançamento",
    text: "Criar conta e usar a plataforma não tem custo durante o lançamento.",
  },
];

export default function HomePage() {
  return (
    <main id="conteudo" className="flex-1">
      {/* Hero */}
      <section className="relative isolate overflow-hidden border-b border-border">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(55%_60%_at_80%_10%,color-mix(in_oklab,var(--primary)_32%,transparent),transparent),radial-gradient(40%_45%_at_95%_90%,color-mix(in_oklab,var(--info)_18%,transparent),transparent)]"
        />
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="grid gap-6">
            <p className="text-sm font-medium tracking-wide text-primary-text uppercase">
              Plataforma brasileira para talentos de tecnologia
            </p>
            <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight sm:text-5xl lg:text-6xl">
              Seu talento merece uma oportunidade.
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              A Nova conecta jovens talentos de tecnologia a oportunidades, projetos e equipes.
              Para quem está começando e para quem já tem experiência, e para pessoas e empresas
              que precisam desenvolver produtos digitais.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/cadastro">Criar conta</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/entrar">Entrar</Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Gratuita no lançamento. Cadastro para maiores de 18 anos.
            </p>
          </div>

          {/* Decorative only: no data, no fake profiles. */}
          <div aria-hidden="true" className="relative mx-auto hidden aspect-square w-full max-w-sm lg:block">
            <div className="absolute inset-0 rounded-full border border-border" />
            <div className="absolute inset-[14%] rounded-full border border-border" />
            <div className="absolute inset-[28%] rounded-full border border-border" />
            <div className="absolute inset-[42%] rounded-full bg-primary shadow-[0_0_80px_color-mix(in_oklab,var(--primary)_60%,transparent)]" />
            <div className="absolute top-[8%] left-[52%] size-3 rounded-full bg-info" />
            <div className="absolute top-[64%] left-[6%] size-2.5 rounded-full bg-success" />
            <div className="absolute top-[78%] left-[78%] size-3.5 rounded-full bg-primary-text" />
          </div>
        </div>
      </section>

      {/* Audience */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="para-quem">
        <h2 id="para-quem" className="text-2xl font-semibold tracking-tight">
          Para quem é a Nova
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Desenvolvedores</CardTitle>
              <CardDescription>Iniciantes e experientes</CardDescription>
            </CardHeader>
            <CardContent className="text-muted-foreground">
              Mostre suas habilidades, construa reputação a partir de evidências e entregas e
              encontre projetos e equipes.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Contratantes</CardTitle>
              <CardDescription>Pessoas empreendedoras e empresas</CardDescription>
            </CardHeader>
            <CardContent className="text-muted-foreground">
              Tem uma ideia ou uma necessidade digital? Encontre profissionais e equipes para
              tirá-la do papel.
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Status: honest about what exists today */}
      <section
        className="border-y border-border bg-card"
        aria-labelledby="estado-atual"
      >
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-2">
          <div className="grid content-start gap-3">
            <h2 id="estado-atual" className="text-2xl font-semibold tracking-tight">
              O que já está disponível
            </h2>
            <p className="text-muted-foreground">
              A Nova está em desenvolvimento. Este é o ponto em que estamos.
            </p>
            <ul className="mt-2 grid gap-3">
              {AVAILABLE.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-0.5 shrink-0 rounded-full bg-success px-2.5 py-0.5 text-xs font-medium text-success-foreground">
                    Disponível
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid content-start gap-3">
            <h2 className="text-2xl font-semibold tracking-tight">Em breve</h2>
            <p className="text-muted-foreground">
              Estas funcionalidades fazem parte do produto e ainda estão sendo construídas.
            </p>
            <ul className="mt-2 grid gap-3">
              {COMING_SOON.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span className="mt-0.5 shrink-0 rounded-full border border-input px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                    Em breve
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Principles */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="principios">
        <h2 id="principios" className="text-2xl font-semibold tracking-tight">
          O que você precisa saber
        </h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {PRINCIPLES.map((principle) => (
            <li key={principle.title} className="rounded-xl border border-border p-5">
              <h3 className="font-medium">{principle.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{principle.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Final call to action */}
      <section className="border-t border-border">
        <div className="mx-auto grid w-full max-w-6xl justify-items-start gap-4 px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">Comece pelo seu perfil</h2>
          <p className="max-w-xl text-muted-foreground">
            Crie sua conta, escolha como vai usar a Nova e monte seu perfil enquanto o restante da
            plataforma é construído.
          </p>
          <Button asChild size="lg">
            <Link href="/cadastro">Criar conta</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
