# Arquitetura — versão SQL Server · React · .NET

```mermaid
flowchart LR
  subgraph Navegador["Navegador (celular ou computador)"]
    R["Portal React<br/>login · painel · versões · casos · dados · integrações"]
    P["Página Product Setup (/app)<br/>HTML original + bridge.js"]
  end
  subgraph VPS["VPS (Docker)"]
    C["Caddy<br/>HTTPS automático"]
    subgraph API["API ASP.NET Core .NET 10"]
      E["Endpoints + cookie de sessão + CSRF"]
      A["Application<br/>serviços e portas"]
      I["Infrastructure<br/>EF Core"]
      G["Integrations<br/>HTTP resiliente · MCP · REST · IA"]
    end
    S[("SQL Server 2022<br/>Express")]
  end
  R -- HTTPS --> C
  P -- HTTPS --> C
  C --> E --> A
  A --> I --> S
  A --> G
  G --> AN["API Anthropic"]
  G --> GO["Gorila (MCP)"]
  G --> X["Outras APIs REST"]
```

## Projetos e dependências

| Projeto | Responsabilidade | Depende de |
|---|---|---|
| `Consolidacao.Domain` | modelos, validações, erros de negócio | nada |
| `Consolidacao.Application` | portas (interfaces) e serviços: versões, dados, casos, exportação, IA, registro de integrações | Domain |
| `Consolidacao.Infrastructure` | `AppDbContext` (EF Core SQL Server), repositórios, migrações, banco em memória, injeção do bridge | Application |
| `Consolidacao.Integrations` | `ResilientHttp` (timeout, novas tentativas, disjuntor, log), cliente MCP, Gorila, REST genérica, `AnthropicProvider` (SDK oficial) | Application |
| `Consolidacao.Api` | `Program.cs` (composição), rotas, login por cookie, segurança, portal React em `wwwroot` | todos |
| `frontend/` | portal React: telas de gestão, consome a API | API (HTTP) |

## Modelo de dados (SQL Server)

| Tabela | Conteúdo | Chave / restrições |
|---|---|---|
| `app_versions` | versões da página HTML (`nvarchar(max)`) | `Id`; `Sha256` único; **uma ativa** (índice único filtrado `WHERE IsActive = 1`) |
| `kv_entries` | dados que a página guardava no navegador, por usuário | `(Owner, Key)` |
| `cases` | casos enviados ao Consolidador | `Id` (número do caso); `CHECK (ISJSON(Payload) = 1)` |
| `ai_requests` | uso da IA (sem conteúdo de documentos) | `Id` |
| `integration_logs` | chamadas às integrações | índice `(Integration, CreatedAt)` |
| `data_protection_keys` | chaves que assinam os cookies (sessões sobrevivem a reinícios) | `Id` |
| `__EFMigrationsHistory` | migrações aplicadas | — |

Concorrência: `MERGE ... WITH (HOLDLOCK)` para gravar casos e dados (10 gravações simultâneas → 1 linha,
versão 10, testado); ativação de versão em transação `SERIALIZABLE`.

## Segurança

- Login com senha (PBKDF2-SHA256, 100 mil iterações), cookie `HttpOnly` + `SameSite=Lax`, `Secure` atrás do HTTPS.
- Chaves de assinatura dos cookies no SQL Server (sessão continua válida depois de reiniciar ou com 2 instâncias).
- CSRF: toda escrita em `/api` exige `X-App-Csrf: 1`. Bloqueio após 5 senhas erradas por IP.
- Perfis `admin` e `user` (políticas do ASP.NET Core). Só admin envia versões, importa e testa integrações.
- Segredos só em variáveis de ambiente; o teste e2e confirma que a chave de IA nunca chega à página.
- Em produção a API não sobe sem senha forte e sem `DATABASE_CONNECTION`.
- O SQL Server não fica exposto na internet (porta 1433 não publicada no compose).

## Desempenho

O HTML da página (~10 MB) é lido do SQL Server de forma síncrona e mantido em cache por versão.
Medido: `/app` caiu de ~9 s para ~0,05 s; inicialização de ~12 s para ~2,4 s.

## Limitações (iguais à versão light)

- Só o que a página grava no `localStorage` e os casos enviados ao Consolidador são persistidos.
- A página carrega fontes e bibliotecas de CDNs públicas.
- Sincronização "último a gravar vence" por chave.
