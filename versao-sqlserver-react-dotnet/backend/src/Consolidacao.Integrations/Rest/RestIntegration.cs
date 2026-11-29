using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Consolidacao.Application;
using Consolidacao.Domain;
using Consolidacao.Integrations.Http;

namespace Consolidacao.Integrations.Rest;

public sealed record RestAuth(string Type, string? Header = null, string? Scheme = null, string? SecretEnv = null);
public sealed record RestOperation(string Method, string Path);
public sealed record RestConfig(string Name, string BaseUrl, bool Enabled, int TimeoutMs, RestAuth Auth, string HealthPath, Dictionary<string, RestOperation> Operations);

/// <summary>
/// Integração REST genérica configurada por JSON (EXTRA_INTEGRATIONS) — mesmo formato da versão light.
/// A credencial é o NOME de uma variável de ambiente, nunca o valor.
/// </summary>
public sealed partial class RestIntegration : IIntegration
{
    private readonly RestConfig _cfg;
    private readonly ResilientHttp _http;
    private readonly string? _secret;
    private string? _lastCheckAt;

    public RestIntegration(RestConfig cfg, Func<string, string?> env, HttpClient http, IntegrationLogger? log = null)
    {
        _cfg = cfg;
        _secret = cfg.Auth.Type == "header" && cfg.Auth.SecretEnv is not null ? env(cfg.Auth.SecretEnv) : null;
        _http = new ResilientHttp(http, cfg.Name, TimeSpan.FromMilliseconds(cfg.TimeoutMs), 1, new CircuitBreaker(), log);
    }

    public string Name => _cfg.Name;
    public string Kind => "rest";
    private bool Configured => _cfg.Auth.Type == "none" || !string.IsNullOrEmpty(_secret);

    public IntegrationStatus Status() => new(Name, Kind, _cfg.Enabled, Configured,
        !_cfg.Enabled ? "Desativada na configuração." : !Configured ? "Credencial não configurada." : null,
        _http.Breaker.State, _http.LastError, _lastCheckAt);

    private void Guard()
    {
        if (!_cfg.Enabled) throw DomainException.Unavailable($"A integração {Name} está desativada.");
        if (!Configured) throw DomainException.Unavailable($"A integração {Name} não tem credencial configurada.");
    }

    private HttpRequestMessage Req(HttpMethod m, Uri url, string? json = null)
    {
        var r = new HttpRequestMessage(m, url);
        r.Headers.TryAddWithoutValidation("Accept", "application/json");
        if (_cfg.Auth.Type == "header" && _secret is not null)
            r.Headers.TryAddWithoutValidation(_cfg.Auth.Header!, string.IsNullOrEmpty(_cfg.Auth.Scheme) ? _secret : $"{_cfg.Auth.Scheme} {_secret}");
        if (json is not null) r.Content = new StringContent(json, Encoding.UTF8, "application/json");
        return r;
    }

    public async Task<IntegrationCheckResult> CheckAsync(CancellationToken ct = default)
    {
        Guard();
        var sw = Stopwatch.StartNew();
        _lastCheckAt = DateTimeOffset.UtcNow.ToString("o");
        var url = new Uri(new Uri(_cfg.BaseUrl), _cfg.HealthPath);
        using var res = await _http.SendAsync("health", () => Req(HttpMethod.Get, url), ct);
        return new IntegrationCheckResult(true, sw.ElapsedMilliseconds, new { status = (int)res.StatusCode });
    }

    [GeneratedRegex(@"\{(\w+)\}")]
    private static partial Regex Placeholder();

    public async Task<object?> CallAsync(string operation, JsonObject args, CancellationToken ct = default)
    {
        Guard();
        if (!_cfg.Operations.TryGetValue(operation, out var op)) throw DomainException.NotFound($"Operação {operation} não existe em {Name}.");
        var rest = (JsonObject)args.DeepClone();
        var path = Placeholder().Replace(op.Path, m =>
        {
            var k = m.Groups[1].Value;
            var v = rest[k] ?? throw DomainException.Invalid($"Parâmetro obrigatório ausente: {k}");
            rest.Remove(k);
            return Uri.EscapeDataString(v is JsonValue jv && jv.TryGetValue<string>(out var s) ? s : v.ToJsonString());
        });
        var ub = new UriBuilder(new Uri(new Uri(_cfg.BaseUrl), path));
        var method = new HttpMethod(op.Method);
        string? body = null;
        if (method == HttpMethod.Get || method == HttpMethod.Delete)
        {
            var q = string.Join("&", rest.Select(kv => $"{Uri.EscapeDataString(kv.Key)}={Uri.EscapeDataString(kv.Value is JsonValue jv && jv.TryGetValue<string>(out var s) ? s : kv.Value?.ToJsonString() ?? "")}"));
            if (q.Length > 0) ub.Query = q;
        }
        else body = rest.ToJsonString();
        using var res = await _http.SendAsync(operation, () => Req(method, ub.Uri, body), ct);
        var text = await res.Content.ReadAsStringAsync(ct);
        try { return string.IsNullOrEmpty(text) ? null : JsonNode.Parse(text); }
        catch (JsonException) { throw DomainException.Upstream($"{Name} respondeu algo que não é JSON."); }
    }

    [GeneratedRegex("^[a-z][a-z0-9-]{1,40}$")]
    private static partial Regex NamePattern();

    /// <summary>Lê EXTRA_INTEGRATIONS. Configuração inválida impede o servidor de subir (com mensagem clara).</summary>
    public static IReadOnlyList<RestConfig> ParseConfigs(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        JsonNode? root;
        try { root = JsonNode.Parse(json); }
        catch (JsonException) { throw new InvalidOperationException("EXTRA_INTEGRATIONS não é um JSON válido."); }
        if (root is not JsonArray arr) throw new InvalidOperationException("EXTRA_INTEGRATIONS inválido: esperado uma lista.");
        return arr.Select((n, i) =>
        {
            string Err(string f) => $"EXTRA_INTEGRATIONS inválido: {i}.{f}";
            var name = n?["name"]?.GetValue<string>() ?? throw new InvalidOperationException(Err("name"));
            if (!NamePattern().IsMatch(name)) throw new InvalidOperationException(Err("name") + " (use letras minúsculas, números e hífen)");
            var baseUrl = n["baseUrl"]?.GetValue<string>() ?? "";
            if (!Uri.TryCreate(baseUrl, UriKind.Absolute, out var u) || (u.Scheme != "https" && u.Scheme != "http")) throw new InvalidOperationException(Err("baseUrl"));
            var authNode = n["auth"] as JsonObject;
            var authType = authNode?["type"]?.GetValue<string>() ?? "none";
            if (authType is not ("none" or "header")) throw new InvalidOperationException(Err("auth.type"));
            var auth = new RestAuth(authType, authNode?["header"]?.GetValue<string>(), authNode?["scheme"]?.GetValue<string>(), authNode?["secretEnv"]?.GetValue<string>());
            if (authType == "header" && (auth.Header is null || auth.SecretEnv is null)) throw new InvalidOperationException(Err("auth"));
            var ops = new Dictionary<string, RestOperation>();
            if (n["operations"] is JsonObject o)
                foreach (var (k, v) in o)
                {
                    var m = v?["method"]?.GetValue<string>()?.ToUpperInvariant();
                    if (m is not ("GET" or "POST" or "PUT" or "PATCH" or "DELETE")) throw new InvalidOperationException(Err($"operations.{k}.method"));
                    ops[k] = new RestOperation(m, v!["path"]?.GetValue<string>() ?? throw new InvalidOperationException(Err($"operations.{k}.path")));
                }
            return new RestConfig(name, baseUrl, n["enabled"]?.GetValue<bool>() ?? true, n["timeoutMs"]?.GetValue<int>() ?? 15000, auth, n["healthPath"]?.GetValue<string>() ?? "/", ops);
        }).ToList();
    }
}
