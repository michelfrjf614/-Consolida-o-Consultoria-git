using System.Net.Http.Headers;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Consolidacao.Domain;
using Consolidacao.Integrations.Http;

namespace Consolidacao.Integrations.Mcp;

/// <summary>Autenticação plugável: cada servidor MCP pode usar um mecanismo diferente.</summary>
public abstract record McpAuth
{
    public sealed record None : McpAuth;
    public sealed record Header(string Name, string? Scheme, string Secret) : McpAuth;

    public void Apply(HttpRequestMessage req)
    {
        if (this is not Header h) return;
        var value = string.IsNullOrEmpty(h.Scheme) ? h.Secret : $"{h.Scheme} {h.Secret}";
        req.Headers.TryAddWithoutValidation(h.Name, value);
    }
}

public sealed record McpTool(string Name, string? Description);

/// <summary>
/// Cliente MCP sobre "Streamable HTTP" (JSON-RPC 2.0 via POST; resposta em JSON ou stream SSE).
/// Transporte (ResilientHttp), autenticação (McpAuth) e negócio (adaptadores) ficam separados.
/// </summary>
public sealed partial class McpClient(string url, McpAuth auth, ResilientHttp http, string clientName = "consolidacao-consultoria", string clientVersion = "0.2.0")
{
    public const string ProtocolVersion = "2025-06-18";
    private string? _sessionId;
    private string? _protocol;
    private int _nextId = 1;

    public bool Initialized => _protocol is not null;
    public JsonNode? ServerInfo { get; private set; }

    [GeneratedRegex(@"^[A-Za-z0-9_.:-]{1,128}$")]
    private static partial Regex ToolName();

    private HttpRequestMessage Build(string body)
    {
        var req = new HttpRequestMessage(HttpMethod.Post, url) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("text/event-stream"));
        auth.Apply(req);
        if (_sessionId is not null) req.Headers.TryAddWithoutValidation("Mcp-Session-Id", _sessionId);
        if (_protocol is not null) req.Headers.TryAddWithoutValidation("MCP-Protocol-Version", _protocol);
        return req;
    }

    private async Task<JsonNode?> RpcAsync(string method, JsonNode? @params, bool notification, CancellationToken ct)
    {
        int? id = notification ? null : _nextId++;
        var msg = new JsonObject { ["jsonrpc"] = "2.0", ["method"] = method };
        if (id is not null) msg["id"] = id;
        if (@params is not null) msg["params"] = @params;
        var body = msg.ToJsonString();
        using var res = await http.SendAsync(method, () => Build(body), ct);
        if (res.Headers.TryGetValues("mcp-session-id", out var sid)) _sessionId = sid.FirstOrDefault();
        if (notification) return null;
        var reply = await ReadResponseAsync(res, id!.Value, ct);
        if (reply["error"] is JsonObject err) throw DomainException.Upstream($"MCP {method}: {err["message"]}", new { code = err["code"]?.ToString() });
        return reply["result"];
    }

    public async Task<JsonObject> InitializeAsync(CancellationToken ct = default)
    {
        var r = await RpcAsync("initialize", new JsonObject
        {
            ["protocolVersion"] = ProtocolVersion,
            ["capabilities"] = new JsonObject(),
            ["clientInfo"] = new JsonObject { ["name"] = clientName, ["version"] = clientVersion },
        }, false, ct) as JsonObject;
        var pv = r?["protocolVersion"] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
        if (pv is null) throw DomainException.Upstream("Resposta de initialize inválida (sem protocolVersion).");
        _protocol = pv;
        ServerInfo = r!["serverInfo"]?.DeepClone();
        await RpcAsync("notifications/initialized", null, true, ct);
        return r;
    }

    public async Task<IReadOnlyList<McpTool>> ListToolsAsync(CancellationToken ct = default)
    {
        if (!Initialized) await InitializeAsync(ct);
        var r = await RpcAsync("tools/list", new JsonObject(), false, ct);
        if (r?["tools"] is not JsonArray tools) throw DomainException.Upstream("Resposta de tools/list inválida.");
        return tools.OfType<JsonObject>()
            .Where(t => t["name"] is JsonValue)
            .Select(t => new McpTool(t["name"]!.GetValue<string>(), t["description"]?.GetValue<string>()))
            .ToList();
    }

    public async Task<JsonObject> CallToolAsync(string name, JsonObject args, CancellationToken ct = default)
    {
        if (!ToolName().IsMatch(name)) throw DomainException.Invalid("Nome de ferramenta inválido.");
        if (!Initialized) await InitializeAsync(ct);
        var r = await RpcAsync("tools/call", new JsonObject { ["name"] = name, ["arguments"] = args.DeepClone() }, false, ct) as JsonObject;
        if (r?["content"] is not JsonArray) throw DomainException.Upstream("Resposta de tools/call inválida.");
        if (r["isError"] is JsonValue e && e.TryGetValue<bool>(out var isErr) && isErr)
            throw DomainException.Upstream($"A ferramenta {name} retornou erro.", r["content"]?.ToJsonString());
        return r;
    }

    public void Reset()
    {
        _sessionId = null;
        _protocol = null;
    }

    /// <summary>Lê a resposta JSON-RPC, seja JSON puro, seja um stream SSE com vários eventos.</summary>
    public static async Task<JsonObject> ReadResponseAsync(HttpResponseMessage res, int id, CancellationToken ct = default)
    {
        var ct0 = res.Content.Headers.ContentType?.MediaType ?? "";
        var text = await res.Content.ReadAsStringAsync(ct);
        var candidates = new List<JsonNode?>();
        if (ct0.Contains("text/event-stream"))
        {
            foreach (var block in Regex.Split(text, @"\r?\n\r?\n"))
            {
                var data = string.Join("\n", block.Split('\n').Select(l => l.TrimEnd('\r')).Where(l => l.StartsWith("data:")).Select(l => l[5..].TrimStart()));
                if (data.Length == 0) continue;
                try { candidates.Add(JsonNode.Parse(data)); } catch (System.Text.Json.JsonException) { /* evento não-JSON */ }
            }
        }
        else
        {
            try { candidates.Add(JsonNode.Parse(text)); }
            catch (System.Text.Json.JsonException) { throw DomainException.Upstream("Resposta do servidor MCP não é JSON."); }
        }
        var flat = candidates.SelectMany(c => c is JsonArray a ? a.AsEnumerable() : [c]).OfType<JsonObject>();
        return flat.FirstOrDefault(m => m["jsonrpc"]?.ToString() == "2.0" && m["id"] is JsonValue v && v.TryGetValue<int>(out var n) && n == id)
               ?? throw DomainException.Upstream("O servidor MCP não respondeu à requisição.");
    }
}
