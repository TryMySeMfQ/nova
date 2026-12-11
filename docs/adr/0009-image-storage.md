# ADR 0009: Armazenamento de imagens (logo, capa e foto)

**Status:** aceito em 2026-12-11 (D-96, D-97, D-98). Implementação em andamento; **não aplicar a migration sem revisão**.  
**Data:** 2026-12-11  
Referências: `docs/specs/novadev-areas.md` (pontos abertos, "Storage"), `docs/adr/0007-gamification.md` (avatar por cor e moldura), `CLAUDE.md` (secrets, RLS, LGPD).

## Contexto
A spec pede foto do programador, logo e capa da empresa e logo da equipe. Hoje não há upload: o avatar é uma cor e uma moldura desbloqueadas por nível (ADR 0007), sem imagem enviada. Upload é uma superfície nova de risco: conteúdo impróprio, arquivos maliciosos, dados pessoais em imagens (LGPD), custo de armazenamento e links públicos permanentes.

## Opções
1. **Supabase Storage** (já faz parte da stack): buckets com policies RLS sobre `storage.objects`. Sem dependência nova nem segundo fornecedor. Recomendada.
2. Fornecedor externo de imagens: mais recursos (redimensionar, CDN), mas dado de usuário sai da stack, nova dependência e novo contrato. Descartada por ora.
3. Seguir só com avatar gerado (sem upload): sem risco, mas não atende logo e capa. Continua como padrão quando a pessoa não envia imagem.

## Decisão proposta (opção 1)
- **Dois buckets**: `profile-images` (foto) e `org-images` (logo e capa de empresa e de equipe), **públicos para leitura** só dos objetos cujo dono tornou o perfil público; privados nos demais casos. Leitura pública por caminho com UUID imprevisível, e **o objeto sai do ar quando o perfil volta a ser privado** (a imagem é servida por URL assinada de curta duração, gerada no servidor, em vez de URL pública fixa).
- **Escrita só pelo dono**, no próprio prefixo (`<auth.uid()>/…`; equipe: só a liderança, `team/<id>/…`), por policy em `storage.objects`. Nada de service role no navegador.
- **Limites no servidor e no bucket**: JPEG, PNG ou WebP; foto até 2 MB, logo até 2 MB, capa até 4 MB; dimensões mínima e máxima; **tipo verificado pelo conteúdo** (assinatura do arquivo), não só pela extensão. SVG **proibido** (pode carregar script).
- **Uma imagem por finalidade**: enviar outra substitui a anterior e apaga o arquivo velho.
- **Denúncia e moderação**: imagem de perfil entra no fluxo de denúncia existente (ADR 0005); a moderação pode remover a imagem.
- **LGPD**: aviso ao enviar ("não envie documentos nem dados de terceiros"); excluir a conta apaga os arquivos; imagem nunca é usada como critério de ranking ou de IA (D-66).
- **Sem processamento de imagem na primeira versão**: o navegador mostra com `next/image` e tamanho fixo; redimensionar no servidor exige dependência (a justificar) e fica para depois.

## Decisões (pontos abertos resolvidos)
1. **Prévia de moderador** (D-96): a imagem só fica pública depois de aprovada. Enquanto pendente ou rejeitada, vale o avatar ou a ausência de imagem. Fila no painel de moderação.
2. **Foto do programador** (D-97): opcional, só com o perfil público, nunca obrigatória nem usada como critério.
3. **Cota** (D-98): uma imagem por finalidade e dono; substituir apaga a antiga e volta o status a pendente; excluir a conta apaga os arquivos.
4. **Sem verificação automática** externa (D-98).

## Ajuste de desenho na implementação
- **Um único bucket privado** (`images`) em vez de dois públicos: como toda leitura é por URL assinada gerada no servidor, só para imagem aprovada de dono público, separar buckets não acrescenta proteção.
- Escrita pelo dono com a própria sessão (policy em `storage.objects` no prefixo do dono); o registro e o status vivem na tabela `profile_images`, alterada só por funções `security definer`.

## Consequências
- Primeira migration de Storage do projeto: policies em `storage.objects` precisam de teste de RLS dedicado (visitante, dono, outro usuário, liderança, moderador).
- Os testes em PGlite não cobrem o Storage real; a validação é por E2E contra o `nova-dev`, com arquivos de teste.
- Se o ponto 2 for "não", o upload fica só para logo e capa de empresa e logo de equipe.
