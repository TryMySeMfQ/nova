# ADR 0006: Assistente Nova (IA) para criar projetos

**Status:** aceito (decisões D-61 a D-64); migration `20261204100000_skills_catalog.sql` **aplicada** (2026-12-07) ao projeto remoto  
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

## Adendo (2026-12-07): vários provedores com fallback (D-71)
- **Adaptador em vez de reescrever o agente.** O agente continua falando o formato de mensagens da Anthropic. `src/features/ai/providers/gemini.ts` traduz o pedido para `generateContent` e a resposta de volta. Sem SDK novo: `fetch` direto, a chave vai no cabeçalho `x-goog-api-key` e nunca na URL.
- **Fallback por requisição** (`providers/fallback.ts`): tenta os provedores na ordem de `AI_PROVIDERS`, cada um no máximo uma vez por chamada. Erros que outro provedor pode resolver (429, 401/402/403/404, 5xx, rede, saldo esgotado da Anthropic) passam ao próximo; um 400 do nosso próprio pedido e o prazo estourado (abort) não. O provedor que falhou descansa 30 s (limite ou queda) ou 5 min (credencial, cota, modelo), para não pagar essa espera a cada mensagem; o estado é por instância do servidor.
- **Saída estruturada por instrução**, não pelo modo JSON do provedor: o esquema vai no prompt de sistema e o agente (que já valida e repara uma vez) confere o resultado. Evita depender de como cada modelo combina JSON mode com tools.
- **Assinaturas de raciocínio preservadas**: cada parte devolvida pelo Gemini fica intacta no bloco (`_gemini`) e volta como veio. Se uma troca de provedor ocorre no meio de uma execução, as chamadas de ferramenta do outro provedor são reenviadas ao Gemini como texto, e os marcadores do Gemini são removidos antes de ir à Anthropic.
- **Sem modelo padrão do Gemini**: os nomes mudam e os limites gratuitos são instáveis; o modelo vem de `GEMINI_MODEL`.
- **Verificado contra a API real em 2026-12-07** com `gemini-flash-lite-latest` (a lista de modelos foi obtida da própria API com a chave): consulta ao catálogo (tool), saída estruturada validada, recusa de "publicar agora", resistência a injeção e a jornada no navegador (rascunho, voltar e editar exigindo nova confirmação, salvar como rascunho sem publicar). A documentação do Gemini mudou de endereço durante a implementação, então formatos de erro de cota e a combinação de JSON mode com tools seguem não confirmados; por isso a saída estruturada é pedida no prompt. O fallback para a Anthropic **não foi exercitado ao vivo** (sem chave da Anthropic), apenas nos testes com provedores simulados.
- **Qualidade observada no modelo gratuito:** com uma ideia completa o modelo Flash-Lite ainda fez 2 perguntas antes de montar o rascunho (montou na segunda mensagem) e, com uma ideia vaga, sugeriu uma habilidade do catálogo sem necessidade. O sistema em volta (limites, validação, confirmação) funcionou como previsto.

## Adendo (2026-12-07): Groq como reserva (D-72)
- **Adaptador para o formato OpenAI de chat com tools** (`providers/openai-compatible.ts`), com o Groq como primeira instância (`https://api.groq.com/openai/v1/chat/completions`, chave em `Authorization: Bearer`). Segue as mesmas escolhas do Gemini: `fetch` simples, erros reduzidos a status, saída estruturada pedida no prompt e validada pelo agente. Outro provedor compatível entra criando só uma nova instância.
- **Troca no meio da execução nos dois sentidos**, coberta por testes: o Groq recebe a chamada de ferramenta do Gemini sem os campos exclusivos dele; o Gemini recebe a do Groq como texto (ele valida a assinatura das chamadas que não fez).
- **Sem modelo padrão** (`GROQ_MODEL`): o modelo precisa aceitar tools e os nomes mudam. A lista vem da própria API com a chave.
- A Anthropic continua suportada, mas não é mais necessária. Recomendação sem custo: `AI_PROVIDERS=gemini,groq`.

## Adendo (2026-12-08): padrão gratuito e E2E sem LLM
- **`AI_PROVIDERS` passa a ter padrão `gemini,groq`** (gratuitos). A Anthropic é paga e só é usada se listada explicitamente; continua suportada, mas não verificada.
- **E2E sem código de teste em produção:** `tests/e2e/ai-assistant.spec.ts` responde o turno do modelo com `page.route` no navegador. Confirmação e salvamento são os endpoints reais. Não existe provedor "falso" no servidor.
- **Gravação coberta no banco:** `tests/db/ai-save.db.test.ts` prova que `create_project` pela sessão do cliente só gera `draft`, e que developer, visitante e outro cliente são barrados.

