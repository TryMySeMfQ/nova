# Requisitos não funcionais

Referências: `docs/product/PRD.md`, `docs/product/DECISIONS.md`.

- **Plataforma:** site responsivo (D-17). Sem aplicativo nativo nem PWA no lançamento. Isso não impede de planejar essas opções no futuro.
- **Responsividade:** suportar telas mobile, tablet e desktop.
- **Idioma:** português brasileiro como idioma inicial (D-18).
- **Internacionalização futura:** não fixar textos em componentes de forma que impeça tradução.
- **Acessibilidade:** meta de conformidade **WCAG 2.2 nível AA** (D-19). Inclui navegação por teclado, labels, foco visível, contraste e tamanho de alvo de toque adequados.
- **Performance:** otimizar imagens, fontes, carregamento e consultas. Metas numéricas ainda não definidas.
- **Segurança:** validar dados no servidor, aplicar autorização por recurso e RLS no Supabase (ver `docs/quality/SECURITY.md`).
- **Privacidade:** coletar apenas dados necessários e documentar finalidade.
- **Confiabilidade:** tratar estados de loading, erro, vazio e sucesso. Disponibilidade e backup ainda não definidos.
- **Manutenibilidade:** TypeScript estrito, componentes reutilizáveis e módulos por domínio.
- **Observabilidade:** registrar erros sem incluir senhas, tokens, conteúdo de mensagens ou dados sensíveis.
- **Compatibilidade:** navegadores modernos suportados pela versão vigente do Next.js.
- **Tempo real:** o chat depende de comunicação em tempo real; definir comportamento em perda de conexão.
