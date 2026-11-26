# Preparar ambiente — Windows

## 1. Instalar ferramentas
Instale:
- Node.js LTS (Next.js atual exige Node.js 20.9 ou superior; prefira a versão LTS atual).
- Git for Windows.
- VS Code ou Cursor.
- Claude Code.
- Conta GitHub.
- Conta Supabase.
- Docker Desktop (necessário para Supabase local e testes de RLS; no Windows depende de WSL2 ou Hyper-V).

Links oficiais:
- Node.js: https://nodejs.org/
- Git: https://git-scm.com/download/win
- VS Code: https://code.visualstudio.com/
- Claude Code: https://code.claude.com/
- GitHub: https://github.com/
- Supabase: https://supabase.com/

## 2. Verificar instalações
Abra PowerShell e execute:
```powershell
node --version
npm --version
git --version
```
Se algum comando não for reconhecido, feche e reabra o terminal após instalar a ferramenta.

## 3. Instalar Claude Code
Siga o método Windows PowerShell indicado na documentação oficial:
https://support.claude.com/en/articles/14552382-your-first-day-in-claude-code

Depois verifique:
```powershell
claude --version
```
Entre na sua conta quando o Claude Code solicitar. Nunca cole chaves secretas em conversas ou arquivos versionados.

## 4. Criar a aplicação
**Localização:** o projeto está hoje em `C:\cod\nova-starter-kit`. Onde criar a aplicação é a questão Q16 (recomendação: esta mesma pasta, mantendo docs e código juntos). Este passo deve ser executado só depois dessa decisão.

O `create-next-app` pode gerar ou sobrescrever `AGENTS.md`, `README.md` e `.gitignore`, e o `/init` do Claude Code pode sobrescrever o `CLAUDE.md`. Para não perder as regras deste kit:
1. Crie a aplicação em uma pasta temporária, ou em pasta vazia.
2. Compare o resultado com os arquivos do kit e revise o diff.
3. Preserve `CLAUDE.md`, `AGENTS.md`, `docs/` e `.claude/` do kit.
4. Mescle o `.gitignore` em vez de substituí-lo.

Exemplo, em pasta vazia:
```powershell
npx create-next-app@latest nova
```
Aceite a configuração recomendada com TypeScript, ESLint, Tailwind CSS e App Router. Use a opção `src/`: este projeto pressupõe `src/` (ver `docs/architecture/ARCHITECTURE.md`).

Inicie:
```powershell
npm run dev
```
Abra `http://localhost:3000`.

## 5. Inicializar Git
O projeto ainda não é um repositório Git. Dentro da pasta do projeto:
```powershell
git init
git add .
git commit -m "chore: initialize Nova application"
```
Crie um repositório privado no GitHub e conecte-o seguindo as instruções do GitHub. Não envie `.env.local`, tokens ou credenciais.

## 6. Supabase: remoto ou local
Para começar com menos configuração, crie um projeto de desenvolvimento no painel Supabase e guarde URL e publishable key em `.env.local` (variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) e a secret key em `SUPABASE_SERVICE_ROLE_KEY`. Nunca cole chaves em conversas e nunca use a secret key no navegador.

Para testar RLS, o Supabase local é recomendado:
- Confirme que o Docker Desktop está iniciado.
- Instale o Supabase CLI como dependência de desenvolvimento.
- Execute:
```powershell
npm install supabase --save-dev
npx supabase init
npx supabase start
```
O Supabase local usa containers Docker e pode consumir recursos consideráveis. Nunca exponha a stack local publicamente.

## 7. Abrir Claude Code no repositório
```powershell
claude
```
Na primeira sessão, peça ao Claude para ler `CLAUDE.md`, `AGENTS.md` e `docs/`, resumir o produto e apontar dúvidas. Se usar `/init`, revise o resultado para não sobrescrever as regras deste kit.

## 8. Regras importantes
- Use projeto Supabase separado para desenvolvimento e produção.
- Nunca coloque credenciais no Git.
- Não execute migrations em produção durante a fase inicial.
- Faça commits pequenos.
- Revise o diff antes de aceitar alterações do agente.
