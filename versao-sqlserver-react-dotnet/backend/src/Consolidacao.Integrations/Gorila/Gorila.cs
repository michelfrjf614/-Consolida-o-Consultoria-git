using Consolidacao.Integrations.Http;
using Consolidacao.Integrations.Mcp;

namespace Consolidacao.Integrations.Gorila;

public sealed record GorilaOptions(bool Enabled, string Url, string? WebKey, string AuthHeader, string? AuthScheme, TimeSpan Timeout);

/// <summary>
/// Adaptador da Gorila (MCP em https://core.gorila.com.br/mcp).
/// - A WebKey fica só no servidor (GORILA_WEBKEY); nunca vai para o navegador.
/// - O formato do cabeçalho é configurável (GORILA_AUTH_HEADER / GORILA_AUTH_SCHEME), pois ainda não foi
///   confirmado com a documentação da Gorila.
/// - Começa DESATIVADA (GORILA_ENABLED=false) até a credencial ser fornecida e testada.
/// - Nenhuma regra de negócio foi inventada: expõe as ferramentas que o próprio MCP anuncia.
/// </summary>
public static class GorilaIntegration
{
    public static McpIntegration Create(GorilaOptions o, HttpClient http, IntegrationLogger? log = null) =>
        new(new McpIntegrationOptions(
                "gorila",
                o.Url,
                o.Enabled,
                string.IsNullOrEmpty(o.WebKey) ? null : new McpAuth.Header(o.AuthHeader, string.IsNullOrEmpty(o.AuthScheme) ? null : o.AuthScheme, o.WebKey),
                o.Timeout,
                "Desativada até a WebKey ser configurada e testada (GORILA_ENABLED=true)."),
            http, log);
}
