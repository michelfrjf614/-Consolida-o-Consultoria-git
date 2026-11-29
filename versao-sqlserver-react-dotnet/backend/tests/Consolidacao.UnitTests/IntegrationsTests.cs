using System.Net;
using System.Text;
using System.Text.Json.Nodes;
using Consolidacao.Domain;
using Consolidacao.Integrations.Ai;
using Consolidacao.Integrations.Gorila;
using Consolidacao.Integrations.Http;
using Consolidacao.Integrations.Mcp;
using Consolidacao.Integrations.Rest;

namespace Consolidacao.UnitTests;

/// <summary>HttpMessageHandler falso: responde com a função dada e registra as requisições.</summary>
internal sealed class FakeHandler(Func<HttpRequestMessage, string, Task<HttpResponseMessage>> respond) : HttpMessageHandler
{
    public List<(HttpRequestMessage Req, string Body)> Seen { get; } = [];
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        var body = request.Content is null ? "" : await request.Content.ReadAsStringAsync(ct);
        Seen.Add((request, body));
        return await respond(request, body);
    }
    public HttpClient Client() => new(this) { Timeout = Timeout.InfiniteTimeSpan };
}

internal static class FakeMcp
{
    public static FakeHandler Create(bool sse = false, string? expectAuthHeader = null, string? expectAuthValue = null) => new(async (req, body) =>
    {
        await Task.Yield();
        if (expectAuthHeader is not null && (!req.Headers.TryGetValues(expectAuthHeader, out var v) || v.First() != expectAuthValue))
            return new HttpResponseMessage(HttpStatusCode.Unauthorized);
        var msg = JsonNode.Parse(body)!.AsObject();
        if (msg["id"] is null) return new HttpResponseMessage(HttpStatusCode.Accepted);
        var method = msg["method"]!.GetValue<string>();
        JsonNode result = method switch
        {
            "initialize" => JsonNode.Parse("""{"protocolVersion":"2025-06-18","serverInfo":{"name":"fake"},"capabilities":{}}""")!,
            "tools/list" => JsonNode.Parse("""{"tools":[{"name":"posicoes","description":"lista posições"}]}""")!,
            _ => new JsonObject
            {
                ["content"] = new JsonArray(new JsonObject { ["type"] = "text", ["text"] = $"ok {msg["params"]!["name"]}" }),
                ["isError"] = msg["params"]!["name"]!.GetValue<string>() == "falha",
            },
        };
        var reply = new JsonObject { ["jsonrpc"] = "2.0", ["id"] = msg["id"]!.DeepClone(), ["result"] = result }.ToJsonString();
        var res = new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = sse
                ? new StringContent($"event: message\ndata: {{\"jsonrpc\":\"2.0\",\"method\":\"notifications/progress\"}}\n\nevent: message\ndata: {reply}\n\n", Encoding.UTF8, "text/event-stream")
                : new StringContent(reply, Encoding.UTF8, "application/json"),
        };
        res.Headers.Add("mcp-session-id", "s-1");
        return res;
    });
}

public class ResilientHttpTests
{
    private static HttpRequestMessage Get() => new(HttpMethod.Get, "http://x/");

    [Fact]
    public async Task Abre_o_disjuntor_apos_falhas_seguidas()
    {
        var now = DateTimeOffset.UnixEpoch;
        var b = new CircuitBreaker(2, TimeSpan.FromSeconds(1), () => now);
        var h = new FakeHandler((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.InternalServerError)));
        var http = new ResilientHttp(h.Client(), "x", TimeSpan.FromSeconds(1), 0, b);
        Assert.Equal(ErrorCode.Upstream, (await Assert.ThrowsAsync<DomainException>(() => http.SendAsync("op", Get))).Code);
        Assert.Equal(ErrorCode.Upstream, (await Assert.ThrowsAsync<DomainException>(() => http.SendAsync("op", Get))).Code);
        Assert.Equal(ErrorCode.Unavailable, (await Assert.ThrowsAsync<DomainException>(() => http.SendAsync("op", Get))).Code);
        now = now.AddSeconds(2);
        Assert.Equal("half-open", b.State);
    }

    [Fact]
    public async Task Respeita_o_timeout()
    {
        var h = new FakeHandler(async (_, _) => { await Task.Delay(5000); return new HttpResponseMessage(HttpStatusCode.OK); });
        var http = new ResilientHttp(h.Client(), "lenta", TimeSpan.FromMilliseconds(100), 0);
        Assert.Contains("sem resposta", (await Assert.ThrowsAsync<DomainException>(() => http.SendAsync("op", Get))).Message);
    }

    [Fact]
    public async Task Tenta_de_novo_em_erro_transitorio_mas_nao_em_401()
    {
        var n = 0;
        var h = new FakeHandler((_, _) => Task.FromResult(++n == 1 ? new HttpResponseMessage(HttpStatusCode.ServiceUnavailable) : new HttpResponseMessage(HttpStatusCode.OK)));
        using var res = await new ResilientHttp(h.Client(), "x", TimeSpan.FromSeconds(2), 1).SendAsync("op", Get);
        Assert.Equal(2, n);
        var m = 0;
        var h2 = new FakeHandler((_, _) => { m++; return Task.FromResult(new HttpResponseMessage(HttpStatusCode.Unauthorized)); });
        Assert.Contains("autenticação", (await Assert.ThrowsAsync<DomainException>(() => new ResilientHttp(h2.Client(), "x", TimeSpan.FromSeconds(2), 3).SendAsync("op", Get))).Message);
        Assert.Equal(1, m);
    }

    [Fact]
    public async Task Registra_cada_chamada_no_log()
    {
        var logs = new List<string>();
        var h = new FakeHandler((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)));
        using var _ = await new ResilientHttp(h.Client(), "x", TimeSpan.FromSeconds(1), 0, log: (i, op, st, _, _) => logs.Add($"{op}:{st}")).SendAsync("buscar", Get);
        Assert.Equal(["buscar:ok"], logs);
    }
}

public class McpTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Initialize_list_e_call(bool sse)
    {
        var h = FakeMcp.Create(sse, "Authorization", "Bearer k");
        var c = new McpClient("http://mcp/", new McpAuth.Header("Authorization", "Bearer", "k"), new ResilientHttp(h.Client(), "m", TimeSpan.FromSeconds(2), 0));
        Assert.Equal(["posicoes"], (await c.ListToolsAsync()).Select(t => t.Name));
        var r = await c.CallToolAsync("posicoes", new JsonObject { ["conta"] = "1" });
        Assert.Equal("ok posicoes", r["content"]![0]!["text"]!.GetValue<string>());
        Assert.Equal(["initialize", "notifications/initialized", "tools/list", "tools/call"], h.Seen.Select(s => JsonNode.Parse(s.Body)!["method"]!.GetValue<string>()));
        Assert.Equal("s-1", h.Seen[2].Req.Headers.GetValues("Mcp-Session-Id").Single());
        Assert.Equal("2025-06-18", h.Seen[2].Req.Headers.GetValues("MCP-Protocol-Version").Single());
    }

    [Fact]
    public async Task Erro_da_ferramenta_e_nome_invalido()
    {
        var c = new McpClient("http://mcp/", new McpAuth.None(), new ResilientHttp(FakeMcp.Create().Client(), "m", TimeSpan.FromSeconds(2), 0));
        Assert.Contains("retornou erro", (await Assert.ThrowsAsync<DomainException>(() => c.CallToolAsync("falha", []))).Message);
        Assert.Contains("inválido", (await Assert.ThrowsAsync<DomainException>(() => c.CallToolAsync("nome inválido!", []))).Message);
    }

    [Fact]
    public async Task Resposta_sem_o_id_esperado_e_rejeitada()
    {
        var res = new HttpResponseMessage { Content = new StringContent("""{"jsonrpc":"2.0","id":99,"result":{}}""", Encoding.UTF8, "application/json") };
        Assert.Contains("não respondeu", (await Assert.ThrowsAsync<DomainException>(() => McpClient.ReadResponseAsync(res, 1))).Message);
    }
}

public class GorilaTests
{
    private static GorilaOptions Opt(bool enabled, string? key, string header = "Authorization", string? scheme = "Bearer") =>
        new(enabled, "http://gorila/mcp", key, header, scheme, TimeSpan.FromSeconds(2));

    [Fact]
    public async Task Desativada_por_padrao_e_nao_chama_a_rede()
    {
        var h = FakeMcp.Create();
        var g = GorilaIntegration.Create(Opt(false, null), h.Client());
        var st = g.Status();
        Assert.Equal(("gorila", false, false), (st.Name, st.Enabled, st.Configured));
        Assert.Equal(ErrorCode.Unavailable, (await Assert.ThrowsAsync<DomainException>(() => g.CheckAsync())).Code);
        Assert.Empty(h.Seen);
    }

    [Fact]
    public async Task Com_webkey_autentica_com_o_cabecalho_configurado()
    {
        var h = FakeMcp.Create(expectAuthHeader: "Authorization", expectAuthValue: "Bearer wk-123");
        var r = await GorilaIntegration.Create(Opt(true, "wk-123"), h.Client()).CheckAsync();
        Assert.True(r.Ok);
    }

    [Fact]
    public async Task Cabecalho_alternativo_sem_prefixo()
    {
        var h = FakeMcp.Create(expectAuthHeader: "X-Api-Key", expectAuthValue: "wk");
        await GorilaIntegration.Create(Opt(true, "wk", "X-Api-Key", ""), h.Client()).CheckAsync();
        Assert.False(h.Seen[0].Req.Headers.Contains("Authorization"));
    }

    [Fact]
    public async Task Outro_servidor_MCP_usa_o_mesmo_adaptador()
    {
        var other = new McpIntegration(new McpIntegrationOptions("outro", "http://o/", true, new McpAuth.None(), TimeSpan.FromSeconds(2)), FakeMcp.Create().Client());
        Assert.True((await other.CheckAsync()).Ok);
    }
}

public class RestTests
{
    [Fact]
    public async Task Monta_url_e_usa_segredo_da_variavel()
    {
        var cfg = RestIntegration.ParseConfigs("""[{"name":"cotacoes","baseUrl":"https://api.exemplo.com","auth":{"type":"header","header":"X-Key","secretEnv":"COT_KEY"},"operations":{"buscar":{"method":"GET","path":"/v1/ativos/{codigo}"}}}]""")[0];
        var h = new FakeHandler((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent("""{"preco":10}""") }));
        var i = new RestIntegration(cfg, k => k == "COT_KEY" ? "s3" : null, h.Client());
        var r = (JsonNode)(await i.CallAsync("buscar", new JsonObject { ["codigo"] = "PETR4", ["data"] = "2026-01-02" }))!;
        Assert.Equal(10, r["preco"]!.GetValue<int>());
        Assert.Equal("https://api.exemplo.com/v1/ativos/PETR4?data=2026-01-02", h.Seen[0].Req.RequestUri!.ToString());
        Assert.Equal("s3", h.Seen[0].Req.Headers.GetValues("X-Key").Single());
    }

    [Fact]
    public async Task Sem_a_variavel_do_segredo_fica_sem_credencial()
    {
        var cfg = RestIntegration.ParseConfigs("""[{"name":"xy","baseUrl":"https://a.b","auth":{"type":"header","header":"K","secretEnv":"NAO_EXISTE"}}]""")[0];
        var h = new FakeHandler((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)));
        var i = new RestIntegration(cfg, _ => null, h.Client());
        Assert.False(i.Status().Configured);
        await Assert.ThrowsAsync<DomainException>(() => i.CheckAsync());
        Assert.Empty(h.Seen);
    }

    [Fact]
    public void Configuracao_invalida_e_recusada()
    {
        Assert.Contains("JSON", Assert.Throws<InvalidOperationException>(() => RestIntegration.ParseConfigs("[{")).Message);
        Assert.Contains("inválido", Assert.Throws<InvalidOperationException>(() => RestIntegration.ParseConfigs("""[{"name":"X Y","baseUrl":"nada"}]""")).Message);
    }
}

public class AiParseTests
{
    [Fact]
    public void Extrai_json_mesmo_com_cercas_ou_texto_em_volta()
    {
        Assert.Equal(1, AnthropicProvider.ParseJsonLoose("```json\n{\"a\":1}\n```")!["a"]!.GetValue<int>());
        Assert.Equal("# x", AnthropicProvider.ParseJsonLoose("Segue: {\"markdown\":\"# x\"} fim")!["markdown"]!.GetValue<string>());
        Assert.Equal(2, AnthropicProvider.ParseJsonLoose("[1,2]")!.AsArray().Count);
        Assert.Contains("não devolveu", Assert.Throws<DomainException>(() => AnthropicProvider.ParseJsonLoose("sem json")).Message);
    }
}
