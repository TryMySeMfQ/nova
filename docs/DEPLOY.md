# Deploy

**Status:** o deploy público **ainda não foi feito**. Este guia prepara a entrega. Hospedagem e domínio **não estão decididos** (`docs/architecture/ARCHITECTURE.md`); o `CLAUDE.md` exige autorização explícita para deploy e para aplicar migrations em banco remoto.

## Sugestão
Vercel (Next.js) + o projeto Supabase já existente. Qualquer host com Node.js 24 serve; o app não depende de recurso exclusivo da Vercel.

## Checklist (em ordem)
1. **Decidir hospedagem e domínio** e quem paga.
2. **Banco:** aplicar as migrations pendentes no projeto Supabase de **produção ou de demonstração** (`scripts/apply-migrations.ps1` mostra o que será aplicado e pergunta antes). Se o banco for o mesmo de desenvolvimento, confirme que dados de teste podem ficar.
3. **Supabase Auth:** em *Authentication > URL Configuration*, definir a *Site URL* e as *Redirect URLs* com o domínio final (`/auth/confirm`); configurar o e-mail (SMTP próprio é recomendado, o padrão tem limite baixo); habilitar MFA TOTP.
4. **Primeiro administrador:** criar a conta e conceder o papel de staff pelo banco (não há caminho público de elevação de privilégio, Q13).
5. **Variáveis de ambiente na hospedagem** (todas em *Environment Variables*, nenhuma com `NEXT_PUBLIC_` além das públicas):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` (**obrigatória em produção**), `SUPABASE_SERVICE_ROLE_KEY`, `AI_CONFIRMATION_SECRET` (gere um novo para produção, mínimo 32 caracteres).
   Assistente de IA: `AI_PROVIDERS` (padrão `gemini,groq`); com Gemini, `GEMINI_API_KEY` e `GEMINI_MODEL`; com Groq, `GROQ_API_KEY` e `GROQ_MODEL`; com Anthropic (paga, só se listada), `ANTHROPIC_API_KEY` e `AI_MODEL` (opcional). Sem nenhum provedor configurado, só o assistente fica indisponível. Modelos: copie o nome atual do console de cada provedor (não há padrão para Gemini e Groq).
6. **Provedor de IA:** o rate limit do assistente é persistente (migration `20261216100000_rate_limits`, aplique antes do deploy); o **limite de gasto mensal** no provedor é a trava real. Defina-o, com alertas, antes de publicar. Gemini e Groq gratuitos têm cota própria.
7. **GitHub:** cadastrar o secret `ANTHROPIC_API_KEY` para o revisor de PRs; proteger a branch `main` exigindo o CI.
8. **Build:** `npm run check` passando localmente e no CI.
9. **Publicar** e fazer o **teste de fumaça** abaixo.
10. **Registrar** a URL no README e no campo *Website* do repositório. O repositório hoje é privado: decida se o deploy será aberto e se o repositório também será.

## Teste de fumaça
- Home carrega, com cabeçalhos de segurança (`curl -I <url>`: `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`).
- Cadastro, e-mail de confirmação e login funcionam.
- Contratante cria projeto, envia para revisão; staff com 2FA aprova; projeto aparece em `/projetos`.
- Desenvolvedor envia proposta; contratante aceita; contratação aparece.
- Assistente: roteiro de verificação manual da seção 15 de `docs/specs/ai-assistant.md`.
- Nenhum segredo aparece no código do navegador (abrir as ferramentas do navegador e procurar pelas chaves).

## Pendências conhecidas antes de abrir ao público
Termos de uso e privacidade definitivos (revisão jurídica e LGPD), CSP com nonce (hoje há CSP sem nonce), retenção de logs e definição de um canal de denúncia. Ver o *Gate para o beta aberto* em `docs/roadmap/ROADMAP.md`.
