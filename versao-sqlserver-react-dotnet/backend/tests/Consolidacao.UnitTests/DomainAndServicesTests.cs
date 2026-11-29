using Microsoft.Extensions.Configuration;
using System.Text.Json.Nodes;
using Consolidacao.Api;
using Consolidacao.Application;
using Consolidacao.Domain;
using Consolidacao.Infrastructure.Html;
using Consolidacao.Infrastructure.Memory;

namespace Consolidacao.UnitTests;

public class DomainTests
{
    private static string Html(string s = "") => $"<!doctype html><html><head><title>t</title></head><body>{s}</body></html>";

    [Fact]
    public void Aceita_html_e_calcula_sha256()
    {
        var (sha, size) = AppHtml.Validate(Html());
        Assert.Matches("^[0-9a-f]{64}$", sha);
        Assert.True(size > 0);
    }

    [Fact]
    public void Recusa_arquivo_que_nao_e_html()
    {
        Assert.Throws<DomainException>(() => AppHtml.Validate("{\"a\":1}"));
        Assert.Contains("vazio", Assert.Throws<DomainException>(() => AppHtml.Validate("")).Message);
    }

    [Fact]
    public void Valida_numero_do_caso()
    {
        var (id, cli, json) = Cases.Validate(JsonNode.Parse("""{"id":"C1-2432","cli":"X","extra":1}"""));
        Assert.Equal(("C1-2432", "X"), (id, cli));
        Assert.Contains("\"extra\":1", json);
        Assert.Throws<DomainException>(() => Cases.Validate(JsonNode.Parse("""{"id":"../etc"}""")));
        Assert.Throws<DomainException>(() => Cases.Validate(JsonNode.Parse("""{"cli":"sem id"}""")));
        Assert.Throws<DomainException>(() => Cases.Validate(JsonNode.Parse("[1]")));
    }

    [Fact]
    public void Checksum_igual_ao_da_versao_light()
    {
        // Valor calculado com a função exportChecksum da versão light (Node.js) para o mesmo conteúdo.
        var kv = new List<ExportKv> { new("libCustom", "[1]", "2026-11-28T20:00:00.000Z") };
        var cases = new List<ExportCase> { new("C1-7", (JsonObject)JsonNode.Parse("""{"id":"C1-7","cli":"Zé","v":2}""")!, "2026-11-28T20:00:00.000Z") };
        Assert.Equal(LightChecksum.Expected, ExportFormat.Checksum(kv, cases));
    }
}

/// <summary>Gerado executando o código da versão light (ver teste acima). Mantido aqui para provar a compatibilidade.</summary>
internal static class LightChecksum
{
    public const string Expected = "154a92006781b9b1426b03f19f996880077c7da28f8c8d92ce3b3edc237f8839";
}

public class BridgeInjectionTests
{
    private static readonly JsonObject Boot = new() { ["user"] = new JsonObject { ["username"] = "a" }, ["kv"] = new JsonObject { ["x"] = "</script><script>alert(1)</script>\u2028" } };

    [Fact]
    public void Insere_logo_depois_do_primeiro_head()
    {
        var o = BridgeInjector.Inject("<!doctype html><html><head><title>t</title></head><body></body></html>", Boot);
        Assert.True(o.IndexOf("__APP_BOOT__", StringComparison.Ordinal) < o.IndexOf("<title>", StringComparison.Ordinal));
        Assert.Contains("<script src=\"/runtime/bridge.js\"></script>", o);
    }

    [Fact]
    public void Funciona_sem_head() =>
        Assert.StartsWith("<!doctype html><script>", BridgeInjector.Inject("<!doctype html><p>x</p>", Boot));

    [Fact]
    public void Conteudo_salvo_nao_fecha_a_tag_script()
    {
        var o = BridgeInjector.Inject("<html><head></head></html>", Boot);
        var boot = o[(o.IndexOf("__APP_BOOT__=", StringComparison.Ordinal) + 13)..o.IndexOf(";</script>", StringComparison.Ordinal)];
        Assert.DoesNotContain("</script><script>alert", boot);
        Assert.DoesNotContain("\u2028", boot);
        Assert.Equal("</script><script>alert(1)</script>\u2028", JsonNode.Parse(boot)!["kv"]!["x"]!.GetValue<string>());
    }
}

public class ServiceTests
{
    private static string Html(string s) => $"<!doctype html><html><head></head><body>{s}</body></html>";

    [Fact]
    public async Task Versoes_envio_duplicata_e_ativacao()
    {
        var s = new AppVersionService(new MemoryStore());
        var a = await s.UploadAsync(Html("a"), "a.html", null, "u", true);
        var b = await s.UploadAsync(Html("b"), "b.html", null, "u", true);
        Assert.Equal(b.Version.Id, (await s.GetActiveAsync())!.Version.Id);
        var again = await s.UploadAsync(Html("a"), "a.html", null, "u", true);
        Assert.True(again.Duplicate);
        Assert.Equal(a.Version.Id, (await s.GetActiveAsync())!.Version.Id);
        Assert.Equal(2, (await s.ListAsync()).Count);
        await Assert.ThrowsAsync<DomainException>(() => s.ActivateAsync(999));
    }

    [Fact]
    public async Task Dados_da_pagina_em_lote_ultima_alteracao_vale()
    {
        var kv = new KvService(new MemoryStore());
        await kv.ApplyAsync("u", JsonNode.Parse("""[{"key":"a","value":"1"},{"key":"b","value":"2"},{"key":"a","value":"3"}]"""));
        Assert.Equal(new Dictionary<string, string> { ["a"] = "3", ["b"] = "2" }, await kv.SnapshotAsync("u"));
        await kv.ApplyAsync("u", JsonNode.Parse("""[{"key":"b","value":null}]"""));
        Assert.Equal(["a"], (await kv.SnapshotAsync("u")).Keys);
        Assert.Empty(await kv.SnapshotAsync("outro"));
        Assert.Contains("reservada", (await Assert.ThrowsAsync<DomainException>(() => kv.ApplyAsync("u", JsonNode.Parse("""[{"key":"__bridge_x","value":"1"}]""")))).Message);
        await Assert.ThrowsAsync<DomainException>(() => kv.ApplyAsync("u", JsonNode.Parse("\"nao-lista\"")));
        await Assert.ThrowsAsync<DomainException>(() => kv.ApplyAsync("u", JsonNode.Parse("""[{"key":"a","value":5}]""")));
    }

    [Fact]
    public async Task Casos_reenviar_atualiza_sem_duplicar()
    {
        var c = new CaseService(new MemoryStore());
        Assert.True((await c.SaveAsync(JsonNode.Parse("""{"id":"C1-1","cli":"A"}"""), "u")).Created);
        var r = await c.SaveAsync(JsonNode.Parse("""{"id":"C1-1","cli":"A2"}"""), "u");
        Assert.False(r.Created);
        Assert.Equal(2, r.Record.Version);
        Assert.Single(await c.ListAsync());
    }

    [Fact]
    public async Task Exportar_importar_idempotente_e_detecta_adulteracao()
    {
        var origem = new MemoryStore();
        await new KvService(origem).ApplyAsync("u", JsonNode.Parse("""[{"key":"libCustom","value":"[1]"}]"""));
        await new CaseService(origem).SaveAsync(JsonNode.Parse("""{"id":"C1-7","cli":"Z"}"""), "u");
        var file = await new DataTransferService(origem, origem).ExportAsync("u");
        var json = JsonNode.Parse(System.Text.Json.JsonSerializer.Serialize(new
        {
            format = file.Format, version = file.Version, exportedAt = file.ExportedAt, owner = file.Owner,
            kv = file.Kv.Select(e => new { key = e.Key, value = e.Value, updatedAt = e.UpdatedAt }),
            cases = file.Cases.Select(c => new { id = c.Id, payload = c.Payload, updatedAt = c.UpdatedAt }),
            checksum = file.Checksum,
        }));

        var destino = new MemoryStore();
        var t = new DataTransferService(destino, destino);
        var dry = await t.ImportAsync("u", json, "u", true);
        Assert.Equal(1, dry.Kv.New);
        Assert.Empty(await new KvService(destino).SnapshotAsync("u"));
        Assert.Equal(1, (await t.ImportAsync("u", json, "u", false)).Cases.New);
        var r2 = await t.ImportAsync("u", json, "u", false);
        Assert.Equal((1, 1), (r2.Kv.Unchanged, r2.Cases.Unchanged));

        json!["kv"]![0]!["value"] = "[999]";
        Assert.Contains("checksum", (await Assert.ThrowsAsync<DomainException>(() => t.ImportAsync("u", json, "u", false))).Message);
    }

    private sealed class FakeAi(bool enabled) : IAiProvider
    {
        public List<AiJsonRequest> Calls { get; } = [];
        public string Name => "fake";
        public bool Enabled => enabled;
        public string Model => "m";
        public int MaxImages => 2;
        public Task<AiJsonResult> JsonAsync(AiJsonRequest request, CancellationToken ct = default)
        {
            Calls.Add(request);
            return Task.FromResult(new AiJsonResult(JsonNode.Parse("""{"ok":true}"""), "m"));
        }
    }

    [Fact]
    public async Task Ia_recusa_sem_provedor_e_valida_imagens()
    {
        var mem = new MemoryStore();
        var off = await Assert.ThrowsAsync<DomainException>(() => new AiService(new FakeAi(false), mem).JsonAsync("u", JsonNode.Parse("""{"prompt":"oi"}""")));
        Assert.Equal(ErrorCode.Unavailable, off.Code);

        var ai = new FakeAi(true);
        var svc = new AiService(ai, mem);
        await Assert.ThrowsAsync<DomainException>(() => svc.JsonAsync("u", JsonNode.Parse("""{"prompt":""}""")));
        Assert.Contains("Tipo", (await Assert.ThrowsAsync<DomainException>(() => svc.JsonAsync("u", JsonNode.Parse("""{"prompt":"x","images":[{"type":"image/tiff","data":"AAAA"}]}""")))).Message);
        Assert.Contains("No máximo", (await Assert.ThrowsAsync<DomainException>(() => svc.JsonAsync("u", JsonNode.Parse("""{"prompt":"x","images":[1,2,3]}""")))).Message);
        var r = await svc.JsonAsync("u", JsonNode.Parse("""{"prompt":"x","images":[{"type":"image/png","data":"iVBORw0KGgo="}]}"""));
        Assert.True(r.Value!["ok"]!.GetValue<bool>());
        Assert.Single(ai.Calls);
    }
}

public class AuthTests
{
    [Fact]
    public async Task Verifica_senha_perfil_e_usuarios_extras()
    {
        var a = new EnvUsersProvider("admin", "senha-forte-1", "ana:abc12345:user");
        Assert.Equal(new SessionUser("admin", "admin"), await a.VerifyAsync("admin", "senha-forte-1"));
        Assert.NotNull(await a.VerifyAsync("ADMIN", "senha-forte-1"));
        Assert.Null(await a.VerifyAsync("admin", "errada"));
        Assert.Equal(new SessionUser("ana", "user"), await a.VerifyAsync("ana", "abc12345"));
        Assert.Null(await a.VerifyAsync("ninguem", "x"));
        Assert.Throws<InvalidOperationException>(() => new EnvUsersProvider("a", "b", "x:y:chefe"));
    }

    [Fact]
    public void Bloqueia_apos_5_senhas_erradas()
    {
        var now = DateTimeOffset.UnixEpoch;
        var l = new LoginThrottle(5, TimeSpan.FromSeconds(1), () => now);
        for (var i = 0; i < 5; i++) l.Fail("ip");
        Assert.True(l.Blocked("ip"));
        now = now.AddSeconds(2);
        Assert.False(l.Blocked("ip"));
    }

    [Fact]
    public void Producao_exige_senha_forte_e_banco()
    {
        static IConfiguration C(params (string, string)[] kv) => new ConfigurationBuilder().AddInMemoryCollection(kv.Select(x => KeyValuePair.Create(x.Item1, (string?)x.Item2))).Build();
        Assert.Contains("ADMIN_PASSWORD", Assert.Throws<InvalidOperationException>(() => Settings.From(C(), true)).Message);
        Assert.Contains("10 caracteres", Assert.Throws<InvalidOperationException>(() => Settings.From(C(("ADMIN_PASSWORD", "curta")), true)).Message);
        Assert.Contains("DATABASE_CONNECTION", Assert.Throws<InvalidOperationException>(() => Settings.From(C(("ADMIN_PASSWORD", "senha-bem-longa")), true)).Message);
        var ok = Settings.From(C(("ADMIN_PASSWORD", "senha-bem-longa"), ("DATABASE_CONNECTION", "Server=x")), true);
        Assert.Empty(ok.InsecureDefaults);
        Assert.False(ok.GorilaEnabled);
        Assert.Equal("claude-opus-5-5", ok.AiModel);
    }
}
