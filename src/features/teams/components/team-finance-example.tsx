import { Badge } from "@/components/ui/badge";

/**
 * Illustrative finance page of a team (issue #11, spec section 2.9). D-95: finance and payments are
 * NOT implemented; this is at most ONE example page, clearly labelled "Exemplo", with no data in the
 * database and no simulated transaction. So this component takes no props, reads nothing, and renders
 * no form, button or link that could look like paying or receiving money. Every number below is made up.
 */

const EXAMPLE_TOTAL = 12_000;
const EXAMPLE_SPLIT = [
  { name: "Integrante A", role: "Back-end", share: 40, status: "Divisão aceita" },
  { name: "Integrante B", role: "Front-end", share: 35, status: "Divisão aceita" },
  { name: "Integrante C", role: "Design", share: 25, status: "Aguardando aceite" },
] as const;

const EXAMPLE_PENDING = [
  "Integrante C ainda não aceitou a divisão acordada.",
  "Contratante ainda não confirmou a conclusão da etapa 2.",
] as const;

const EXAMPLE_HISTORY = [
  { label: "Etapa 1 — entrega do protótipo", amount: 4_000, status: "Registrado como combinado" },
  { label: "Etapa 2 — entrega do módulo principal", amount: 5_000, status: "Aguardando confirmação" },
  { label: "Etapa 3 — entrega final", amount: 3_000, status: "Ainda não iniciada" },
] as const;

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function TeamFinanceExample() {
  return (
    <div className="grid gap-8">
      <div role="note" className="grid gap-2 panel border-primary/40 p-5">
        <p className="flex flex-wrap items-center gap-2 font-semibold">
          <Badge>Exemplo</Badge>
          Esta página é só uma ilustração.
        </p>
        <p className="text-sm text-muted-foreground">
          Nomes, valores e datas são inventados e nada aqui vem da sua equipe nem é salvo. A Nova não processa pagamentos: o
          acordo financeiro de cada projeto é feito fora da plataforma. O financeiro de verdade ainda depende de decisões
          que não foram tomadas e, por isso, não existe nenhum botão para pagar, receber ou registrar valores.
        </p>
      </div>

      <section className="grid gap-3" aria-labelledby="valor-contratado">
        <h2 id="valor-contratado" className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          Valor contratado por projeto <Badge variant="outline">Exemplo</Badge>
        </h2>
        <div className="overflow-x-auto panel">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Exemplo de valor contratado por projeto</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="p-4 font-medium">
                  Projeto
                </th>
                <th scope="col" className="p-4 font-medium">
                  Situação
                </th>
                <th scope="col" className="p-4 text-right font-medium">
                  Valor combinado
                </th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-border">
                <th scope="row" className="p-4 font-medium">
                  Projeto de exemplo
                </th>
                <td className="p-4">Em andamento</td>
                <td className="p-4 text-right tabular-nums">{money.format(EXAMPLE_TOTAL)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-3" aria-labelledby="divisao">
        <h2 id="divisao" className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          Valor previsto por integrante e divisão acordada <Badge variant="outline">Exemplo</Badge>
        </h2>
        <div className="overflow-x-auto panel">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Exemplo de divisão do valor entre os integrantes</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="p-4 font-medium">
                  Integrante
                </th>
                <th scope="col" className="p-4 font-medium">
                  Função
                </th>
                <th scope="col" className="p-4 text-right font-medium">
                  Divisão
                </th>
                <th scope="col" className="p-4 text-right font-medium">
                  Valor previsto
                </th>
                <th scope="col" className="p-4 font-medium">
                  Situação
                </th>
              </tr>
            </thead>
            <tbody>
              {EXAMPLE_SPLIT.map((row) => (
                <tr key={row.name} className="border-t border-border">
                  <th scope="row" className="p-4 font-medium">
                    {row.name}
                  </th>
                  <td className="p-4">{row.role}</td>
                  <td className="p-4 text-right tabular-nums">{row.share}%</td>
                  <td className="p-4 text-right tabular-nums">{money.format((EXAMPLE_TOTAL * row.share) / 100)}</td>
                  <td className="p-4">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-3" aria-labelledby="pendencias">
        <h2 id="pendencias" className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          Pendências <Badge variant="outline">Exemplo</Badge>
        </h2>
        <ul className="grid gap-2 panel p-5 text-sm">
          {EXAMPLE_PENDING.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="grid gap-3" aria-labelledby="historico">
        <h2 id="historico" className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          Histórico de pagamento <Badge variant="outline">Exemplo</Badge>
        </h2>
        <div className="overflow-x-auto panel">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Exemplo de histórico dos valores combinados por etapa</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="p-4 font-medium">
                  Etapa
                </th>
                <th scope="col" className="p-4 text-right font-medium">
                  Valor
                </th>
                <th scope="col" className="p-4 font-medium">
                  Situação
                </th>
              </tr>
            </thead>
            <tbody>
              {EXAMPLE_HISTORY.map((row) => (
                <tr key={row.label} className="border-t border-border">
                  <th scope="row" className="p-4 font-medium">
                    {row.label}
                  </th>
                  <td className="p-4 text-right tabular-nums">{money.format(row.amount)}</td>
                  <td className="p-4">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
