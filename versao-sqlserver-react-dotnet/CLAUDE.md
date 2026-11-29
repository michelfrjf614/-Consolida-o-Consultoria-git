# CLAUDE.md — versão SQL Server · React · .NET

## O que é
Portal React (Vite + TypeScript) + API ASP.NET Core .NET 10 + SQL Server (EF Core 10).
A página HTML "Product Setup" é um **artefato versionado no banco** (`app_versions`), servido em `/app`
com o `bridge.js` injetado. **Mesmo contrato de API da versão light** (`../versao-light`): mudanças de
rota ou de formato precisam ser feitas nas duas versões ou documentadas como diferença.

## Regras
- **Nunca** commitar a página HTML, `.env` ou dados de clientes (`app-html/*.html` é ignorado).
- **Nunca** colocar segredos no código, na página ou no navegador. Tudo vem de variáveis de ambiente.
- Não publicar nada (VPS, Azure) nem criar recursos pagos sem autorização expressa do usuário.
- Não inventar regras de negócio. A Gorila só expõe as ferramentas que o próprio MCP anuncia.
- Não modificar a página HTML: o servidor se adapta via `backend/src/Consolidacao.Api/Runtime/bridge.js`
  (cópia do bridge da versão light — manter as duas iguais).
- Ficar no .NET 10 (LTS) e nos pacotes 10.0.x até decisão explícita de migrar.
- Testes executados antes de afirmar que algo funciona. Textos para o usuário em português.

## Camadas (dependências apontam para dentro)
Domain ← Application ← Infrastructure / Integrations ← Api. `Program.cs` é o único lugar que escolhe
implementações (SQL Server ou memória; Anthropic ou IA desativada).

## Banco
- Migrações EF em `backend/src/Consolidacao.Infrastructure/Data/Migrations`, aplicadas na inicialização.
  Nova migração: `cd backend && dotnet ef migrations add Nome --project src/Consolidacao.Infrastructure --startup-project src/Consolidacao.Infrastructure --output-dir Data/Migrations`.
  Nunca editar uma migração já publicada.
- Gravações concorrentes usam `MERGE ... WITH (HOLDLOCK)`. Uma versão ativa por índice único filtrado.
- Colunas grandes (HTML de ~10 MB) são lidas de forma **síncrona** e guardadas em cache por versão:
  o driver do SQL Server é muito lento lendo `nvarchar(max)` grande no modo assíncrono (medido: 9 s → 0,05 s).

## Comandos
- `cd frontend && npm run build` (vai para `backend/src/Consolidacao.Api/wwwroot`)
- `cd backend && dotnet test Consolidacao.slnx` (integração com `SQLSERVER_TEST_CONNECTION`)
- e2e: `dotnet publish ... -o out` e `node --test e2e/app.e2e.cjs` com `E2E_SQLSERVER`
