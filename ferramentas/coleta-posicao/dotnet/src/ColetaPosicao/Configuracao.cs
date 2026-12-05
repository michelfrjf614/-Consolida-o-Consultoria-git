using System.Text.Json;

namespace ColetaPosicao;

public sealed record SeletoresLogin(string Usuario, string Senha, string Entrar, string LoginOk,
    string? ErroLogin = null, string? CodigoMfa = null, string? ConfirmarMfa = null);

public sealed record Passo(string Acao, string? Seletor = null, string? Url = null);

public sealed record ConfigRelatorio(string Tabelas, string? Conta = null, string? DataReferencia = null,
    IReadOnlyDictionary<string, string>? Colunas = null, IReadOnlyList<string>? ColunasNumericas = null)
{
    public IReadOnlyDictionary<string, string> ColunasMapa => Colunas ?? new Dictionary<string, string>();
    public IReadOnlyList<string> Numericas => ColunasNumericas ?? [];
}

/// <summary>URLs e seletores do portal (mesmo arquivo JSON da versão Python). Nunca credenciais.</summary>
public sealed record Configuracao(string UrlLogin, SeletoresLogin SeletoresLogin, ConfigRelatorio Relatorio,
    string? UrlRelatorio, IReadOnlyList<Passo> PassosAteRelatorio, int TempoLimiteMs)
{
    private static readonly HashSet<string> Acoes = ["clicar", "aguardar", "navegar"];
    private static readonly HashSet<string> Proibidas = ["usuario", "senha", "password", "user", "login", "token"];

    public static Configuracao Carregar(string caminho)
    {
        if (!File.Exists(caminho)) throw new ErroParametros($"arquivo de configuração não encontrado: {caminho}");
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(caminho));
            return DeJson(doc.RootElement);
        }
        catch (JsonException ex) { throw new ErroParametros($"configuração não é um JSON válido: {ex.Message}", ex); }
    }

    public static Configuracao DeJson(JsonElement raiz)
    {
        if (raiz.EnumerateObject().Any(p => Proibidas.Contains(p.Name.ToLowerInvariant())))
            throw new ErroParametros("credenciais não podem ficar no arquivo de configuração; use parâmetros ou variáveis de ambiente");

        var urlLogin = Exigir(raiz, "url_login", "");
        if (!(urlLogin.StartsWith("https://") || urlLogin.StartsWith("http://localhost") ||
              urlLogin.StartsWith("http://127.0.0.1") || urlLogin.StartsWith("file://")))
            throw new ErroParametros("url_login deve usar https:// (http só para localhost em testes)");

        var sl = Objeto(raiz, "seletores_login", "");
        var seletores = new SeletoresLogin(
            Exigir(sl, "usuario", "seletores_login."), Exigir(sl, "senha", "seletores_login."),
            Exigir(sl, "entrar", "seletores_login."), Exigir(sl, "login_ok", "seletores_login."),
            Texto(sl, "erro_login"), Texto(sl, "codigo_mfa"), Texto(sl, "confirmar_mfa"));

        var passos = new List<Passo>();
        if (raiz.TryGetProperty("passos_ate_relatorio", out var ps) && ps.ValueKind == JsonValueKind.Array)
        {
            var i = 0;
            foreach (var p in ps.EnumerateArray())
            {
                var acao = Texto(p, "acao");
                if (acao is null || !Acoes.Contains(acao))
                    throw new ErroParametros($"passos_ate_relatorio[{i}].acao deve ser um de [aguardar, clicar, navegar]");
                var passo = new Passo(acao, Texto(p, "seletor"), Texto(p, "url"));
                if (acao == "navegar" && passo.Url is null) throw new ErroParametros($"passos_ate_relatorio[{i}] (navegar) exige 'url'");
                if (acao != "navegar" && passo.Seletor is null) throw new ErroParametros($"passos_ate_relatorio[{i}] ({acao}) exige 'seletor'");
                passos.Add(passo);
                i++;
            }
        }

        var rel = Objeto(raiz, "relatorio", "");
        var colunas = new Dictionary<string, string>();
        if (rel.TryGetProperty("colunas", out var cs) && cs.ValueKind == JsonValueKind.Object)
            foreach (var c in cs.EnumerateObject()) colunas[c.Name] = c.Value.GetString() ?? "";
        var numericas = new List<string>();
        if (rel.TryGetProperty("colunas_numericas", out var ns) && ns.ValueKind == JsonValueKind.Array)
            numericas.AddRange(ns.EnumerateArray().Select(n => n.GetString() ?? ""));
        var relatorio = new ConfigRelatorio(Exigir(rel, "tabelas", "relatorio."), Texto(rel, "conta"),
            Texto(rel, "data_referencia"), colunas, numericas);

        var tempo = raiz.TryGetProperty("tempo_limite_ms", out var t) && t.ValueKind == JsonValueKind.Number ? t.GetInt32() : 30000;
        if (tempo is < 1000 or > 300000) throw new ErroParametros("tempo_limite_ms deve estar entre 1000 e 300000");

        return new Configuracao(urlLogin, seletores, relatorio, Texto(raiz, "url_relatorio"), passos, tempo);
    }

    private static string? Texto(JsonElement e, string chave) =>
        e.TryGetProperty(chave, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s ? s : null;

    private static string Exigir(JsonElement e, string chave, string onde) =>
        Texto(e, chave) ?? throw new ErroParametros($"configuração: '{onde}{chave}' é obrigatório");

    private static JsonElement Objeto(JsonElement e, string chave, string onde) =>
        e.TryGetProperty(chave, out var v) && v.ValueKind == JsonValueKind.Object
            ? v : throw new ErroParametros($"configuração: '{onde}{chave}' é obrigatório");
}
