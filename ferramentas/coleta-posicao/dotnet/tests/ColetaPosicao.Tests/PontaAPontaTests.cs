using System.Diagnostics;
using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace ColetaPosicao.Tests;

/// <summary>Servidor HTTP mínimo que publica o portal fictício de teste.</summary>
public sealed class PortalFicticio : IDisposable
{
    private readonly HttpListener _http = new();
    public string Url { get; }
    public static string Raiz { get; } = AcharRaiz();

    public PortalFicticio()
    {
        Url = $"http://127.0.0.1:{PortaLivre()}";
        _http.Prefixes.Add(Url + "/");
        _http.Start();
        _ = Task.Run(Servir);
    }

    public static int PortaLivre()
    {
        var l = new TcpListener(IPAddress.Loopback, 0);
        l.Start();
        var porta = ((IPEndPoint)l.LocalEndpoint).Port;
        l.Stop();
        return porta;
    }

    private static string AcharRaiz()
    {
        var d = new DirectoryInfo(AppContext.BaseDirectory);
        while (d is not null && !File.Exists(Path.Combine(d.FullName, "config.exemplo.json"))) d = d.Parent;
        return d?.FullName ?? throw new InvalidOperationException("config.exemplo.json não encontrado");
    }

    private async Task Servir()
    {
        while (_http.IsListening)
        {
            HttpListenerContext ctx;
            try { ctx = await _http.GetContextAsync(); } catch { return; }
            var arquivo = Path.Combine(Raiz, "teste", "portal-ficticio", Path.GetFileName(ctx.Request.Url!.AbsolutePath));
            if (File.Exists(arquivo))
            {
                ctx.Response.ContentType = Path.GetExtension(arquivo) switch
                {
                    ".css" => "text/css", ".pdf" => "application/pdf", _ => "text/html; charset=utf-8",
                };
                await ctx.Response.OutputStream.WriteAsync(await File.ReadAllBytesAsync(arquivo));
            }
            else ctx.Response.StatusCode = 404;
            ctx.Response.Close();
        }
    }

    public void Dispose() { _http.Stop(); _http.Close(); }
}

public abstract class BaseColeta(PortalFicticio portal) : IDisposable
{
    protected readonly string Tmp = Directory.CreateTempSubdirectory("coleta-").FullName;
    protected static readonly string[] Proibidos = ["1234567", "7654321", "senha-teste", "usuario-teste"];

    public void Dispose() => Directory.Delete(Tmp, true);

    protected string Config()
    {
        var cfg = JsonNode.Parse(File.ReadAllText(Path.Combine(PortalFicticio.Raiz, "config.exemplo.json")))!;
        cfg["url_login"] = $"{portal.Url}/login.html";
        cfg["tempo_limite_ms"] = 8000;
        var caminho = Path.Combine(Tmp, "config.json");
        File.WriteAllText(caminho, cfg.ToJsonString());
        return caminho;
    }

    protected static ProcessStartInfo Processo(IDictionary<string, string?> env, params string[] args)
    {
        var psi = new ProcessStartInfo("dotnet") { RedirectStandardOutput = true, RedirectStandardError = true, RedirectStandardInput = true };
        psi.ArgumentList.Add(typeof(Programa).Assembly.Location);
        foreach (var a in args) psi.ArgumentList.Add(a);
        foreach (var k in psi.Environment.Keys.Where(k => k.StartsWith("PORTAL_") || k.StartsWith("COLETA_") || k.StartsWith("WEB_")).ToList())
            psi.Environment.Remove(k);
        foreach (var (k, v) in env) psi.Environment[k] = v;
        if (Environment.GetEnvironmentVariable("CHROMIUM_PATH") is null && File.Exists("/opt/pw-browsers/chromium"))
            psi.Environment["CHROMIUM_PATH"] = "/opt/pw-browsers/chromium";
        return psi;
    }

    protected (int Codigo, string Stdout, string Stderr) Rodar(string? usuario, string? senha, string? stdin, params string[] args)
    {
        var env = new Dictionary<string, string?>();
        if (usuario is not null) env["PORTAL_USUARIO"] = usuario;
        if (senha is not null) env["PORTAL_SENHA"] = senha;
        using var p = Process.Start(Processo(env, [.. args, "--saida", Path.Combine(Tmp, "saida")]))!;
        if (stdin is not null) p.StandardInput.WriteLine(stdin);
        p.StandardInput.Close();
        var saida = p.StandardOutput.ReadToEndAsync();
        var erro = p.StandardError.ReadToEndAsync();
        if (!p.WaitForExit(180_000)) { p.Kill(true); throw new TimeoutException(); }
        return (p.ExitCode, saida.Result, erro.Result);
    }
}

public class LoteTests(PortalFicticio portal) : BaseColeta(portal), IClassFixture<PortalFicticio>
{
    [Fact]
    public void LoteCompleto()
    {
        var r = Rodar("usuario-teste", "senha-teste", null, "--config", Config(), "--contas", "1234567,765.432-1;Grupo B,9999999", "--data", "30/11/2026");
        Assert.True(r.Codigo == 0, r.Stderr);
        var pasta = Directory.GetDirectories(Path.Combine(Tmp, "saida")).Single();
        Assert.StartsWith("2026-11-30_", Path.GetFileName(pasta));
        var resumoTxt = File.ReadAllText(Path.Combine(pasta, "resumo.json"));
        var resumo = JsonNode.Parse(resumoTxt)!;
        Assert.Equal("concluida", (string?)resumo["estado"]);
        Assert.Equal([("12345XX", "sucesso", 4), ("76543XX", "sucesso", 4), ("99999XX", "sem_dados", 0)],
            resumo["contas"]!.AsArray().Select(c => ((string)c!["conta"]!, (string)c["estado"]!, (int)c["linhas"]!)));

        var conta1 = Path.Combine(pasta, "01_12345XX");
        Assert.StartsWith("%PDF", Encoding.ASCII.GetString(File.ReadAllBytes(Path.Combine(conta1, "posicao.pdf"))[..4]));
        var partes = File.ReadAllText(Path.Combine(conta1, "posicao.html")).Split("<div class=\"corte\">");
        var (completa, posicao) = (partes[0], partes[1]);
        Assert.Equal(2, completa.Split("class=\"pagina\"").Length - 1);
        Assert.Contains("data:image/png;base64,", completa);
        foreach (var t in new[] { "Rentabilidade", "30/11/2026", "Moeda: Real", "Segredo: Sim", "Grupo: Grupo A" }) Assert.Contains(t, completa);
        Assert.Contains("<h3 class=\"classe\">AÇÕES</h3>", posicao);
        Assert.Contains("RENDA FIXA", posicao);
        Assert.DoesNotContain("Evolução Patrimonial</h3>", posicao);
        Assert.Contains("Seções retiradas desta visão: Rentabilidade; Evolução Patrimonial", posicao);

        var md = File.ReadAllText(Path.Combine(conta1, "posicao.md"));
        Assert.Contains("## FUNDOS IMOBILIÁRIOS", md);
        Assert.Contains("| IJKL11 | FUNDO IMOBILIÁRIO EXEMPLO | 10 |", md);
        Assert.DoesNotContain("CDI", md);
        var docTxt = File.ReadAllText(Path.Combine(conta1, "posicao.json"));
        var doc = JsonNode.Parse(docTxt)!;
        Assert.Equal("AÇÕES", (string?)doc["linhas"]![0]!["classe_ativo"]);
        Assert.Equal(6700m, (decimal)doc["linhas"]![0]!["quantidade"]!);
        Assert.Equal(-100m, (decimal)doc["linhas"]![1]!["resultado"]!);
        Assert.Equal(-10m, (decimal)doc["linhas"]![1]!["percentual_resultado"]!);
        Assert.Contains("Grupo: Grupo B", File.ReadAllText(Path.Combine(pasta, "02_76543XX", "posicao.html")));
        Assert.False(File.Exists(Path.Combine(pasta, "03_99999XX", "posicao.pdf")));

        var gerados = r.Stdout + r.Stderr + md + docTxt + resumoTxt + File.ReadAllText(Path.Combine(pasta, "indice.html"));
        foreach (var p in Proibidos) Assert.DoesNotContain(p, gerados);
        var eventos = r.Stderr.Trim().Split('\n').Select(l => (string)JsonNode.Parse(l)!["evento"]!).ToList();
        Assert.Equal(3, eventos.Count(e => e == "conta.concluida"));
        Assert.Equal("lote.concluido", eventos[^1]);
    }

    [Fact]
    public void SenhaErradaNaoColetaERetorna3()
    {
        var r = Rodar("usuario-teste", "errada", null, "--config", Config(), "--contas", "1234567");
        Assert.Equal(3, r.Codigo);
        var resumo = JsonNode.Parse(File.ReadAllText(Path.Combine(Directory.GetDirectories(Path.Combine(Tmp, "saida")).Single(), "resumo.json")))!;
        Assert.Equal("falha", (string?)resumo["estado"]);
        Assert.Equal("erro", (string?)resumo["contas"]![0]!["estado"]);
        Assert.DoesNotContain("errada", r.Stderr);
    }

    [Fact]
    public void MfaESenhaPelaEntradaPadrao()
    {
        var r = Rodar(null, null, "senha-teste", "--config", Config(), "--usuario", "usuario-mfa", "--senha-stdin",
            "--codigo-mfa", "123456", "--contas", "1234567", "--data", "2026-11-30");
        Assert.True(r.Codigo == 0, r.Stderr);
    }

    [Fact]
    public void ContaDeExemploEConfigAusente()
    {
        Assert.Equal(2, Rodar("u", "s", null, "--config", Config(), "--contas", "70241XX").Codigo);
        Assert.Equal(2, Rodar("u", "s", null, "--config", Path.Combine(Tmp, "nao-existe.json"), "--contas", "1234567").Codigo);
    }
}

public class WebTests(PortalFicticio portal) : BaseColeta(portal), IClassFixture<PortalFicticio>
{
    private static readonly (string U, string S) Auth = ("operador", "senha-web-teste");

    [Fact]
    public void SemCredenciaisNaoSobe()
    {
        using var p = Process.Start(Processo(new Dictionary<string, string?>(), "servidor", "--porta", "1"))!;
        var erro = p.StandardError.ReadToEnd();
        p.WaitForExit(60_000);
        Assert.Equal(2, p.ExitCode);
        Assert.Contains("WEB_USUARIO", erro);
    }

    [Fact]
    public async Task FluxoWeb()
    {
        var porta = PortalFicticio.PortaLivre();
        var env = new Dictionary<string, string?>
        {
            ["WEB_USUARIO"] = Auth.U, ["WEB_SENHA"] = Auth.S, ["PORTAL_USUARIO"] = "usuario-teste", ["PORTAL_SENHA"] = "senha-teste",
        };
        using var proc = Process.Start(Processo(env, "servidor", "--porta", porta.ToString(), "--config", Config(), "--saida", Path.Combine(Tmp, "web")))!;
        var stderr = new StringBuilder();
        proc.ErrorDataReceived += (_, e) => { lock (stderr) stderr.AppendLine(e.Data); };
        proc.BeginErrorReadLine();
        var url = $"http://127.0.0.1:{porta}";
        using var anon = new HttpClient { BaseAddress = new Uri(url) };
        try
        {
            for (var i = 0; i < 150; i++)
            {
                try { if ((await anon.GetAsync("/saude")).IsSuccessStatusCode) break; } catch (HttpRequestException) { }
                await Task.Delay(100);
            }
            Assert.Equal("ok", JsonNode.Parse(await anon.GetStringAsync("/saude"))!["status"]!.GetValue<string>());
            Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/")).StatusCode);
            using var errado = Cliente(url, "operador", "errada");
            Assert.Equal(HttpStatusCode.Unauthorized, (await errado.GetAsync("/")).StatusCode);

            using var c = Cliente(url, Auth.U, Auth.S);
            Assert.Contains("Coleta de posição", await c.GetStringAsync("/"));
            var cfg = JsonNode.Parse(await c.GetStringAsync("/api/configuracao"))!;
            Assert.Equal(5, (int)cfg["dias_uteis_atras"]!);
            Assert.Equal("Grupo A", (string?)cfg["grupo_padrao"]);
            Assert.Equal(10, ((string)cfg["data_referencia"]!).Length);

            Assert.Equal(HttpStatusCode.BadRequest, (await Post(c, """{"contas":["70241XX"]}""")).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest, (await Post(c, """{"contas":"1234567"}""")).StatusCode);
            var r = await Post(c, """{"contas":["1234567","9999999"],"data":"2026-11-30"}""");
            Assert.True(r.StatusCode == HttpStatusCode.Accepted, await r.Content.ReadAsStringAsync());
            var id = (string)JsonNode.Parse(await r.Content.ReadAsStringAsync())!["id"]!;
            Assert.Equal(HttpStatusCode.Conflict, (await Post(c, """{"contas":["1234567"]}""")).StatusCode);

            JsonNode res = null!;
            for (var i = 0; i < 300; i++)
            {
                res = JsonNode.Parse(await c.GetStringAsync($"/api/execucoes/{id}"))!;
                if ((string)res["estado"]! is not ("aguardando" or "executando")) break;
                await Task.Delay(200);
            }
            Assert.Equal("concluida", (string?)res["estado"]);
            Assert.Equal(["sucesso", "sem_dados"], res["contas"]!.AsArray().Select(x => (string)x!["estado"]!));
            Assert.DoesNotContain("1234567", res.ToJsonString());

            var pdf = await c.GetByteArrayAsync($"/api/execucoes/{id}/arquivos/01_12345XX/posicao.pdf");
            Assert.Equal("%PDF", Encoding.ASCII.GetString(pdf[..4]));
            var html = await c.GetAsync($"/api/execucoes/{id}/arquivos/01_12345XX/posicao.html");
            Assert.Contains("SOMENTE A POSIÇÃO", await html.Content.ReadAsStringAsync());
            Assert.Contains("default-src 'none'", html.Headers.GetValues("Content-Security-Policy").Single());
            Assert.Equal(HttpStatusCode.NotFound, (await c.GetAsync($"/api/execucoes/{id}/arquivos/..%2F..%2Fconfig.json")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await c.GetAsync($"/api/execucoes/{id}/arquivos/01_12345XX/outro.txt")).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound, (await c.GetAsync("/api/execucoes/nao-e-um-id")).StatusCode);

            using var zip = new ZipArchive(new MemoryStream(await c.GetByteArrayAsync($"/api/execucoes/{id}/zip")));
            Assert.Subset(zip.Entries.Select(e => e.FullName).ToHashSet(),
                new HashSet<string> { "indice.html", "resumo.json", "01_12345XX/posicao.pdf", "01_12345XX/posicao.md", "02_99999XX/posicao.html" });
            var lista = JsonNode.Parse(await c.GetStringAsync("/api/execucoes"))!.AsArray();
            Assert.Equal([id], lista.Select(e => (string)e!["id"]!));
        }
        finally
        {
            proc.Kill(true);
            proc.WaitForExit(10_000);
        }
        string erros;
        lock (stderr) erros = stderr.ToString();
        foreach (var p in new[] { "senha-teste", "usuario-teste", "1234567", Auth.S }) Assert.DoesNotContain(p, erros);
    }

    private static HttpClient Cliente(string url, string u, string s)
    {
        var c = new HttpClient { BaseAddress = new Uri(url), Timeout = TimeSpan.FromSeconds(60) };
        c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Basic", Convert.ToBase64String(Encoding.UTF8.GetBytes($"{u}:{s}")));
        return c;
    }

    private static Task<HttpResponseMessage> Post(HttpClient c, string json) =>
        c.PostAsync("/api/execucoes", new StringContent(json, Encoding.UTF8, "application/json"));
}
