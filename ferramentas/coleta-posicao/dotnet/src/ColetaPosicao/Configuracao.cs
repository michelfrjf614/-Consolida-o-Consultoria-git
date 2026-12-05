using System.Text.Json;
using System.Text.RegularExpressions;

namespace ColetaPosicao;

public sealed record SeletoresLogin(string Usuario, string Senha, string Entrar, string LoginOk,
    string? ErroLogin = null, string? CodigoMfa = null, string? ConfirmarMfa = null);

public sealed record Passo(string Acao, string? Seletor = null, string? Valor = null, string? Url = null, string? Campo = null);

public sealed record ConfigRelatorio(
    string Tabelas, string Aguardar, string? Frame = null, string? SemDados = null, string Titulos = "h1, h2, h3, h4",
    string? ProximaPagina = null, int MaxPaginas = 50, IReadOnlyList<string>? SecoesForaDaPosicao = null,
    IReadOnlyDictionary<string, string>? Colunas = null, IReadOnlyList<string>? ColunasNumericas = null,
    bool DetectarNumeros = true)
{
    public IReadOnlyList<string> SecoesFora => SecoesForaDaPosicao ?? [];
    public IReadOnlyDictionary<string, string> ColunasMapa => Colunas ?? new Dictionary<string, string>();
    public IReadOnlyList<string> Numericas => ColunasNumericas ?? [];
}

/// <summary>config.json — mesmo arquivo da versão Python. URLs, seletores e regras; nunca credenciais.</summary>
public sealed record Configuracao(
    string UrlLogin, SeletoresLogin SeletoresLogin, IReadOnlyList<Passo> Formulario, ConfigRelatorio Relatorio,
    IReadOnlyList<Passo> NavegacaoAteFormulario, IReadOnlyList<Passo> BaixarPdf, int TempoLimiteMs,
    int DiasUteisAtras, IReadOnlyList<DateOnly> FeriadosExtras, string? GrupoPadrao)
{
    public static readonly HashSet<string> Acoes =
        ["clicar", "preencher", "selecionar", "marcar", "desmarcar", "pressionar", "aguardar", "navegar", "baixar"];
    private static readonly HashSet<string> PrecisaValor = ["preencher", "selecionar", "pressionar"];
    private static readonly HashSet<string> Proibidas = ["usuario", "senha", "password", "user", "login", "token", "contas"];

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
            throw new ErroParametros("credenciais e contas não ficam no arquivo de configuração; use parâmetros, variáveis de ambiente ou a página");
        var urlLogin = Exigir(raiz, "url_login", "");
        if (!(urlLogin.StartsWith("https://") || urlLogin.StartsWith("http://localhost") || urlLogin.StartsWith("http://127.0.0.1")))
            throw new ErroParametros("url_login deve usar https:// (http só para localhost em testes)");

        var sl = Objeto(raiz, "seletores_login");
        var seletores = new SeletoresLogin(
            Exigir(sl, "usuario", "seletores_login."), Exigir(sl, "senha", "seletores_login."),
            Exigir(sl, "entrar", "seletores_login."), Exigir(sl, "login_ok", "seletores_login."),
            Texto(sl, "erro_login"), Texto(sl, "codigo_mfa"), Texto(sl, "confirmar_mfa"));
        if (!raiz.TryGetProperty("formulario", out var form) || form.ValueKind != JsonValueKind.Array || form.GetArrayLength() == 0)
            throw new ErroParametros("configuração: 'formulario' é obrigatório");
        var formulario = Passos(form, "formulario");

        var rel = Objeto(raiz, "relatorio");
        var secoes = Lista(rel, "secoes_fora_da_posicao");
        foreach (var s in secoes)
        {
            try { _ = new Regex(s); }
            catch (ArgumentException ex) { throw new ErroParametros($"relatorio.secoes_fora_da_posicao: expressão inválida '{s}'", ex); }
        }
        var colunas = new Dictionary<string, string>();
        if (rel.TryGetProperty("colunas", out var cs) && cs.ValueKind == JsonValueKind.Object)
            foreach (var c in cs.EnumerateObject()) colunas[c.Name] = c.Value.GetString() ?? "";
        var tabelas = Exigir(rel, "tabelas", "relatorio.");
        var maxPaginas = Inteiro(rel, "max_paginas", 50);
        if (maxPaginas is < 1 or > 500) throw new ErroParametros("relatorio.max_paginas deve estar entre 1 e 500");
        var relatorio = new ConfigRelatorio(tabelas, Texto(rel, "aguardar") ?? tabelas, Texto(rel, "frame"), Texto(rel, "sem_dados"),
            Texto(rel, "titulos") ?? "h1, h2, h3, h4", Texto(rel, "proxima_pagina"), maxPaginas, secoes, colunas,
            Lista(rel, "colunas_numericas"),
            !rel.TryGetProperty("detectar_numeros", out var dn) || dn.ValueKind != JsonValueKind.False);

        var tempo = Inteiro(raiz, "tempo_limite_ms", 30000);
        if (tempo is < 1000 or > 300000) throw new ErroParametros("tempo_limite_ms deve estar entre 1000 e 300000");
        var dias = 5;
        var extras = new List<DateOnly>();
        if (raiz.TryGetProperty("calendario", out var cal) && cal.ValueKind == JsonValueKind.Object)
        {
            dias = Inteiro(cal, "dias_uteis_atras", 5);
            foreach (var f in Lista(cal, "feriados_extras"))
            {
                if (!DateOnly.TryParseExact(f, "yyyy-MM-dd", out var d))
                    throw new ErroParametros("calendario.feriados_extras: use datas AAAA-MM-DD");
                extras.Add(d);
            }
        }
        if (dias is < 0 or > 60) throw new ErroParametros("calendario.dias_uteis_atras deve estar entre 0 e 60");
        var baixar = raiz.TryGetProperty("baixar_pdf", out var bp) && bp.ValueKind == JsonValueKind.Array ? Passos(bp, "baixar_pdf") : [];
        if (baixar.Count > 0 && !baixar.Any(p => p.Acao == "baixar"))
            throw new ErroParametros("baixar_pdf precisa de um passo com acao 'baixar'");
        var navegacao = raiz.TryGetProperty("navegacao_ate_formulario", out var nv) && nv.ValueKind == JsonValueKind.Array
            ? Passos(nv, "navegacao_ate_formulario") : [];
        string? grupo = raiz.TryGetProperty("parametros_padrao", out var pp) && pp.ValueKind == JsonValueKind.Object ? Texto(pp, "grupo") : null;
        return new Configuracao(urlLogin, seletores, formulario, relatorio, navegacao, baixar, tempo, dias, extras, grupo);
    }

    private static List<Passo> Passos(JsonElement lista, string nome)
    {
        var passos = new List<Passo>();
        var i = 0;
        foreach (var p in lista.EnumerateArray())
        {
            var onde = $"{nome}[{i++}]";
            var acao = Texto(p, "acao");
            if (acao is null || !Acoes.Contains(acao))
                throw new ErroParametros($"{onde}.acao deve ser um de [{string.Join(", ", Acoes.Order())}]");
            var passo = new Passo(acao, Texto(p, "seletor"),
                p.TryGetProperty("valor", out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null,
                Texto(p, "url"), Texto(p, "campo"));
            if (acao == "navegar" && passo.Url is null) throw new ErroParametros($"{onde} (navegar) exige 'url'");
            if (acao != "navegar" && passo.Seletor is null) throw new ErroParametros($"{onde} ({acao}) exige 'seletor'");
            if (PrecisaValor.Contains(acao) && passo.Valor is null) throw new ErroParametros($"{onde} ({acao}) exige 'valor'");
            passos.Add(passo);
        }
        return passos;
    }

    private static string? Texto(JsonElement e, string chave) =>
        e.TryGetProperty(chave, out var v) && v.ValueKind == JsonValueKind.String && v.GetString() is { Length: > 0 } s ? s : null;

    private static string Exigir(JsonElement e, string chave, string onde) =>
        Texto(e, chave) ?? throw new ErroParametros($"configuração: '{onde}{chave}' é obrigatório");

    private static JsonElement Objeto(JsonElement e, string chave) =>
        e.TryGetProperty(chave, out var v) && v.ValueKind == JsonValueKind.Object ? v : throw new ErroParametros($"configuração: '{chave}' é obrigatório");

    private static int Inteiro(JsonElement e, string chave, int padrao) =>
        e.TryGetProperty(chave, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt32() : padrao;

    private static List<string> Lista(JsonElement e, string chave) =>
        e.TryGetProperty(chave, out var v) && v.ValueKind == JsonValueKind.Array
            ? v.EnumerateArray().Select(x => x.GetString() ?? "").ToList() : [];
}
