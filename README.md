# NOVA — Starter Kit

**Slogan:** Seu talento merece uma oportunidade.

A Nova é uma plataforma brasileira que conecta jovens talentos da tecnologia a projetos, profissionais, equipes e oportunidades reais.

## Estado deste pacote
Este pacote contém a base de produto e engenharia: documentação, regras para Claude Code, skills de trabalho e instruções para preparar o Windows. Ele **não** contém uma aplicação pronta nem credenciais.

As decisões de produto aprovadas estão registradas em `docs/product/DECISIONS.md`. As questões ainda não decididas estão no apêndice de `docs/requirements/BUSINESS-RULES.md`.

> **Pendência:** o PRD v1.0 consolidado ainda precisa ser salvo em `docs/product/PRD.md`. Até lá, o arquivo atual é o rascunho 0.1, parcialmente superado.

## Stack proposta
- Next.js App Router
- React + TypeScript
- Tailwind CSS
- shadcn/ui
- Supabase (Auth, PostgreSQL, Storage e Realtime)
- Zod para validação
- Vitest para testes unitários
- Playwright para testes ponta a ponta
- Git + GitHub
- Claude Code como agente de programação

## Primeiros passos
1. Leia `docs/SETUP-WINDOWS.md`.
2. Leia `CLAUDE.md` e `AGENTS.md`.
3. Crie a aplicação Next.js conforme as instruções (após definir o local, Q16).
4. Preserve estes documentos ao criar o projeto.
5. Abra o terminal na pasta do projeto e execute `claude`.
6. Peça ao Claude para ler os documentos e propor o próximo passo. Não peça para implementar todos os módulos de uma vez.

## Fontes de verdade
| Assunto | Documento |
|---|---|
| **Requisitos de produto (referência principal)** | `docs/product/PRD.md` |
| Histórico de decisões aprovadas | `docs/product/DECISIONS.md` |
| Regras de negócio e questões em aberto | `docs/requirements/BUSINESS-RULES.md` |
| Arquitetura | `docs/architecture/ARCHITECTURE.md` |
| Dados | `docs/architecture/DATABASE.md` |
| Autorização | `docs/architecture/AUTHORIZATION.md` |
| Segurança e privacidade | `docs/quality/SECURITY.md` |
| Requisitos não funcionais | `docs/requirements/NON-FUNCTIONAL.md` |
| Design | `docs/design/DESIGN-SYSTEM.md` |
| Fases e backlog | `docs/roadmap/ROADMAP.md` |
| Histórico das mudanças na documentação | `docs/CHANGELOG.md` |

Em caso de divergência, o PRD prevalece; a divergência deve ser corrigida no documento errado.

## Princípios
- Interface em português brasileiro; código e identificadores em inglês.
- Não inventar regras de negócio.
- Não usar dados fictícios como se fossem reais.
- Não expor chaves secretas no frontend ou no Git.
- Toda alteração de banco deve ser versionada por migration.
- Toda funcionalidade importante deve ter critérios de aceitação e testes.
- Nenhum requisito aprovado desaparece por ser planejado para fase futura.
- Não implementar pagamentos, custódia de valores ou disputas antes de uma especificação própria e revisão jurídica.

## Como pedir trabalho ao Claude
Use `prompts/IMPLEMENT-FEATURE.md` como modelo. Primeiro peça análise e plano; depois aprove a implementação em partes.
