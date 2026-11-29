# Arquitetura

## Visão geral

```mermaid
flowchart LR
  subgraph Navegador["Navegador (celular ou computador)"]
    P["Página Product Setup<br/>(HTML original, sem alterações)"]
    B["bridge.js<br/>window.claude · localStorage · casos"]
    P <--> B
  end
  subgraph Servidor["Servidor Node.js (Fastify)"]
    R["Rotas HTTP<br/>/app /admin /api/*"]
    A["Aplicação<br/>versões · dados · casos · IA · exportação"]
    PO["Portas (interfaces)"]
    R --> A --> PO
  end
  B -- "HTTPS + cookie de sessão" --> R
  PO --> DB[("PostgreSQL")]
  PO --> AI["API Anthropic (IA)"]
  PO --> G["Gorila (MCP)"]
  PO --> X["Outras APIs REST"]
```

**Por que a página não foi reescrita agora:** ela tem ~10 MB e três módulos aninhados. Reescrever tudo
em React antes de ter servidor, banco e login funcionando atrasaria o uso real. O servidor foi desenhado
para que uma reescrita futura da interface (React + TypeScript) use **as mesmas APIs** sem mudar nada
no back-end.

## Camadas

| Camada | Pasta | Depende de |
|---|---|---|
| Apresentação | `public/`, página HTML, `src/app.ts` (rotas) | aplicação |
| Aplicação | `src/application/services.ts` | domínio, portas |
| Domínio | `src/domain/` | nada |
| Persistência | `src/infrastructure/db` (PostgreSQL), `src/infrastructure/memory` | portas |
| Integrações | `src/integrations/` (HTTP resiliente, MCP, Gorila, REST, Anthropic) | portas |
| Autenticação | `src/auth/` | domínio |
| Infraestrutura | `Dockerfile`, `docker-compose.yml`, `Procfile`, `render.yaml` | — |

`src/compose.ts` é o único arquivo que escolhe implementações concretas. Trocar o PostgreSQL por
outro banco (ex.: Azure SQL) é escrever outro adaptador de `ports/repositories.ts` e mudar uma linha ali.
Os testes de integração rodam o mesmo conjunto contra PostgreSQL **e** contra o banco em memória,
provando que os adaptadores são intercambiáveis.

## Fluxo do bridge

```mermaid
sequenceDiagram
  participant N as Navegador
  participant S as Servidor
  participant D as PostgreSQL
  N->>S: GET /app (cookie)
  S->>D: versão ativa + dados do usuário + casos
  S-->>N: HTML + window.__APP_BOOT__ + bridge.js
  Note over N: bridge restaura o localStorage<br/>ANTES da página ler
  N->>N: página grava no localStorage (iframe)
  N->>S: PUT /api/kv (agrupado, com nova tentativa se cair)
  S->>D: grava numa transação
  N->>S: PUT /api/cases/:id (caso enviado ao Consolidador)
  N->>S: POST /api/ai/json (OCR/extração)
  S->>S: chama a IA com a chave do servidor
```

## Modelo de dados

| Tabela | Conteúdo | Chave |
|---|---|---|
| `app_versions` | cada versão enviada da página; só uma ativa | `id`, `sha256` único |
| `kv_entries` | o que a página guardava no navegador, por usuário | `(owner, key)` |
| `cases` | casos enviados do Consultor (payload JSON) | `id` (número do caso) |
| `ai_requests` | log de uso da IA (sem conteúdo dos documentos) | `id` |
| `integration_logs` | log de chamadas às integrações | `id` |
| `schema_migrations` | migrações aplicadas | `version` |

**Concorrência:** gravações usam `INSERT … ON CONFLICT` com incremento de `version`; ativação de versão
usa transação com `FOR UPDATE` e índice único parcial (`WHERE is_active`). Testado com gravações simultâneas.

## Segurança

- Login com senha (hash scrypt), sessão em cookie `HttpOnly` assinado (HMAC-SHA256), validade configurável.
- Bloqueio após 5 senhas erradas por IP (15 min).
- Proteção CSRF: toda escrita em `/api` exige o cabeçalho `X-App-Csrf`.
- Perfis `admin` e `user`: só admin envia versões, importa dados e testa integrações.
- Segredos (IA, Gorila, APIs) só em variáveis de ambiente; nunca chegam ao navegador (verificado em teste).
- Em produção o servidor se recusa a subir sem `SESSION_SECRET`, `ADMIN_PASSWORD` forte e `DATABASE_URL`.

## Limitações conhecidas

- Só o que a página grava no `localStorage` e os casos enviados ao Consolidador são persistidos.
  Outras alterações que a página mantém só em memória (ex.: status de casos de demonstração) continuam
  voltando ao estado original ao recarregar — isso só muda reescrevendo essas telas.
- A página carrega fontes e bibliotecas (pdf.js, JSZip) de CDNs públicas; sem internet elas falham.
- Sincronização é "último a gravar vence" por chave. Não há edição simultânea do mesmo dado em dois aparelhos.
