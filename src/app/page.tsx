import { Check } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { HeroArt } from "@/components/home/hero-art";
import { Button } from "@/components/ui/button";
import { getViewer } from "@/features/identity/server/viewer";
import { EnvValidationError } from "@/lib/env/schema";

const AVAILABLE = [
  "Criar conta com verificação de e-mail",
  "Perfil com controle de privacidade, GitHub e projetos concluídos",
  "Publicar projetos (com revisão da moderação) e receber propostas",
  "Assistente de IA que transforma uma ideia em rascunho de projeto",
  "Contratação individual e de equipes, com registro das condições",
  "Equipes e convites",
  "Chat privado e comentários nos projetos",
  "Avaliações entre contratante e desenvolvedor",
  "Missões, XP, níveis, medalhas e desafios",
  "Denúncias e moderação",
];

const COMING_SOON = ["Conquistas e medalhas como recompensa de desafios"];

// A real sequence: each step happens after the previous one.
const STEPS = [
  { title: "O projeto é publicado", text: "Quem contrata descreve o que precisa. A moderação revisa antes de ele aparecer na lista." },
  { title: "Chegam as propostas", text: "Desenvolvedores e equipes contam como podem ajudar e em quanto tempo entregam." },
  { title: "A contratação é registrada", text: "Ao aceitar uma proposta, as condições ficam guardadas e não mudam depois." },
  { title: "As duas partes confirmam a entrega", text: "O projeto só conta como concluído quando contratante e desenvolvedor confirmam." },
  { title: "Cada lado avalia o outro", text: "A avaliação só aparece quando as duas existem, para ninguém avaliar por retaliação." },
];

const PRINCIPLES = [
  {
    title: "Sem promessa de emprego ou renda",
    text: "A Nova abre caminhos de oportunidade para quem está começando, mas não garante contratação nem ganhos.",
    tone: "bg-brand-purple",
  },
  {
    title: "Sem pagamentos na plataforma",
    text: "No lançamento a Nova não processa pagamentos. Qualquer acordo financeiro acontece entre as partes.",
    tone: "bg-brand-blue",
  },
  {
    title: "Gratuita no lançamento",
    text: "Criar conta e usar a plataforma não tem custo durante o lançamento.",
    tone: "bg-lime",
  },
];

// The same fields a real project has in Nova. It is an example: nothing here is a real vacancy.
const EXAMPLE_BRIEF = [
  { label: "Remuneração", value: "R$ 1.500,00 a R$ 3.000,00" },
  { label: "Vagas", value: "2" },
  { label: "Pagamento", value: "Combinado entre as partes" },
  { label: "Revisão", value: "Aprovado pela moderação" },
];

/** Signed in: send to their area instead of offering to sign up or sign in again. */
async function HeroCta() {
  let viewer = null;
  try {
    viewer = await getViewer();
  } catch (error) {
    if (!(error instanceof EnvValidationError)) throw error;
  }

  if (!viewer) {
    return (
      <>
        <Button asChild size="lg" variant="bold">
          <Link href="/cadastro">Criar conta</Link>
        </Button>
        <Button asChild size="lg" variant="bold-outline">
          <Link href="/entrar">Entrar</Link>
        </Button>
      </>
    );
  }

  return (
    <Button asChild size="lg" variant="bold">
      <Link href={viewer.role === "client" ? "/meus-projetos" : "/projetos"}>Ir para meus projetos</Link>
    </Button>
  );
}

export default function HomePage() {
  return (
    <main id="conteudo" className="flex-1">
      {/* Hero (vitrine register): ink borders, hard shadows, the key word highlighted. */}
      <section className="relative overflow-hidden border-b-2 border-ink bg-cream">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="grid gap-6">
            <h1 className="text-5xl leading-[0.98] sm:text-6xl lg:text-7xl">
              Seu talento merece uma <span className="marker">oportunidade.</span>
            </h1>
            <p className="max-w-xl text-lg text-foreground">
              A Nova conecta jovens talentos de tecnologia a projetos e equipes de verdade. Para quem
              está começando, para quem já tem experiência e para quem precisa desenvolver um produto
              digital.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Suspense
                fallback={
                  <Button size="lg" variant="bold" disabled aria-busy="true">
                    Carregando…
                  </Button>
                }
              >
                <HeroCta />
              </Suspense>
            </div>
            <p className="text-sm text-muted-foreground">Gratuita no lançamento. Cadastro para maiores de 18 anos.</p>
          </div>
          <HeroArt />
        </div>
      </section>

      {/* An example project with the same fields a real one has. Clearly labelled: it is not a vacancy. */}
      <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6" aria-labelledby="exemplo-projeto">
        <div className="grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="grid content-start gap-3">
            <h2 id="exemplo-projeto" className="text-3xl sm:text-5xl">
              Como um projeto aparece
            </h2>
            <p className="max-w-sm text-muted-foreground">
              Os mesmos campos de um projeto de verdade: quanto paga, quantas vagas e como o pagamento é combinado.
            </p>
          </div>
          <article aria-labelledby="exemplo" className="brief-rise grid gap-5 panel border-t-2 border-t-primary p-6 sm:p-7">
            <p className="text-sm text-muted-foreground">Exemplo de projeto. Não é uma vaga real.</p>
            <h3 id="exemplo" className="text-2xl leading-tight">
              Sistema de controle de estoque para loja
            </h3>
            <p className="text-muted-foreground">
              Preciso de um sistema web para controlar a entrada e a saída de produtos, com relatórios simples.
            </p>
            <dl className="grid">
              {EXAMPLE_BRIEF.map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4 border-t border-border py-3">
                  <dt className="text-sm text-muted-foreground">{row.label}</dt>
                  <dd className="figures text-right font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
          </article>
        </div>
      </section>

      {/* How it works: a real sequence, so numbered. */}
      <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6" aria-labelledby="como-funciona">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="grid content-start gap-3">
            <h2 id="como-funciona" className="text-3xl sm:text-5xl">
              Do projeto à avaliação
            </h2>
            <p className="max-w-sm text-muted-foreground">
              Cada etapa deixa um registro que protege as duas partes.
            </p>
          </div>
          <ol className="grid gap-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="grid grid-cols-[3rem_1fr] items-start gap-4 rounded-xl border border-border bg-card p-4">
                <span
                  aria-hidden="true"
                  className="sticker-sm grid size-12 place-items-center rounded-full bg-lime font-heading text-xl font-bold text-lime-foreground"
                >
                  {index + 1}
                </span>
                <div className="grid gap-1">
                  <h3 className="text-xl">{step.title}</h3>
                  <p className="max-w-prose text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Audience: two paths, side by side. */}
      <section className="border-y-2 border-ink bg-cream" aria-labelledby="para-quem">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-16 sm:px-6 md:grid-cols-2">
          <h2 id="para-quem" className="sr-only">
            Para quem é a Nova
          </h2>
          <div className="sticker grid content-start gap-4 rounded-[1.5rem] bg-brand-purple p-8 text-white">
            <h3 className="text-3xl">Para quem desenvolve</h3>
            <p className="max-w-md">
              Iniciantes e experientes. Mostre suas habilidades, construa reputação com entregas e
              avaliações reais e encontre projetos e equipes.
            </p>
            <Button asChild variant="bold-outline" className="justify-self-start">
              <Link href="/cadastro">Criar conta de desenvolvedor</Link>
            </Button>
          </div>
          <div className="sticker grid content-start gap-4 rounded-[1.5rem] bg-lime p-8 text-lime-foreground">
            <h3 className="text-3xl">Para quem contrata</h3>
            <p className="max-w-md">
              Pessoas empreendedoras e empresas. Descreva a ideia sozinho ou com o assistente e
              encontre profissionais e equipes para tirá-la do papel.
            </p>
            <Button asChild variant="bold" className="justify-self-start">
              <Link href="/cadastro">Criar conta de contratante</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Status: honest about what exists today. */}
      <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6" aria-labelledby="estado-atual">
        <div className="grid gap-12 md:grid-cols-[1.3fr_0.7fr]">
          <div className="grid content-start gap-3">
            <h2 id="estado-atual" className="text-3xl sm:text-5xl">
              O que já está disponível
            </h2>
            <p className="text-muted-foreground">A Nova está em desenvolvimento. Este é o ponto em que estamos.</p>
            <ul className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {AVAILABLE.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 border-ink bg-lime text-ink">
                    <Check className="size-3.5" strokeWidth={3} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid content-start gap-3 self-start rounded-xl border-2 border-dashed border-ink p-6">
            <h2 className="text-3xl">Em breve</h2>
            <p className="text-muted-foreground">Faz parte do produto e ainda está sendo construído.</p>
            <ul className="mt-2 grid gap-3">
              {COMING_SOON.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 size-2.5 shrink-0 rounded-full border-2 border-ink" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Principles */}
      <section className="border-t border-border" aria-labelledby="principios">
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <h2 id="principios" className="text-2xl sm:text-3xl">
            O que você precisa saber
          </h2>
          <ul className="mt-8 grid gap-6 md:grid-cols-3">
            {PRINCIPLES.map((principle) => (
              <li key={principle.title} className="grid content-start gap-3 rounded-xl border-2 border-ink bg-card p-6">
                <span aria-hidden="true" className={`size-4 rounded-full border-2 border-ink ${principle.tone}`} />
                <h3 className="text-lg">{principle.title}</h3>
                <p className="text-muted-foreground">{principle.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Final call to action */}
      <section className="border-t-2 border-ink bg-brand-purple text-white">
        <div className="mx-auto grid w-full max-w-6xl justify-items-start gap-4 px-4 py-16 sm:px-6">
          <h2 className="text-3xl sm:text-5xl">Comece pelo seu perfil</h2>
          <p className="max-w-xl">
            Crie sua conta, escolha como vai usar a Nova e monte seu perfil. O resto acontece a partir dele.
          </p>
          <Button asChild size="lg" variant="highlight">
            <Link href="/cadastro">Criar conta</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
