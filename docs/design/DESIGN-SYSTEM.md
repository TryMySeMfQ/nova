# Design System — Nova (direção C, "vivo e gráfico")

Referências: `docs/product/PRD.md` (direção visual, D-20), `docs/product/DECISIONS.md` (D-99), `docs/requirements/NON-FUNCTIONAL.md`.

## Marca
Nome de trabalho: Nova  
Slogan: Seu talento merece uma oportunidade.

A marca, o logotipo final e a disponibilidade jurídica do nome ainda precisam ser validados. O símbolo atual (`src/components/layout/nova-mark.tsx`) é uma **adaptação provisória** do símbolo anterior: uma estrela roxa com órbita e um ponto azul, com contorno de tinta, num quadrado limão. Variantes: `tile` (cabeçalho), `shadow` (vitrine, com sombra dura) e `symbol` (sem o quadrado). O favicon é `src/app/icon.svg` (versão simplificada, sem a órbita).

## Dois registros
O mesmo visual em duas intensidades (D-99).

| | Vitrine | Trabalho |
|---|---|---|
| Onde | home, cadastro, páginas públicas | chat, propostas, moderação, perfil, painel de staff |
| Fundo | creme `#FFF8E7` (`bg-cream`) | quase branco quente `#FBF8F1` (`bg-background`) |
| Bordas | 2 px de tinta, com sombra dura (`sticker`, `sticker-sm`) | 1 px suave (`border-border`), sem sombra dura |
| Títulos | grandes e pesados | médios, legíveis |
| Limão | destaque (`marker`, selos, botão `highlight`) | só como marcador de item ativo |
| Roxo | blocos e botões grandes | só no botão principal |
| Cantos | bem arredondados (valores explícitos, como `rounded-[1.25rem]`) | raio pequeno e único, `--radius: 0.375rem` |

Regra de uso: sombra dura, blocos de cor e inclinações ficam na vitrine. Em listas, tabelas e telas de uso diário use `panel`, `Card` e `Button` padrão.

## Cores
- Tinta (navy): `#101326`
- Roxo: `#7657F6`
- Azul: `#3995FF`
- Verde: `#32C98A`
- Limão (destaque da direção C): `#C6F432`
- Gelo: `#F4F5FA` e cinza `#9298AD` (marca; hoje sem uso direto no tema claro)

### Contraste e WCAG 2.2 AA (D-19, D-21)
As cores da marca nem sempre passam como **texto** sobre fundo claro. Por isso há tokens de texto próprios, todos verificados por `tests/unit/design-tokens.test.ts`, que lê os valores reais de `src/app/globals.css`:

| Token | Valor | Uso |
|---|---|---|
| `foreground` | `#101326` | texto principal (17 a 18:1) |
| `muted-foreground` | `#5B5E78` | texto secundário (≥ 5,4:1 em fundo, cartão e superfície muted) |
| `primary` / `primary-foreground` | `#7657F6` / `#FFFFFF` | botão roxo (4,70:1) |
| `primary-text` | `#5B3FE0` | roxo usado como **texto** |
| `info` | `#1B64C8` | azul de texto/status (≥ 4,8:1); rótulo branco |
| `success` | `#12794F` | verde de texto/status (≥ 4,6:1); rótulo branco |
| `destructive` | `#C4262E` | erro; **não existe cor de erro na marca**, aprovação pendente |
| `lime` / `lime-foreground` | `#C6F432` / `#101326` | destaque (14,3:1) |
| `input` | `#7F8296` | borda de campos (≥ 3:1 sobre fundo e cartão, WCAG 1.4.11) |
| `ring` | `#5B3FE0` | foco |
| `border` | `#E3DDCF` | divisória decorativa (**não** usar para delimitar campos) |

O azul e o verde da marca continuam disponíveis como `brand-blue` e `brand-green`, **só para marcas que não são texto** (pontos, barras, decoração). O limão **nunca** é usado como texto sobre fundo claro (1,2:1).

Outros tokens: superfícies `card`/`popover` `#FFFFFF`, `secondary`/`muted`/`accent` `#F1ECDF`, `ink`, `cream`, `brand-purple`.

**Limite:** o tema escuro não existe mais como padrão (a classe `dark` saiu do `<html>`); voltar a ele é trabalho futuro e exige novos tokens e novo teste de contraste.

## Tipografia
- Uma família só, Schibsted Grotesk (variável), para títulos e corpo: a personalidade vem de peso, tamanho e espaçamento apertado, não de uma segunda fonte. Títulos (`h1`–`h3`): peso 700, `letter-spacing` -0,03 em, `text-wrap: balance`. Código: Geist Mono.
- Valores e contagens: utilitário `figures` (algarismos alinhados à linha de base).
- Palavra-chave de um título: utilitário `marker` (fundo limão).

## Utilitários e variantes
- `sticker`, `sticker-sm`: borda de tinta de 2 px e sombra dura de 4 px / 3 px (vitrine).
- `marker`: destaque limão atrás de uma palavra.
- `panel`: superfície sólida para conteúdo que é um objeto próprio (um perfil, um formulário). Listas usam linhas, não painéis.
- `Button`: `default` (trabalho), `bold`, `bold-outline` e `highlight` (vitrine, com sombra dura que "afunda" ao clicar), além de `outline`, `secondary`, `ghost`, `destructive` e `link`.

## Direção
- Profissional, jovem e moderna (D-20), também acolhedora.
- Tema claro padrão; escuro é trabalho futuro.
- Vitrine ousada, trabalho calmo: nada de sombra dura em tabelas, chat ou formulários longos.
- Contraste e foco visível (WCAG 2.2 AA).
- Layout responsivo; alvos de toque adequados.
- Componentes consistentes.

## Componentes a especificar
Button, Input, Select, Textarea, Checkbox, Badge, Card, Dialog, Dropdown, Tabs, Avatar, Navigation, Toast, EmptyState, Skeleton, DataTable, Pagination.

Necessários pelas decisões aprovadas:
- **Chat e comentários:** lista de conversas, balão de mensagem, campo de envio, indicador de estado, ação de denúncia.
- **Gamificação (fase própria):** medalha, nível/XP, barra de progresso, cartão de conquista, desafio e missão.
- **Painel de staff:** tabelas densas, filtros, fila de denúncias, log de auditoria.
- **Equipes:** cartão de equipe, lista de integrantes, convite.
- **Denúncia:** diálogo de denunciar.

## Estados obrigatórios
Loading, empty, error, success, disabled, focus, hover.

## Tokens pendentes
Escala de espaçamento, sombras além da dura, breakpoints e motion. Pendências desta direção: tema escuro, menu do topo no celular e contraste das iniciais nos degradês de avatar "Aurora" e "Brasa".
