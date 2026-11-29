# Versão light — Node.js + PostgreSQL

> Esta é a **versão light** (mais simples e barata). A versão com SQL Server, React e C#/.NET
> está em [`../versao-sqlserver-react-dotnet`](../versao-sqlserver-react-dotnet).

Servidor que publica a página **Product Setup** (Consultor · Consolidador · Insights) na internet,
com **login**, **banco de dados PostgreSQL**, **chamadas de API no servidor** (IA da Anthropic,
Gorila via MCP e outras APIs REST) e **implantação barata** (VPS, Heroku ou Render).

A página HTML continua sendo a mesma que você já usa (ex.: `Product_Setup_V6_18_1.html`).
O servidor injeta nela um pequeno script (`public/runtime/bridge.js`) que:

| O que a página fazia | O que passa a acontecer |
|---|---|
| Usava `window.claude` (só funcionava dentro do claude.ai) | A IA é chamada pelo servidor em `POST /api/ai/json`; a chave fica só no servidor |
| Guardava favoritos, regras, biblioteca de ativos e conferências no navegador | Tudo é salvo no PostgreSQL, por usuário, e volta em qualquer aparelho |
| Casos enviados do Consultor para o Consolidador sumiam ao recarregar | Ficam salvos no banco e reaparecem na fila do Consolidador |
| Baixava relatórios pelo runtime do Claude | Baixa direto no navegador |

Novas versões da página (V7, V8…) são enviadas pela tela **`/admin`**, sem mexer no código.

## Rodar no seu computador (Mac, Linux ou Windows)

Você precisa só do **Node.js 22** (https://nodejs.org → versão LTS, cerca de 200 MB).

```bash
git clone https://github.com/michelfrjf614/-Consolida-o-Consultoria-git.git consolidacao
cd consolidacao/versao-light
npm install
cp ~/Downloads/Product_Setup_V6_18_1.html app-html/app.html   # sua página
npm run dev
```

Abra http://localhost:3000 e entre com **admin / admin**. Sem `DATABASE_URL`, os dados ficam em memória
e somem ao parar o servidor. Para salvar de verdade, use o Docker (abaixo) ou um PostgreSQL.

### Com banco de verdade (Docker Desktop)

```bash
cp .env.example .env        # edite ADMIN_PASSWORD, SESSION_SECRET e POSTGRES_PASSWORD
docker compose up -d --build
```

## Publicar na internet

Veja **[docs/deployment.md](docs/deployment.md)**: comparação de preços e passo a passo para
**Render + Neon (grátis)**, **Heroku (~US$ 12/mês)** e **VPS com Docker (~€ 6/mês)**.

## Testes

```bash
npm test                  # unitários
npm run test:integration  # API + PostgreSQL real (TEST_DATABASE_URL)
npm run build && npm run test:e2e   # navegador (Playwright) com a página real
```

## Documentação

- [docs/architecture.md](docs/architecture.md): camadas, diagramas e modelo de dados
- [docs/integrations.md](docs/integrations.md): IA, Gorila (MCP) e como adicionar APIs e MCPs
- [docs/deployment.md](docs/deployment.md): onde hospedar e como
- [docs/data-migration.md](docs/data-migration.md): backup, exportar/importar e troca de banco
- [docs/feature-inventory.md](docs/feature-inventory.md): inventário de funcionalidades e status

> **Dados sensíveis:** a página HTML contém nomes de clientes e extratos. Ela **não vai para o Git**
> (`app-html/*.html` está no `.gitignore`) e não entra na imagem Docker.
