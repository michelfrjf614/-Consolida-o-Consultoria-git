using System.Diagnostics;
using System.Text.Json.Nodes;
using Consolidacao.Application;
using Consolidacao.Domain;
using Consolidacao.Integrations.Http;

namespace Consolidacao.Integrations.Mcp;

public sealed record McpIntegrationOptions(string Name, string Url, bool Enabled, McpAuth? Auth, TimeSpan Timeout, string? DisabledNote = null);

/// <summary>Adaptador genérico para qualquer servidor MCP.</summary>
public sealed class McpIntegration : IIntegration
{
    private readonly McpIntegrationOptions _o;
    private readonly ResilientHttp _http;
    private readonly McpClient? _client;
    private string? _lastCheckAt;
    private readonly SemaphoreSlim _lock = new(1, 1);

    public McpIntegration(McpIntegrationOptions o, HttpClient http, IntegrationLogger? log = null)
    {
        _o = o;
        _http = new ResilientHttp(http, o.Name, o.Timeout, retries: 1, new CircuitBreaker(5, TimeSpan.FromSeconds(30)), log);
        if (o.Auth is not null) _client = new McpClient(o.Url, o.Auth, _http);
    }

    public string Name => _o.Name;
    public string Kind => "mcp";

    public IntegrationStatus Status()
    {
        var configured = _o.Auth is not null;
        var note = !_o.Enabled ? _o.DisabledNote ?? "Desativada na configuração." : !configured ? "Credencial não configurada." : null;
        return new IntegrationStatus(Name, Kind, _o.Enabled, configured, note, _http.Breaker.State, _http.LastError, _lastCheckAt);
    }

    private McpClient Ready()
    {
        if (!_o.Enabled) throw DomainException.Unavailable($"A integração {Name} está desativada.");
        return _client ?? throw DomainException.Unavailable($"A integração {Name} não tem credencial configurada.");
    }

    public async Task<IntegrationCheckResult> CheckAsync(CancellationToken ct = default)
    {
        var c = Ready();
        await _lock.WaitAsync(ct);
        try
        {
            var sw = Stopwatch.StartNew();
            _lastCheckAt = DateTimeOffset.UtcNow.ToString("o");
            c.Reset();
            var init = await c.InitializeAsync(ct);
            var tools = await c.ListToolsAsync(ct);
            return new IntegrationCheckResult(true, sw.ElapsedMilliseconds, new
            {
                protocolVersion = init["protocolVersion"]?.ToString(),
                serverInfo = c.ServerInfo,
                tools = tools.Select(t => new { name = t.Name, description = t.Description }),
            });
        }
        finally { _lock.Release(); }
    }

    public async Task<object?> CallAsync(string operation, JsonObject args, CancellationToken ct = default)
    {
        var c = Ready();
        await _lock.WaitAsync(ct);
        try { return await c.CallToolAsync(operation, args, ct); }
        finally { _lock.Release(); }
    }
}
