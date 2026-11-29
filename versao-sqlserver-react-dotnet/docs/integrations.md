# Integrações — versão SQL Server · React · .NET

Mesmas variáveis e o mesmo comportamento da versão light ([../../versao-light/docs/integrations.md](../../versao-light/docs/integrations.md)).
Diferenças da implementação em C#:

| Item | Onde | Observação |
|---|---|---|
| Base resiliente | `Integrations/Http/ResilientHttp.cs` | timeout por `CancellationToken`, novas tentativas só em rede/429/5xx, disjuntor, log em `integration_logs` |
| MCP | `Integrations/Mcp/McpClient.cs` | JSON-RPC sobre "Streamable HTTP", resposta JSON ou SSE, sessão `Mcp-Session-Id` |
| Gorila | `Integrations/Gorila/Gorila.cs` | desativada por padrão; WebKey só no servidor; cabeçalho configurável |
| REST | `Integrations/Rest/RestIntegration.cs` | `EXTRA_INTEGRATIONS` no mesmo formato JSON da versão light |
| IA | `Integrations/Ai/AnthropicProvider.cs` | **SDK oficial da Anthropic para C#**, modelo `claude-opus-5-5`, recusa por política com modelo de reserva automático (`fallbacks: "default"`) |
| Registro | `Application/Services.cs` (`IntegrationRegistry`) | a aplicação só conhece integrações pelo nome |

## Ativar a Gorila

No `.env`: `GORILA_WEBKEY=...`, ajuste `GORILA_AUTH_HEADER` / `GORILA_AUTH_SCHEME` conforme a documentação
da Gorila e `GORILA_ENABLED=true`. Reinicie (`docker compose up -d`) e use **Integrações → Testar** no portal.

## Adicionar outro servidor MCP

Em `Program.cs`, junto do registro da Gorila:

```csharp
reg.Register(new McpIntegration(
    new McpIntegrationOptions("outro-mcp", "https://exemplo/mcp", true,
        new McpAuth.Header("Authorization", "Bearer", Environment.GetEnvironmentVariable("OUTRO_MCP_TOKEN")!),
        TimeSpan.FromSeconds(20)),
    http, log));
```

## Autenticação de usuários (Entra ID no futuro)

`IAuthProvider` (Application) com a implementação `EnvUsersProvider` (Api). Para **Microsoft Entra ID**, o caminho
natural no ASP.NET Core é adicionar `Microsoft.Identity.Web` com OpenID Connect ao lado do cookie atual e
mapear os grupos do Entra para os perfis `admin`/`user`. As rotas não mudam.
