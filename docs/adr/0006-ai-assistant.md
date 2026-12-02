# ADR 0006: Assistente Nova (IA) para criar projetos

**Status:** aceito (decisões D-61 a D-64); migration `20261204100000_skills_catalog.sql` **ainda não aplicada** ao projeto remoto  
**Data:** 2026-12-02  
Referências: `docs/specs/ai-assistant.md`, ADR 0003.

## Contexto
O projeto precisa de uma funcionalidade de IA com integração a LLM pelo backend, tools próprias, loop limitado, saída estruturada, tratamento de falhas, proteção contra prompt injection, registro e evals. O caso de uso aprovado é ajudar contratantes a transformar uma ideia em rascunho de projeto.

## Decisões técnicas
- **Loop manual, não Tool Runner nem agente gerenciado.** O produto exige controle fino de iterações, orçamento de tokens, tempo, lista de tools permitidas, bloqueio de escrita e logs. Um loop de ~100 linhas, que roda dentro da própria rota Next.js, dá esse controle sem hospedar outra infraestrutura. O custo é manter o loop, mitigado pelas evals.
- **Cliente oficial `@anthropic-ai/sdk`** (nova dependência, justificada): tipos, erros tipados, nova tentativa e a ajuda de saída estruturada com Zod. Isolado atrás da interface `LlmClient`, o que também permite as evals com modelo simulado.
- **O modelo só tem uma tool, de leitura.** A escrita não é uma tool que o modelo chama: `save_project_draft` é executada pelo backend com um token HMAC de uso único, vinculado ao usuário e ao hash dos dados. Assim, mesmo uma injeção bem-sucedida só consegue fazer o modelo *ler* o catálogo público.
- **Sem estado de conversa no servidor.** O navegador reenvia o histórico; todo o histórico é dado não confiável. Evita nova tabela e dado pessoal retido; o custo é reenviar texto a cada turno (limitado a 20 mensagens).
- **Catálogo de habilidades em tabela** (`skills`, leitura pública, escrita só pelo service role), com migration nova e dados iniciais curados. Não existia catálogo no banco.
- **Rascunho pelas funções existentes** (`create_project`, `set_project_modality`), com a sessão do usuário: nenhuma função nova de escrita no banco, RLS e papel `client` valem como sempre.
- **Estado em memória** para limite de uso e uso único do token. Aceito para o beta; segunda camada contra duplicata: consulta ao banco por rascunho com o mesmo título. Limite persistente fica para depois.
- **Logs em stdout, estruturados e sem conteúdo do usuário**, em vez de tabela de auditoria de IA (que exigiria política de retenção e acesso próprios).
- **Cabeçalhos de segurança** básicos em `next.config.ts` foram adicionados junto. CSP com nonce fica como endurecimento futuro.

## Consequências
- O assistente depende de `ANTHROPIC_API_KEY`, `AI_CONFIRMATION_SECRET` e da migration aplicada; sem eles só o assistente cai.
- Custo variável por uso: o limite de gasto no provedor deve ser configurado antes de abrir ao público.
- A qualidade das respostas do modelo real não é coberta pelas evals (que testam o sistema em volta); há um roteiro manual na spec.
