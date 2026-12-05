using System.Diagnostics;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace ColetaPosicao;

/// <summary>
/// Servidor web (mesmo contrato da versão Python): página para informar as contas, execução em segundo plano
/// e download dos arquivos. Credenciais do portal e de acesso à página vêm de variáveis de ambiente
/// (no Azure: segredos do Key Vault referenciados pelo Container Apps/App Service).
/// </summary>
public static partial class Web
{
    [GeneratedRegex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")] private static partial Regex Id();
    [GeneratedRegex(@"^(indice\.html|resumo\.json|\d{2}_[0-9X]+/posicao\.(pdf|html|md|json|csv))$")] private static partial Regex Arquivo();
    [GeneratedRegex("/api/execucoes/[^/]+")] private static partial Regex RotaExecucao();

    public const string CspArquivos = "default-src 'none'; img-src data:; style-src 'unsafe-inline'";
    private static readonly Dictionary<string, string> Tipos = new()
    {
        [".pdf"] = "application/pdf", [".html"] = "text/html; charset=utf-8", [".md"] = "text/markdown; charset=utf-8",
        [".json"] = "application/json", [".csv"] = "text/csv; charset=utf-8",
    };

    private sealed class Servico(string config, string saida, string? chromium, double retencaoHoras,
        (string U, string S) web, (string U, string S) portal, LogJson log)
    {
        private readonly object _trava = new();
        public string Config => config;
        public string SaidaDir => saida;
        public LogJson Log => log;
        public string? EmAndamento { get; private set; }

        public bool Autorizado(string? cabecalho)
        {
            if (cabecalho is null || !cabecalho.StartsWith("Basic ", StringComparison.OrdinalIgnoreCase)) return false;
            string texto;
            try { texto = Encoding.UTF8.GetString(Convert.FromBase64String(cabecalho[6..].Trim())); }
            catch (FormatException) { return false; }
            var i = texto.IndexOf(':');
            if (i < 0) return false;
            var u = CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(texto[..i]), Encoding.UTF8.GetBytes(web.U));
            var s = CryptographicOperations.FixedTimeEquals(Encoding.UTF8.GetBytes(texto[(i + 1)..]), Encoding.UTF8.GetBytes(web.S));
            return u & s;
        }

        private void LimparAntigas()
        {
            if (!Directory.Exists(saida)) return;
            var limite = DateTime.UtcNow.AddHours(-retencaoHoras);
            foreach (var d in Directory.GetDirectories(saida))
            {
                var nome = Path.GetFileName(d);
                var r = Path.Combine(d, "resumo.json");
                if (Id().IsMatch(nome) && File.Exists(r) && File.GetLastWriteTimeUtc(r) < limite && nome != EmAndamento)
                {
                    try { Directory.Delete(d, true); } catch (IOException) { }
                    log.Info("retencao.removida", "execução antiga removida", new Dictionary<string, object?> { ["execucao"] = nome[..8] });
                }
            }
        }

        public (int Status, object Corpo) Iniciar(JsonElement corpo)
        {
            var cfg = Configuracao.Carregar(config);
            if (!corpo.TryGetProperty("contas", out var cs) || cs.ValueKind != JsonValueKind.Array || cs.EnumerateArray().Any(c => c.ValueKind != JsonValueKind.String))
                return (400, new { erro = "'contas' deve ser uma lista de textos" });
            string? Texto(string k) => corpo.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s ? s : null;
            var contas = Contas.Ler(cs.EnumerateArray().Select(c => c.GetString()!), Texto("grupo") ?? cfg.GrupoPadrao);
            DateOnly data;
            try { data = Texto("data") is { } d ? Calendario.LerData(d) : Calendario.DiasUteisAtras(Calendario.Hoje(), cfg.DiasUteisAtras, cfg.FeriadosExtras); }
            catch (FormatException ex) { return (400, new { erro = ex.Message }); }
            string id;
            lock (_trava)
            {
                if (EmAndamento is not null) return (409, new { erro = "já existe uma coleta em andamento; aguarde terminar" });
                id = Guid.NewGuid().ToString();
                EmAndamento = id;
            }
            LimparAntigas();
            var pasta = Path.Combine(saida, id);
            var logExec = new LogJson(id);
            var resumo = Lote.NovoResumo(id, contas, data);
            Lote.GravarResumo(resumo, pasta);
            var cred = new Credenciais(portal.U, portal.S, Texto("codigo_mfa"));
            logExec.Proteger(portal.U, portal.S, cred.CodigoMfa);
            _ = Task.Run(async () =>
            {
                try { await Lote.ExecutarAsync(cfg, contas, data, pasta, logExec, new OpcoesNavegador(Chromium: chromium), cred, null, resumo); }
                finally { lock (_trava) EmAndamento = null; }
            });
            return (202, new { id });
        }

        public string? Resumo(string id)
        {
            var r = Path.Combine(saida, id, "resumo.json");
            if (!Id().IsMatch(id) || !File.Exists(r)) return null;
            for (var t = 0; t < 3; t++)
            {
                try { return File.ReadAllText(r); }
                catch (IOException) { Thread.Sleep(50); }
            }
            return null;
        }

        public List<JsonObject> Listar(int limite = 20)
        {
            if (!Directory.Exists(saida)) return [];
            var itens = new List<JsonObject>();
            foreach (var d in Directory.GetDirectories(saida))
            {
                var nome = Path.GetFileName(d);
                if (!Id().IsMatch(nome) || Resumo(nome) is not { } texto) continue;
                var res = JsonNode.Parse(texto)!.AsObject();
                var item = new JsonObject();
                foreach (var k in new[] { "id", "estado", "data_referencia", "total_contas", "criado_em" }) item[k] = res[k]?.DeepClone();
                itens.Add(item);
            }
            return itens.OrderByDescending(i => (string?)i["criado_em"] ?? "").Take(limite).ToList();
        }
    }

    private static string? Env(string nome) => Environment.GetEnvironmentVariable(nome) is { Length: > 0 } v ? v : null;

    public static async Task<int> ExecutarAsync(string[] args)
    {
        string host = Env("COLETA_HOST") ?? "127.0.0.1", config = Env("COLETA_CONFIG") ?? "config.json", saida = Env("COLETA_SAIDA") ?? "saida";
        var porta = int.Parse(Env("PORT") ?? Env("COLETA_PORTA") ?? "8080");
        var chromium = Env("CHROMIUM_PATH");
        for (var i = 0; i < args.Length; i++)
        {
            string Valor() => i + 1 < args.Length ? args[++i] : throw new ErroParametros($"{args[i]} exige um valor");
            switch (args[i])
            {
                case "--host": host = Valor(); break;
                case "--porta": porta = int.Parse(Valor()); break;
                case "--config": config = Valor(); break;
                case "--saida": saida = Valor(); break;
                case "--chromium": chromium = Valor(); break;
                default: throw new ErroParametros($"parâmetro desconhecido: {args[i]}");
            }
        }
        var log = new LogJson("servidor");
        var faltando = new[] { "WEB_USUARIO", "WEB_SENHA", "PORTAL_USUARIO", "PORTAL_SENHA" }.Where(v => Env(v) is null).ToList();
        if (faltando.Count > 0)
        {
            log.Erro("servidor.configuracao", $"variáveis de ambiente obrigatórias ausentes: {string.Join(", ", faltando)}");
            return 2;
        }
        try { Configuracao.Carregar(config); }
        catch (ErroColeta ex) { log.Erro("servidor.configuracao", ex.Message); return 2; }

        log.Proteger(Env("WEB_SENHA"), Env("PORTAL_USUARIO"), Env("PORTAL_SENHA"));
        var servico = new Servico(config, saida, chromium, double.Parse(Env("RETENCAO_HORAS") ?? "72", System.Globalization.CultureInfo.InvariantCulture),
            (Env("WEB_USUARIO")!, Env("WEB_SENHA")!), (Env("PORTAL_USUARIO")!, Env("PORTAL_SENHA")!), log);

        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { ContentRootPath = AppContext.BaseDirectory });
        builder.Logging.ClearProviders();
        builder.WebHost.UseUrls($"http://{host}:{porta}");
        var app = builder.Build();

        app.Use(async (ctx, proximo) =>
        {
            var relogio = Stopwatch.StartNew();
            var h = ctx.Response.Headers;
            h["X-Content-Type-Options"] = "nosniff";
            h["Referrer-Policy"] = "no-referrer";
            h["Cache-Control"] = "no-store";
            var caminho = ctx.Request.Path.Value ?? "/";
            if (caminho != "/saude" && !servico.Autorizado(ctx.Request.Headers.Authorization))
            {
                ctx.Response.StatusCode = 401;
                h["WWW-Authenticate"] = "Basic realm=\"Coleta de posicao\"";
            }
            else
            {
                try { await proximo(ctx); }
                catch (ErroColeta ex) when (!ctx.Response.HasStarted)
                {
                    ctx.Response.StatusCode = ex.CodigoSaida == 2 ? 400 : 500;
                    await ctx.Response.WriteAsJsonAsync(new { erro = ex.Message });
                }
                catch (Exception ex) when (!ctx.Response.HasStarted)
                {
                    log.Erro("http.erro", $"erro inesperado: {ex.GetType().Name}", new Dictionary<string, object?> { ["caminho"] = Rota(caminho) });
                    ctx.Response.StatusCode = 500;
                    await ctx.Response.WriteAsJsonAsync(new { erro = "erro interno" });
                }
            }
            if (caminho != "/saude")
                log.Info("http.requisicao", "requisição atendida", new Dictionary<string, object?>
                {
                    ["metodo"] = ctx.Request.Method, ["caminho"] = Rota(caminho), ["status"] = ctx.Response.StatusCode,
                    ["duracao_ms"] = relogio.ElapsedMilliseconds,
                });
        });

        app.MapGet("/saude", () => Results.Json(new { status = "ok", executando = servico.EmAndamento is not null }));
        app.MapGet("/", () => Results.Content(Recursos.Texto("web/index.html"), "text/html; charset=utf-8"));
        app.MapGet("/api/configuracao", () =>
        {
            var cfg = Configuracao.Carregar(servico.Config);
            var data = Calendario.DiasUteisAtras(Calendario.Hoje(), cfg.DiasUteisAtras, cfg.FeriadosExtras);
            return Results.Json(new { data_referencia = data.ToString("yyyy-MM-dd"), dias_uteis_atras = cfg.DiasUteisAtras, grupo_padrao = cfg.GrupoPadrao });
        });
        app.MapPost("/api/execucoes", async (HttpRequest req) =>
        {
            JsonDocument doc;
            try { doc = await JsonDocument.ParseAsync(req.Body); }
            catch (JsonException) { return Results.Json(new { erro = "corpo deve ser JSON" }, statusCode: 400); }
            using (doc)
            {
                if (doc.RootElement.ValueKind != JsonValueKind.Object) return Results.Json(new { erro = "corpo deve ser um objeto JSON" }, statusCode: 400);
                var (status, corpo) = servico.Iniciar(doc.RootElement);
                return Results.Json(corpo, statusCode: status);
            }
        });
        app.MapGet("/api/execucoes", () => Results.Json(servico.Listar()));
        app.MapGet("/api/execucoes/{id}", (string id) =>
            servico.Resumo(id) is { } r ? Results.Content(r, "application/json") : Results.Json(new { erro = "execução não encontrada" }, statusCode: 404));
        app.MapGet("/api/execucoes/{id}/arquivos/{**caminho}", (string id, string caminho, HttpResponse resp) =>
        {
            var alvo = Path.Combine(servico.SaidaDir, id, caminho);
            if (!Id().IsMatch(id) || !Arquivo().IsMatch(caminho) || !File.Exists(alvo))
                return Results.Json(new { erro = "arquivo não encontrado" }, statusCode: 404);
            var ext = Path.GetExtension(alvo);
            if (ext == ".html") resp.Headers.ContentSecurityPolicy = CspArquivos;
            if (ext == ".pdf") resp.Headers.ContentDisposition = $"inline; filename=\"{caminho.Replace('/', '_')}\"";
            return Results.File(Path.GetFullPath(alvo), Tipos.GetValueOrDefault(ext, "application/octet-stream"));
        });
        app.MapGet("/api/execucoes/{id}/zip", (string id) =>
        {
            if (servico.Resumo(id) is not { } texto) return Results.Json(new { erro = "execução não encontrada" }, statusCode: 404);
            var res = JsonSerializer.Deserialize<ResumoLote>(texto, Saida.OpcoesJson)!;
            var baseDir = Path.Combine(servico.SaidaDir, id);
            var buf = new MemoryStream();
            using (var z = new ZipArchive(buf, ZipArchiveMode.Create, true))
            {
                foreach (var nome in new[] { "indice.html", "resumo.json" })
                    if (File.Exists(Path.Combine(baseDir, nome))) z.CreateEntryFromFile(Path.Combine(baseDir, nome), nome);
                foreach (var c in res.Contas)
                    foreach (var a in c.Arquivos)
                        if (File.Exists(Path.Combine(baseDir, c.Pasta, a))) z.CreateEntryFromFile(Path.Combine(baseDir, c.Pasta, a), $"{c.Pasta}/{a}");
            }
            return Results.File(buf.ToArray(), "application/zip", $"posicao_{res.DataReferencia}_{id[..8]}.zip");
        });

        log.Info("servidor.inicio", "servidor iniciado", new Dictionary<string, object?> { ["host"] = host, ["porta"] = porta });
        await app.RunAsync();
        return 0;
    }

    /// <summary>Caminho sem identificadores, para métricas por rota.</summary>
    private static string Rota(string caminho) => RotaExecucao().Replace(caminho, "/api/execucoes/{id}").Split("/arquivos/")[0];
}
