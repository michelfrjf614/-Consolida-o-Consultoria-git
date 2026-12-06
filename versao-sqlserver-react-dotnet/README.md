# Versão SQL Server · React · .NET

A versão mais próxima do ambiente corporativo:

| Camada | Tecnologia |
|---|---|
| Portal (front-end) | **React 19 + TypeScript + Vite** |
| API (back-end) | **C# / ASP.NET Core .NET 10 (LTS)** |
| Banco | **SQL Server 2022** (Express, gratuito) via **Entity Framework Core 10**, com migrações versionadas. Funciona igual no **Azure SQL Database** |
| Hospedagem | **VPS com Docker** (SQL Server + aplicação + HTTPS automático), ou Azure |

A página **Product Setup** (V6) continua exatamente igual e roda em `/app`. A API injeta nela o mesmo
`bridge.js` da versão light, que salva os dados no SQL Server, guarda os casos enviados ao Consolidador
e faz as chamadas de IA pelo servidor. O **portal React** cuida do login, do painel, das versões da página,
dos casos, da exportação/importação e das integrações.

A [versão light](../versao-light) (Node.js + PostgreSQL) continua disponível e usa **o mesmo contrato de API
e o mesmo formato de exportação**: dá para levar os dados de uma para a outra.

## Estrutura

```
backend/                     solução .NET (Consolidacao.slnx)
  src/Consolidacao.Domain          modelos e validações (sem dependências)
  src/Consolidacao.Application     portas (interfaces) e regras de negócio
  src/Consolidacao.Infrastructure  EF Core + SQL Server, migrações, banco em memória, injeção do bridge
  src/Consolidacao.Integrations    HTTP resiliente, MCP, Gorila, APIs REST, IA (SDK oficial da Anthropic)
  src/Consolidacao.Api             rotas, login por cookie, segurança, serve o portal React
  tests/Consolidacao.UnitTests        xUnit
  tests/Consolidacao.IntegrationTests xUnit + API real + SQL Server real
frontend/                    portal React (o build vai para o wwwroot da API)
e2e/                         Playwright: navegador real com a página V6, celular e computador
deploy/Caddyfile             HTTPS automático no VPS
Dockerfile, docker-compose.yml
docs/                        arquitetura, VPS, integrações, migração de dados
```

## Rodar no seu computador (Mac, Windows ou Linux)

Precisa de: **Docker Desktop** (para o SQL Server), **.NET 10 SDK** e **Node.js 22**.

```bash
cd versao-sqlserver-react-dotnet
docker run -d --name sqlserver -e ACCEPT_EULA=Y -e MSSQL_PID=Express \
  -e 'MSSQL_SA_PASSWORD=Local#Senha123' -p 1433:1433 mcr.microsoft.com/mssql/server:2022-latest
cp ~/Downloads/Product_Setup_V6_18_1.html app-html/app.html

export APP_HTML_PATH="$PWD/app-html/app.html" PORT=5080
export DATABASE_CONNECTION='Server=localhost,1433;Database=consolidacao;User Id=sa;Password=Local#Senha123;TrustServerCertificate=True'
cd frontend && npm install && npm run build && cd ..
cd backend
dotnet run --project src/Consolidacao.Api
```

Abra http://localhost:5080 e entre com **admin / admin** (padrão só em desenvolvimento).
No Mac com chip Apple, o Docker Desktop roda a imagem do SQL Server em emulação: funciona, só mais devagar.

Sem `DATABASE_CONNECTION`, a API usa um banco em memória (os dados somem ao parar) — útil para testar rápido.

## Publicar num VPS

Veja **[docs/deployment.md](docs/deployment.md)**. Resumo: um VPS Linux com **4 GB de RAM**, Docker, e

```bash
cp .env.example .env   # senhas e domínio
docker compose --profile https up -d --build
```

## Testes

```bash
cd backend
export SQLSERVER_TEST_CONNECTION='Server=localhost,1433;User Id=sa;Password=Local#Senha123;TrustServerCertificate=True'
dotnet test Consolidacao.slnx                       # unitários + integração (cria e apaga um banco de teste)
dotnet publish src/Consolidacao.Api -c Release -o out
cd .. && E2E_SQLSERVER="$SQLSERVER_TEST_CONNECTION" E2E_SQLCMD_CONTAINER=sqlserver node --test e2e/app.e2e.cjs
```

O e2e precisa do Playwright (`npm i -g playwright && npx playwright install chromium`) e da página em `app-html/app.html`.

## Documentação

- [docs/architecture.md](docs/architecture.md) — camadas, diagramas, modelo de dados, segurança
- [docs/deployment.md](docs/deployment.md) — VPS passo a passo, HTTPS, backup, Azure
- [docs/integrations.md](docs/integrations.md) — IA, Gorila (MCP), outras APIs
- [docs/data-migration.md](docs/data-migration.md) — exportar/importar, vir da versão light, trocar de banco
- [docs/vercel.md](docs/vercel.md) — publicar o portal na Vercel em modo demonstração (sem servidor e sem banco)
