namespace Consolidacao.Api;

/// <summary>
/// Toda a configuração vem de variáveis de ambiente (mesmos nomes da versão light, quando existem).
/// Nenhum segredo fica no código, na página ou no navegador.
/// </summary>
public sealed record Settings
{
    public required bool Production { get; init; }
    public string? DatabaseConnection { get; init; }
    public required string AdminUser { get; init; }
    public required string AdminPassword { get; init; }
    public string? AuthUsers { get; init; }
    public double SessionTtlHours { get; init; } = 12;
    public required string AppHtmlPath { get; init; }

    public bool AiEnabled { get; init; } = true;
    public string? AnthropicApiKey { get; init; }
    public string? AnthropicBaseUrl { get; init; }
    public string AiModel { get; init; } = "claude-opus-5-5";
    public string AiEffort { get; init; } = "medium";
    public int AiMaxTokens { get; init; } = 16000;
    public int AiTimeoutMs { get; init; } = 120000;
    public int AiMaxImages { get; init; } = 20;

    public bool GorilaEnabled { get; init; }
    public string GorilaUrl { get; init; } = "https://core.gorila.com.br/mcp";
    public string? GorilaWebKey { get; init; }
    public string GorilaAuthHeader { get; init; } = "Authorization";
    public string? GorilaAuthScheme { get; init; } = "Bearer";
    public int GorilaTimeoutMs { get; init; } = 20000;

    public string? ExtraIntegrations { get; init; }
    public List<string> InsecureDefaults { get; init; } = [];

    private static bool Bool(string? v, bool def) =>
        string.IsNullOrEmpty(v) ? def : v.ToLowerInvariant() is "1" or "true" or "yes" or "sim" or "on";

    private static int Int(string? v, int def, string name) =>
        string.IsNullOrEmpty(v) ? def : int.TryParse(v, out var n) && n > 0 ? n : throw new InvalidOperationException($"Configuração inválida: {name} precisa ser um número positivo.");

    public static Settings From(IConfiguration c, bool production)
    {
        string? S(string k) => string.IsNullOrWhiteSpace(c[k]) ? null : c[k];
        var insecure = new List<string>();

        var pwd = S("ADMIN_PASSWORD");
        if (pwd is null)
        {
            if (production) throw new InvalidOperationException("ADMIN_PASSWORD é obrigatório em produção.");
            pwd = "admin";
            insecure.Add("ADMIN_PASSWORD");
        }
        if (production && pwd.Length < 10) throw new InvalidOperationException("ADMIN_PASSWORD precisa ter pelo menos 10 caracteres em produção.");
        var db = S("DATABASE_CONNECTION");
        if (production && db is null) throw new InvalidOperationException("DATABASE_CONNECTION é obrigatório em produção (sem banco, nada seria salvo).");

        var effort = (S("AI_EFFORT") ?? "medium").ToLowerInvariant();
        if (effort is not ("low" or "medium" or "high" or "xhigh" or "max")) throw new InvalidOperationException("Configuração inválida: AI_EFFORT (low, medium, high, xhigh ou max).");

        return new Settings
        {
            Production = production,
            DatabaseConnection = db,
            AdminUser = S("ADMIN_USER") ?? "admin",
            AdminPassword = pwd,
            AuthUsers = S("AUTH_USERS"),
            SessionTtlHours = double.TryParse(S("SESSION_TTL_HOURS"), System.Globalization.CultureInfo.InvariantCulture, out var h) && h > 0 ? h : 12,
            AppHtmlPath = S("APP_HTML_PATH") ?? "app-html/app.html",
            AiEnabled = Bool(S("AI_ENABLED"), true),
            AnthropicApiKey = S("ANTHROPIC_API_KEY"),
            AnthropicBaseUrl = S("ANTHROPIC_BASE_URL"),
            AiModel = S("AI_MODEL") ?? "claude-opus-5-5",
            AiEffort = effort,
            AiMaxTokens = Int(S("AI_MAX_TOKENS"), 16000, "AI_MAX_TOKENS"),
            AiTimeoutMs = Int(S("AI_TIMEOUT_MS"), 120000, "AI_TIMEOUT_MS"),
            AiMaxImages = Int(S("AI_MAX_IMAGES"), 20, "AI_MAX_IMAGES"),
            GorilaEnabled = Bool(S("GORILA_ENABLED"), false),
            GorilaUrl = S("GORILA_MCP_URL") ?? "https://core.gorila.com.br/mcp",
            GorilaWebKey = S("GORILA_WEBKEY"),
            GorilaAuthHeader = S("GORILA_AUTH_HEADER") ?? "Authorization",
            // Vazio explícito = sem prefixo (ex.: X-Api-Key: <webkey>)
            GorilaAuthScheme = c["GORILA_AUTH_SCHEME"] is { } sch ? sch : "Bearer",
            GorilaTimeoutMs = Int(S("GORILA_TIMEOUT_MS"), 20000, "GORILA_TIMEOUT_MS"),
            ExtraIntegrations = S("EXTRA_INTEGRATIONS"),
            InsecureDefaults = insecure,
        };
    }
}
