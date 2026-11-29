# CLAUDE.md — instruções permanentes do projeto

## O que é
Servidor Node.js 22 + TypeScript (Fastify) + PostgreSQL que publica a página HTML "Product Setup"
(Consultor/Consolidador/Insights) e substitui o runtime do Claude por APIs próprias.
A página é tratada como **artefato versionado no banco** (`app_versions`), não como código.

## Regras
- **Nunca** commitar a página HTML nem dados de clientes. `app-html/*.html` e `legacy/*.html` são ignorados.
- **Nunca** colocar segredos no código, na página ou no navegador. Tudo vem de variáveis de ambiente.
- Não publicar nada (Heroku, Render, Azure, VPS) nem criar recursos pagos sem autorização expressa do usuário.
- Não inventar regras de negócio. A Gorila só expõe as ferramentas que o próprio MCP anuncia.
- Não modificar a página HTML para "consertar" comportamento: o servidor se adapta via `public/runtime/bridge.js`.
- Trabalhar em passos pequenos, com testes executados antes de afirmar que algo funciona.
- Textos para o usuário em português.

## Camadas (dependências apontam para dentro)
- `src/domain` — modelos e validações puras (sem I/O).
- `src/ports` — interfaces: repositórios, IA, integrações.
- `src/application` — regras/casos de uso; só conhece `ports` e `domain`.
- `src/infrastructure` — PostgreSQL, memória, injeção do bridge no HTML.
- `src/integrations` — HTTP resiliente, MCP, Gorila, REST genérica, Anthropic.
- `src/auth` — provedor de autenticação (env hoje; Entra ID no futuro), sessão assinada.
- `src/app.ts` — rotas HTTP. `src/compose.ts` — único lugar que escolhe implementações.

## Comandos
- `npm run dev` — servidor com recarga (banco em memória se `DATABASE_URL` vazio)
- `npm run typecheck`, `npm test`, `npm run test:integration`, `npm run build && npm run test:e2e`
- Integração usa `TEST_DATABASE_URL` (padrão `postgres://app:app@localhost:5432/consolidacao_test`);
  e2e usa `E2E_DATABASE_URL` e `E2E_APP_HTML` (página real; sem ela o teste é pulado).

## Migrações
Arquivos `migrations/NNN_nome.sql`, aplicados em ordem na inicialização (com advisory lock).
Nunca editar uma migração já publicada: criar uma nova.
