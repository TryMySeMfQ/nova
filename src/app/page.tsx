import Link from "next/link";
import { Button } from "@/components/ui/button";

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

// The same fields a real project has in Nova. It is an example: nothing here is a real vacancy.
const EXAMPLE_BRIEF = [
  { label: "Remuneração", value: "R$ 1.500,00 a R$ 3.000,00" },
  { label: "Vagas", value: "2" },
  { label: "Pagamento", value: "Combinado entre as partes" },
  { label: "Revisão", value: "Aprovado pela moderação" },
];

export default function HomePage() {
  return (
    <main id="conteudo" className="flex-1">
      <section className="border-b border-border">
        <div className="mx-auto grid w-full max-w-6xl gap-14 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div className="grid gap-7">
            <h1 className="max-w-3xl text-5xl leading-[0.98] font-bold sm:text-6xl lg:text-7xl">
              Seu talento merece uma oportunidade.
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">
              A Nova conecta jovens talentos de tecnologia a projetos e equipes de verdade. Para quem
              está começando, para quem já tem experiência e para quem precisa desenvolver um produto
              digital.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <Link href="/cadastro">Criar conta</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/entrar">Entrar</Link>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">Gratuita no lançamento. Cadastro para maiores de 18 anos.</p>
          </div>

          <aside aria-labelledby="exemplo" className="brief-rise grid gap-5 panel border-t-2 border-t-primary p-6 sm:p-7">
            <p className="text-sm text-muted-foreground">Exemplo de projeto. Não é uma vaga real.</p>
            <h2 id="exemplo" className="text-2xl leading-tight font-semibold">
              Sistema de controle de estoque para loja
            </h2>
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
          </aside>
        </div>
      </section>

      {/* How it works: a real sequence, so numbered. */}
      <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6" aria-labelledby="como-funciona">
        <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="grid content-start gap-3">
            <h2 id="como-funciona" className="text-3xl font-semibold sm:text-4xl">
              Do projeto à avaliação
            </h2>
            <p className="max-w-sm text-muted-foreground">
              Cada etapa deixa um registro que protege as duas partes.
            </p>
          </div>
          <ol className="grid gap-0">
            {STEPS.map((step, index) => (
              <li key={step.title} className="grid grid-cols-[3rem_1fr] gap-4 border-t border-border py-6 first:border-t-0 first:pt-0">
                <span aria-hidden="true" className="font-heading text-3xl font-semibold text-primary-text">
                  {index + 1}
                </span>
                <div className="grid gap-1">
                  <h3 className="text-xl font-medium">{step.title}</h3>
                  <p className="max-w-prose text-muted-foreground">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Audience: two paths, side by side. */}
      <section className="border-y border-border bg-card" aria-labelledby="para-quem">
        <div className="mx-auto grid w-full max-w-6xl gap-px px-4 sm:px-6 md:grid-cols-2">
          <h2 id="para-quem" className="sr-only">
            Para quem é a Nova
          </h2>
          <div className="grid content-start gap-4 py-14 md:pr-12">
            <h3 className="text-3xl font-semibold">Para quem desenvolve</h3>
            <p className="max-w-md text-muted-foreground">
              Iniciantes e experientes. Mostre suas habilidades, construa reputação com entregas e
              avaliações reais e encontre projetos e equipes.
            </p>
            <Button asChild variant="outline" className="justify-self-start">
              <Link href="/cadastro">Criar conta de desenvolvedor</Link>
            </Button>
          </div>
          <div className="grid content-start gap-4 border-border py-14 md:border-l md:pl-12">
            <h3 className="text-3xl font-semibold">Para quem contrata</h3>
            <p className="max-w-md text-muted-foreground">
              Pessoas empreendedoras e empresas. Descreva a ideia sozinho ou com o assistente e
              encontre profissionais e equipes para tirá-la do papel.
            </p>
            <Button asChild variant="outline" className="justify-self-start">
              <Link href="/cadastro">Criar conta de contratante</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Status: honest about what exists today. */}
      <section className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6" aria-labelledby="estado-atual">
        <div className="grid gap-12 md:grid-cols-[1.3fr_0.7fr]">
          <div className="grid content-start gap-3">
            <h2 id="estado-atual" className="text-3xl font-semibold sm:text-4xl">
              O que já está disponível
            </h2>
            <p className="text-muted-foreground">A Nova está em desenvolvimento. Este é o ponto em que estamos.</p>
            <ul className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {AVAILABLE.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-success" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid content-start gap-3">
            <h2 className="text-3xl font-semibold sm:text-4xl">Em breve</h2>
            <p className="text-muted-foreground">Faz parte do produto e ainda está sendo construído.</p>
            <ul className="mt-3 grid gap-3">
              {COMING_SOON.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full border border-input" />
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
          <h2 id="principios" className="text-2xl font-semibold">
            O que você precisa saber
          </h2>
          <ul className="mt-8 grid gap-10 md:grid-cols-3">
            {PRINCIPLES.map((principle) => (
              <li key={principle.title} className="grid content-start gap-2 border-t-2 border-primary pt-4">
                <h3 className="text-lg font-medium">{principle.title}</h3>
                <p className="text-muted-foreground">{principle.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Final call to action */}
      <section className="border-t border-border bg-card">
        <div className="mx-auto grid w-full max-w-6xl justify-items-start gap-4 px-4 py-16 sm:px-6">
          <h2 className="text-3xl font-semibold sm:text-4xl">Comece pelo seu perfil</h2>
          <p className="max-w-xl text-muted-foreground">
            Crie sua conta, escolha como vai usar a Nova e monte seu perfil. O resto acontece a partir dele.
          </p>
          <Button asChild size="lg">
            <Link href="/cadastro">Criar conta</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
