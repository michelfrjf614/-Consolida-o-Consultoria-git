using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.SqlClient;

namespace Consolidacao.IntegrationTests;

/*
 * Testes de integração: API HTTP real (Kestrel em memória) + SQL Server real.
 * Servidor: SQLSERVER_TEST_CONNECTION (ex.: Server=localhost,1433;User Id=sa;Password=...;TrustServerCertificate=True).
 * Cada execução cria um banco novo e o apaga no final. Sem a variável, os testes de SQL Server são pulados.
 * O mesmo cenário roda contra o banco em memória, provando que os adaptadores são intercambiáveis.
 */

public sealed class AppFactory(string? connection) : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder b)
    {
        b.UseSetting("ADMIN_PASSWORD", "senha-admin-1");
        b.UseSetting("AUTH_USERS", "ana:senha-ana-1:user");
        b.UseSetting("APP_HTML_PATH", "/nao/existe.html");
        b.UseSetting("ANTHROPIC_API_KEY", "");
        b.UseSetting("DATABASE_CONNECTION", connection ?? "");
    }

    public HttpClient Client() => CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });
}

public sealed class SqlServerDb : IAsyncLifetime
{
    public static readonly string? Server = Environment.GetEnvironmentVariable("SQLSERVER_TEST_CONNECTION");
    private readonly string _name = $"consolidacao_test_{Guid.NewGuid():N}";
    public string? Connection { get; private set; }

    public async Task InitializeAsync()
    {
        if (Server is null) return;
        await using var c = new SqlConnection(Server);
        await c.OpenAsync();
        await new SqlCommand($"CREATE DATABASE [{_name}]", c).ExecuteNonQueryAsync();
        Connection = new SqlConnectionStringBuilder(Server) { InitialCatalog = _name }.ConnectionString;
    }

    public async Task DisposeAsync()
    {
        if (Server is null) return;
        SqlConnection.ClearAllPools();
        await using var c = new SqlConnection(Server);
        await c.OpenAsync();
        await new SqlCommand($"ALTER DATABASE [{_name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{_name}]", c).ExecuteNonQueryAsync();
    }

    public async Task<T> ScalarAsync<T>(string sql)
    {
        await using var c = new SqlConnection(Connection);
        await c.OpenAsync();
        return (T)(await new SqlCommand(sql, c).ExecuteScalarAsync())!;
    }
}

internal static class H
{
    public static string Html(string s) => $"<!doctype html><html><head><title>{s}</title></head><body><p>{s}</p></body></html>";

    public static HttpRequestMessage Req(HttpMethod m, string url, object? json = null, bool csrf = true)
    {
        var r = new HttpRequestMessage(m, url);
        if (csrf) r.Headers.Add("X-App-Csrf", "1");
        if (json is not null) r.Content = JsonContent.Create(json);
        return r;
    }

    public static async Task<HttpClient> LoginAsync(AppFactory f, string user = "admin", string pass = "senha-admin-1")
    {
        var c = f.Client();
        var r = await c.SendAsync(Req(HttpMethod.Post, "/api/auth/login", new { username = user, password = pass }));
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var cookie = r.Headers.GetValues("Set-Cookie").Single(x => x.StartsWith("sid="));
        Assert.Contains("httponly", cookie, StringComparison.OrdinalIgnoreCase);
        return c;
    }

    public static async Task<JsonNode> Json(HttpResponseMessage r) => JsonNode.Parse(await r.Content.ReadAsStringAsync())!;

    public static JsonNode Boot(string page)
    {
        const string start = "window.__APP_BOOT__=";
        var i = page.IndexOf(start, StringComparison.Ordinal) + start.Length;
        return JsonNode.Parse(page[i..page.IndexOf(";</script>", i, StringComparison.Ordinal)])!;
    }

    public static Task<HttpResponseMessage> PutHtml(HttpClient c, string html, string label) =>
        c.SendAsync(new HttpRequestMessage(HttpMethod.Put, $"/api/app-versions?label={label}&filename=p.html")
        {
            Headers = { { "X-App-Csrf", "1" } },
            Content = new StringContent(html, Encoding.UTF8, "text/html"),
        });
}

/// <summary>Cenário completo da API, igual para os dois bancos.</summary>
public abstract class ApiScenario(Func<string?> connection)
{
    protected abstract bool Available { get; }

    [SkippableFact]
    public async Task Cenario_completo()
    {
        Skip.IfNot(Available, "SQLSERVER_TEST_CONNECTION não definido");
        await using var f = new AppFactory(connection());
        var anon = f.Client();

        // sem login: API 401, página /app redireciona para o login do portal React
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/kv")).StatusCode);
        var redir = await anon.GetAsync("/app");
        Assert.Equal(HttpStatusCode.Redirect, redir.StatusCode);
        Assert.StartsWith("/login", redir.Headers.Location!.OriginalString);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.SendAsync(H.Req(HttpMethod.Post, "/api/auth/login", new { username = "admin", password = "x" }))).StatusCode);

        var admin = await H.LoginAsync(f);
        var ana = await H.LoginAsync(f, "ana", "senha-ana-1");

        // CSRF
        Assert.Equal(HttpStatusCode.Forbidden, (await admin.SendAsync(H.Req(HttpMethod.Put, "/api/kv", new { changes = Array.Empty<object>() }, csrf: false))).StatusCode);

        // sem página: /app leva para a tela de versões
        var noPage = await admin.GetAsync("/app");
        Assert.Equal("/versoes?semPagina=1", noPage.Headers.Location!.OriginalString);

        // versões: só admin; duplicata reaproveitada; ativação
        Assert.Equal(HttpStatusCode.Forbidden, (await H.PutHtml(ana, H.Html("x"), "x")).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await H.PutHtml(admin, H.Html("V1"), "V1")).StatusCode);
        var v2 = await H.PutHtml(admin, H.Html("V2"), "V2");
        Assert.Equal(HttpStatusCode.Created, v2.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await H.PutHtml(admin, H.Html("V1"), "V1")).StatusCode);
        Assert.Contains("<p>V1</p>", await admin.GetStringAsync("/app"));
        var id2 = (await H.Json(v2))["version"]!["id"]!.GetValue<long>();
        await admin.SendAsync(H.Req(HttpMethod.Post, $"/api/app-versions/{id2}/activate"));
        Assert.Contains("<p>V2</p>", await admin.GetStringAsync("/app"));
        Assert.Equal(HttpStatusCode.BadRequest, (await H.PutHtml(admin, "não é html", "x")).StatusCode);

        // dados da página: por usuário, voltam injetados na página
        var kv = await admin.SendAsync(H.Req(HttpMethod.Put, "/api/kv", new { changes = new object[] { new { key = "catch1-soma-fav", value = """{"pages":["casos"]}""" }, new { key = "libCustom", value = "[]" } } }));
        Assert.Equal(2, (await H.Json(kv))["written"]!.GetValue<int>());
        Assert.Equal(2, (await H.Json(await admin.GetAsync("/api/kv")))["entries"]!.AsObject().Count);
        Assert.Empty((await H.Json(await ana.GetAsync("/api/kv")))["entries"]!.AsObject());
        var boot = H.Boot(await admin.GetStringAsync("/app"));
        Assert.Equal("""{"pages":["casos"]}""", boot["kv"]!["catch1-soma-fav"]!.GetValue<string>());
        Assert.False(boot["features"]!["ai"]!.GetValue<bool>());
        await admin.SendAsync(H.Req(HttpMethod.Put, "/api/kv", new { changes = new object[] { new { key = "libCustom", value = (string?)null } } }));
        Assert.Equal(["catch1-soma-fav"], (await H.Json(await admin.GetAsync("/api/kv")))["entries"]!.AsObject().Select(e => e.Key));

        // casos: criar, atualizar sem duplicar, aparecer na página e no portal
        Assert.Equal(HttpStatusCode.Created, (await admin.SendAsync(H.Req(HttpMethod.Put, "/api/cases/C1-9001", new { payload = new { id = "C1-9001", cli = "Cliente Teste", valor = 21383303.98 } }))).StatusCode);
        var again = await ana.SendAsync(H.Req(HttpMethod.Put, "/api/cases/C1-9001", new { payload = new { id = "C1-9001", cli = "Cliente Teste 2" } }));
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.Equal(2, (await H.Json(again))["version"]!.GetValue<int>());
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.SendAsync(H.Req(HttpMethod.Put, "/api/cases/C1-9002", new { payload = new { id = "OUTRO" } }))).StatusCode);
        var list = (await H.Json(await admin.GetAsync("/api/cases")))["cases"]!.AsArray();
        Assert.Single(list);
        Assert.Equal("Cliente Teste 2", list[0]!["clientName"]!.GetValue<string>());
        var detail = await H.Json(await admin.GetAsync("/api/cases/C1-9001"));
        Assert.Equal("Cliente Teste 2", detail["payload"]!["cli"]!.GetValue<string>());
        Assert.Equal(["C1-9001"], H.Boot(await ana.GetStringAsync("/app"))["cases"]!.AsArray().Select(c => c!["id"]!.GetValue<string>()));
        Assert.Equal(HttpStatusCode.Forbidden, (await ana.SendAsync(H.Req(HttpMethod.Delete, "/api/cases/C1-9001"))).StatusCode);

        // exportar e importar em outro servidor (memória): sem perda nem duplicidade
        var file = await H.Json(await admin.GetAsync("/api/export"));
        Assert.Equal("consolidacao-export", file["format"]!.GetValue<string>());
        await using (var other = new AppFactory(null))
        {
            var h = await H.LoginAsync(other);
            var dry = await H.Json(await h.SendAsync(H.Req(HttpMethod.Post, "/api/import?dryRun=1", file)));
            Assert.Equal(1, dry["cases"]!["new"]!.GetValue<int>());
            var imp = await H.Json(await h.SendAsync(H.Req(HttpMethod.Post, "/api/import", file)));
            Assert.Equal(1, imp["kv"]!["new"]!.GetValue<int>());
            var rep = await H.Json(await h.SendAsync(H.Req(HttpMethod.Post, "/api/import", file)));
            Assert.Equal(1, rep["cases"]!["unchanged"]!.GetValue<int>());
            file["kv"]![0]!["value"] = "adulterado";
            Assert.Equal(HttpStatusCode.BadRequest, (await h.SendAsync(H.Req(HttpMethod.Post, "/api/import", file))).StatusCode);
        }

        // IA desativada: 503 com o código que a página entende
        var ai = await admin.SendAsync(H.Req(HttpMethod.Post, "/api/ai/json", new { prompt = "x" }));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, ai.StatusCode);
        Assert.Equal("unavailable", (await H.Json(ai))["code"]!.GetValue<string>());

        // integrações: Gorila desativada; teste recusado sem chamar a rede
        var ints = (await H.Json(await admin.GetAsync("/api/integrations")))["integrations"]!.AsArray();
        Assert.Equal(("gorila", false, false), (ints[0]!["name"]!.GetValue<string>(), ints[0]!["enabled"]!.GetValue<bool>(), ints[0]!["configured"]!.GetValue<bool>()));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await admin.SendAsync(H.Req(HttpMethod.Post, "/api/integrations/gorila/check"))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.SendAsync(H.Req(HttpMethod.Post, "/api/integrations/nao-existe/check"))).StatusCode);

        // saúde e situação
        Assert.True((await H.Json(await anon.GetAsync("/healthz")))["ok"]!.GetValue<bool>());
        var sys = await H.Json(await admin.GetAsync("/api/system"));
        Assert.Equal("V2", sys["activeVersion"]!["label"]!.GetValue<string>());
        Assert.Equal(connection() is null ? "memory" : "sqlserver", sys["database"]!.GetValue<string>());
    }
}

public sealed class ApiOnMemory() : ApiScenario(() => null)
{
    protected override bool Available => true;
}

public sealed class ApiOnSqlServer(SqlServerDb db) : ApiScenario(() => db.Connection), IClassFixture<SqlServerDb>
{
    protected override bool Available => SqlServerDb.Server is not null;

    [SkippableFact]
    public async Task Concorrencia_e_restricoes_no_SQL_Server()
    {
        Skip.If(SqlServerDb.Server is null, "SQLSERVER_TEST_CONNECTION não definido");
        await using var f = new AppFactory(db.Connection);
        var c = await H.LoginAsync(f);

        // 10 gravações simultâneas no mesmo caso: 1 linha, versão 10
        await Task.WhenAll(Enumerable.Range(0, 10).Select(i =>
            c.SendAsync(H.Req(HttpMethod.Put, "/api/cases/C1-CONC", new { payload = new { id = "C1-CONC", i } }))));
        Assert.Equal(1, await db.ScalarAsync<int>("SELECT COUNT(*) FROM cases WHERE Id = 'C1-CONC'"));
        Assert.Equal(10, await db.ScalarAsync<int>("SELECT Version FROM cases WHERE Id = 'C1-CONC'"));

        // ativações simultâneas: só uma versão ativa (índice único filtrado)
        var ids = new List<long>();
        foreach (var s in new[] { "a", "b", "c" })
            ids.Add((await H.Json(await H.PutHtml(c, H.Html("conc-" + s), s)))["version"]!["id"]!.GetValue<long>());
        await Task.WhenAll(ids.Select(id => c.SendAsync(H.Req(HttpMethod.Post, $"/api/app-versions/{id}/activate"))));
        Assert.Equal(1, await db.ScalarAsync<int>("SELECT COUNT(*) FROM app_versions WHERE IsActive = 1"));

        // a migração versionada foi aplicada e o banco recusa payload que não é JSON
        Assert.Equal(1, await db.ScalarAsync<int>("SELECT COUNT(*) FROM __EFMigrationsHistory WHERE MigrationId LIKE '%_Inicial'"));
        await Assert.ThrowsAsync<SqlException>(() => db.ScalarAsync<int>("INSERT INTO cases (Id, ClientName, Payload, CreatedBy) VALUES ('X', '', 'não é json', 'u'); SELECT 1"));
    }
}
