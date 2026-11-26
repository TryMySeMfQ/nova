# PRD — Nova

**Status:** rascunho inicial para validação  
**Versão:** 0.1  
**Mercado inicial:** Brasil  
**Idioma:** pt-BR

> **Aviso (2026-11-26):** este arquivo ainda é o rascunho 0.1 e está **parcialmente superado**. O PRD v1.0 consolidado foi aprovado, mas ainda não foi salvo aqui. Enquanto isso, as decisões aprovadas estão em `docs/product/DECISIONS.md` e prevalecem sobre qualquer trecho deste arquivo que as contradiga (por exemplo, perfis alternando entre contratante e desenvolvedor, a lista de itens fora do MVP e o §10 de questões a decidir). Não use este rascunho como fonte final de requisitos.

## 1. Resumo
Nova é uma plataforma independente que conecta pessoas e empresas que precisam desenvolver projetos digitais a profissionais de tecnologia. Seu diferencial é criar caminhos de oportunidade para talentos em início de carreira, além de permitir contratação individual e formação de equipes.

## 2. Problema
Contratantes têm dificuldade em encontrar profissionais e organizar projetos. Jovens talentos enfrentam barreiras para conquistar experiência, visibilidade e primeiras oportunidades.

## 3. Objetivos
- Permitir que contratantes publiquem projetos e recebam propostas.
- Permitir que desenvolvedores criem perfis e portfólios.
- Permitir contratação individual.
- Permitir formar equipes para projetos.
- Construir reputação baseada em evidências, avaliações e entregas.
- Criar oportunidades acessíveis para iniciantes sem prometer emprego ou renda.

## 4. Fora do escopo do MVP
- Custódia/escrow de dinheiro pela plataforma.
- Carteira digital.
- Pagamentos internacionais.
- Chat de vídeo.
- Aplicativo mobile nativo.
- Recomendação automatizada por IA em produção.
- Ranking público baseado apenas em XP.
- Verificação automática de competências.

## 5. Personas iniciais
### Contratante
Tem uma ideia ou necessidade digital, quer encontrar profissionais e acompanhar o trabalho.

### Desenvolvedor iniciante
Está aprendendo, precisa mostrar habilidades, colaborar e conquistar experiência.

### Desenvolvedor experiente
Deseja encontrar projetos, formar equipe ou liderar entregas.

## 6. Jornadas essenciais
1. Visitante conhece a Nova e cria conta.
2. Usuário configura perfil e escolhe capacidades de atuação.
3. Contratante publica projeto.
4. Desenvolvedor encontra projeto e envia proposta.
5. Contratante avalia e aceita uma proposta.
6. Projeto passa a ter participantes e estado de execução.
7. Participantes registram entregas e encerram o projeto.
8. Usuários podem deixar avaliações conforme regras aprovadas.

## 7. MVP
- Cadastro e login.
- Perfil de usuário.
- Perfil profissional e habilidades.
- Portfólio.
- Publicação e listagem de projetos.
- Busca e filtros básicos.
- Envio, retirada e análise de propostas.
- Aceitação de proposta e criação de registro de contratação.
- Equipes básicas e convites, após o fluxo individual estar estável.
- Painel de contratante e desenvolvedor.
- Administração mínima e denúncia/moderação.

## 8. Métricas
- Taxa de conclusão de cadastro.
- Perfis com portfólio completo.
- Projetos publicados.
- Propostas por projeto.
- Tempo até primeira proposta.
- Percentual de projetos com contratação.
- Percentual de projetos concluídos.
- Retenção de desenvolvedores e contratantes.
- Denúncias e incidentes por usuário ativo.

Não publicar números fictícios como estatísticas reais da plataforma.

## 9. Riscos
- Fraude e propostas falsas.
- Exploração de iniciantes ou trabalho não remunerado.
- Disputas sobre escopo e qualidade.
- Exposição de dados pessoais.
- Avaliações manipuladas.
- Regras legais sobre intermediação, pagamentos e menores de idade.

## 10. Questões a decidir antes da implementação
- Idade mínima e política para menores.
- Se perfis podem alternar entre contratante e desenvolvedor.
- Se projetos podem ser voluntários, remunerados ou ambos.
- Como serão definidas e alteradas as condições de contratação.
- Quais evidências serão exigidas para marcar projeto como concluído.
- Se avaliações serão bilaterais e em qual momento serão publicadas.
- Quais dados do perfil serão públicos.
