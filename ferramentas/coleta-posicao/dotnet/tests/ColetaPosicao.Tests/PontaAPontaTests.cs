using System.Diagnostics;
using System.Net;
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
        var livre = new TcpListener(IPAddress.Loopback, 0);
        livre.Start();
        var porta = ((IPEndPoint)livre.LocalEndpoint).Port;
        livre.Stop();
        Url = $"http://127.0.0.1:{porta}";
        _http.Prefixes.Add(Url + "/");
        _http.Start();
        _ = Task.Run(Servir);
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
                var bytes = await File.ReadAllBytesAsync(arquivo);
                ctx.Response.ContentType = "text/html; charset=utf-8";
                await ctx.Response.OutputStream.WriteAsync(bytes);
            }
            else ctx.Response.StatusCode = 404;
            ctx.Response.Close();
        }
    }

    public void Dispose() { _http.Stop(); _http.Close(); }
}

public class PontaAPontaTests(PortalFicticio portal) : IClassFixture<PortalFicticio>, IDisposable
{
    private readonly string _tmp = Directory.CreateTempSubdirectory("coleta-").FullName;

    public void Dispose() => Directory.Delete(_tmp, true);

    private string Config()
    {
        var cfg = JsonNode.Parse(File.ReadAllText(Path.Combine(PortalFicticio.Raiz, "config.exemplo.json")))!;
        cfg["url_login"] = $"{portal.Url}/login.html";
        cfg["tempo_limite_ms"] = 5000;
        var caminho = Path.Combine(_tmp, "config.json");
        File.WriteAllText(caminho, cfg.ToJsonString());
        return caminho;
    }

    private (int Codigo, string Stdout, string Stderr) Rodar(string? usuario, string? senha, string? stdin, params string[] args)
    {
        var dll = typeof(Programa).Assembly.Location;
        var psi = new ProcessStartInfo("dotnet") { RedirectStandardOutput = true, RedirectStandardError = true, RedirectStandardInput = true };
        psi.ArgumentList.Add(dll);
        foreach (var a in args) psi.ArgumentList.Add(a);
        psi.Environment["PORTAL_USUARIO"] = usuario;
        psi.Environment["PORTAL_SENHA"] = senha;
        if (Environment.GetEnvironmentVariable("CHROMIUM_PATH") is null && File.Exists("/opt/pw-browsers/chromium"))
            psi.Environment["CHROMIUM_PATH"] = "/opt/pw-browsers/chromium";
        using var p = Process.Start(psi)!;
        if (stdin is not null) p.StandardInput.WriteLine(stdin);
        p.StandardInput.Close();
        var saida = p.StandardOutput.ReadToEndAsync();
        var erro = p.StandardError.ReadToEndAsync();
        if (!p.WaitForExit(120_000)) { p.Kill(true); throw new TimeoutException(); }
        return (p.ExitCode, saida.Result, erro.Result);
    }

    [Fact]
    public void ColetaComSucesso()
    {
        var pasta = Path.Combine(_tmp, "saida");
        var r = Rodar("usuario-teste", "senha-teste", null, "--config", Config(), "--saida", pasta);
        Assert.True(r.Codigo == 0, r.Stderr);
        var arquivos = Directory.GetFiles(pasta).Order().ToArray();
        Assert.Equal([".csv", ".json"], arquivos.Select(Path.GetExtension));
        var json = File.ReadAllText(arquivos[1]);
        var doc = JsonNode.Parse(json)!;
        Assert.Equal("12345XX", (string?)doc["conta"]);
        Assert.Equal("2026-11-28", (string?)doc["data_referencia"]);
        Assert.Equal(4, (int)doc["total_linhas"]!);
        var l0 = doc["linhas"]![0]!;
        Assert.Equal("Renda Fixa", (string?)l0["secao"]);
        Assert.Equal(1050.25m, (decimal)l0["preco"]!);
        Assert.Equal(10502.5m, (decimal)l0["valor_bruto"]!);
        Assert.Equal("Conta 12345XX", (string?)l0["observacao"]);
        Assert.Equal(-1.5m, (decimal)doc["linhas"]![3]!["valor_bruto"]!);
        var csv = File.ReadAllText(arquivos[0], Encoding.UTF8);
        Assert.Contains("1050,25", csv);
        var tudo = r.Stdout + r.Stderr + csv + json;
        foreach (var proibido in new[] { "1234567", "senha-teste", "usuario-teste" }) Assert.DoesNotContain(proibido, tudo);
        var ultimo = r.Stderr.Trim().Split('\n').Last();
        Assert.Equal("coleta.concluida", JsonNode.Parse(ultimo)!["evento"]!.GetValue<string>());
    }

    [Fact]
    public void SenhaPelaStdinESaidaPadrao()
    {
        var r = Rodar(null, null, "senha-teste", "--config", Config(), "--usuario", "usuario-teste", "--senha-stdin", "--stdout");
        Assert.True(r.Codigo == 0, r.Stderr);
        Assert.Equal(4, JsonDocument.Parse(r.Stdout).RootElement.GetProperty("total_linhas").GetInt32());
    }

    [Fact]
    public void SenhaErradaRetornaCodigo3()
    {
        var r = Rodar("usuario-teste", "errada", null, "--config", Config(), "--stdout");
        Assert.Equal(3, r.Codigo);
        Assert.Contains("autenticacao", r.Stderr);
        Assert.DoesNotContain("errada", r.Stderr);
    }

    [Fact]
    public void MfaSemCodigoEComCodigo()
    {
        var cfg = Config();
        Assert.Equal(3, Rodar("usuario-mfa", "senha-teste", null, "--config", cfg, "--stdout").Codigo);
        var r = Rodar("usuario-mfa", "senha-teste", null, "--config", cfg, "--codigo-mfa", "123456", "--stdout");
        Assert.True(r.Codigo == 0, r.Stderr);
        Assert.Equal("12345XX", JsonDocument.Parse(r.Stdout).RootElement.GetProperty("conta").GetString());
    }

    [Fact]
    public void SemConfigRetornaCodigo2() =>
        Assert.Equal(2, Rodar("u", "s", null, "--config", Path.Combine(_tmp, "nao-existe.json")).Codigo);
}
