# Design System — Nova (direção inicial)

Referências: `docs/product/PRD.md` (direção visual, D-20), `docs/requirements/NON-FUNCTIONAL.md`.

## Marca
Nome de trabalho: Nova  
Slogan: Seu talento merece uma oportunidade.

A marca, o logotipo final e a disponibilidade jurídica do nome ainda precisam ser validados.

## Cores
- Navy: `#101326`
- Purple: `#7657F6`
- Blue: `#3995FF`
- Green: `#32C98A`
- Ice: `#F4F5FA`
- Gray: `#9298AD`

### Contraste e WCAG 2.2 AA (D-19, D-21)
Razões calculadas (fórmula WCAG) sobre as cores da marca:

| Combinação | Razão | Resultado |
|---|---|---|
| Ice sobre Navy | 16,87 | passa |
| Gray sobre Navy | 6,40 | passa |
| Green sobre Navy | 8,62 | passa |
| Blue sobre Navy (texto/link) | 6,05 | passa |
| Purple sobre Navy | 3,91 | só elemento de interface; **falha como texto** |
| Texto Ice sobre Purple | 4,32 | **falha** |
| Texto branco `#FFFFFF` sobre Purple | 4,70 | passa |
| Texto Ice sobre Blue | 2,79 | **falha** |
| Texto Navy sobre Blue | 6,05 | passa |

**Variantes aprovadas (D-21)**, que mantêm as cores da marca:
- Botão roxo: fundo `#7657F6` com texto `#FFFFFF`.
- Botão azul (`info`): texto Navy.
- Roxo usado como **texto** sobre fundo escuro: `#8B73FF` (token `primary-text`, 5,24:1 sobre Navy).
- Azul, verde, cinza, navy e ice não mudam.

**Tokens derivados** (não são cores de marca; implementados em `src/app/globals.css`):
- Superfícies `card`/`popover` (`#1E2133`), `secondary`/`muted`/`accent` (`#272A3B`) e `border` (`#424555`): Navy misturado com Ice.
- `input` (`#6B7085`): borda de campos, Navy misturado com Gray, para atingir 3:1 (WCAG 1.4.11) sobre fundo e cartão. A `border` decorativa (≈1,7 a 1,9:1) **não** deve ser usada para delimitar campos de formulário.
- `destructive` (`#FF6467`): padrão escuro do shadcn/ui. **Não existe cor de erro na marca**; aprovação pendente.
- `ring` (foco): Blue.

O teste `tests/unit/design-tokens.test.ts` lê os tokens reais e falha se um par cair abaixo de AA.

**Limite:** o tema claro ainda não existe, e os tokens atuais cobrem só o tema escuro.

## Direção
- Profissional, jovem e moderna (D-20), também acolhedora.
- Tema escuro padrão; tema claro futuro.
- Evitar excesso de gradientes, brilho e efeitos.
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
Tipografia final, escala de espaçamento, radius, sombras, breakpoints e motion.
