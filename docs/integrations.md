# Integrações (APIs e MCP)

Todas as integrações implementam a mesma interface (`src/ports/integrations.ts`) e passam pela mesma
base resiliente (`src/integrations/http/resilient.ts`): **timeout**, **nova tentativa** só em erro
transitório (rede, 429, 5xx), **disjuntor** (5 falhas seguidas → pausa de 30 s) e **log** em
`integration_logs`. A aplicação só as conhece pelo nome, via `IntegrationRegistry`.

Estado e teste de cada uma: tela **/admin** → "Integrações", ou `GET /api/integrations` e
`POST /api/integrations/{nome}/check`.

## IA (Anthropic)

- Variáveis: `ANTHROPIC_API_KEY` (obrigatória para ativar), `AI_MODEL` (padrão `claude-opus-5-5`),
  `AI_EFFORT` (padrão `medium`), `AI_MAX_TOKENS`, `AI_TIMEOUT_MS`, `AI_MAX_IMAGES`.
- A página chama `window.claude.use("sample").json(prompt, {images})`; o bridge envia para
  `POST /api/ai/json`; o servidor chama a API de Messages em streaming e devolve o JSON.
- Se o modelo recusar por política, a API tenta automaticamente o modelo de reserva recomendado
  (`fallbacks: "default"`).
- Sem chave, a IA fica desativada e a página mostra "indisponível" (comportamento que ela já tinha).
- **Custo:** cobrança por uso na conta da Anthropic. Só ative com autorização.

## Gorila (MCP) — começa desativada

| Variável | Padrão | Observação |
|---|---|---|
| `GORILA_ENABLED` | `false` | Ligar só depois de testar |
| `GORILA_MCP_URL` | `https://core.gorila.com.br/mcp` | |
| `GORILA_WEBKEY` | — | Fica só no servidor |
| `GORILA_AUTH_HEADER` | `Authorization` | **Confirmar com a documentação da Gorila** |
| `GORILA_AUTH_SCHEME` | `Bearer` | Vazio = envia só a WebKey (ex.: `X-Api-Key: <webkey>`) |

Para ativar:
1. Defina `GORILA_WEBKEY` e, se a Gorila indicar outro formato, `GORILA_AUTH_HEADER`/`GORILA_AUTH_SCHEME`.
2. `GORILA_ENABLED=true` e reinicie.
3. Em /admin clique **Testar** na linha "gorila": o servidor faz `initialize` + `tools/list` e mostra
   as ferramentas que a Gorila oferece.
4. Chamar uma ferramenta: `POST /api/integrations/gorila/call/{ferramenta}` com os argumentos em JSON (admin).

Nenhuma regra de negócio da Gorila foi inventada. Ligar as telas da página às ferramentas da Gorila
é um passo seguinte, depois de saber quais ferramentas existem.

## Adicionar outro servidor MCP

Em `src/compose.ts`:

```ts
integrations.register(new McpIntegration({
  name: "outro-mcp",
  url: config.OUTRO_MCP_URL,
  enabled: true,
  auth: process.env.OUTRO_MCP_TOKEN ? { type: "header", header: "Authorization", scheme: "Bearer", secret: process.env.OUTRO_MCP_TOKEN } : null,
  timeoutMs: 20000,
  log: integrationLog,
}));
```

Cada servidor MCP tem sua própria autenticação; nada presume que todos usam o mesmo mecanismo.

## Adicionar uma API REST sem programar

Variável `EXTRA_INTEGRATIONS` (JSON). O segredo é o **nome** de outra variável de ambiente:

```json
[{
  "name": "cotacoes",
  "baseUrl": "https://api.exemplo.com",
  "auth": { "type": "header", "header": "Authorization", "scheme": "Bearer", "secretEnv": "COTACOES_TOKEN" },
  "healthPath": "/health",
  "timeoutMs": 15000,
  "operations": { "buscar": { "method": "GET", "path": "/v1/ativos/{codigo}" } }
}]
```

Chamada: `POST /api/integrations/cotacoes/call/buscar` com `{"codigo":"PETR4"}`.

## Autenticação de usuários

`src/auth/auth.ts` define `AuthProvider`. Hoje: `EnvUsersProvider` (`ADMIN_USER`/`ADMIN_PASSWORD` e
`AUTH_USERS="nome:senha:perfil,..."`). Para Microsoft Entra ID ou uma API de validação de usuários,
escreve-se outro provedor e troca-se em `src/compose.ts`; rotas e sessão não mudam.
