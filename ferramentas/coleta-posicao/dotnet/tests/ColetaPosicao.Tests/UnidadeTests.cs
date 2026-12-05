using System.Globalization;
using System.Text.Json;

namespace ColetaPosicao.Tests;

public class UnidadeTests
{
    private static DateOnly D(string s) => DateOnly.ParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture);

    // ---------- calendário (D-5 dias úteis) ----------
    [Theory]
    [InlineData("2026-12-05", 5, "2026-11-30")] // sábado -> 4, 3, 2, 1, 30
    [InlineData("2026-12-07", 5, "2026-11-30")]
    [InlineData("2026-12-05", 1, "2026-12-04")]
    [InlineData("2026-12-07", 1, "2026-12-04")]
    [InlineData("2026-11-23", 1, "2026-11-19")] // 20/11 feriado
    [InlineData("2026-12-28", 1, "2026-12-24")]
    [InlineData("2026-12-05", 0, "2026-12-05")]
    public void DiasUteisAtras(string hoje, int n, string esperado) => Assert.Equal(D(esperado), Calendario.DiasUteisAtras(D(hoje), n));

    [Fact]
    public void FeriadosMoveis2026()
    {
        Assert.Equal(D("2026-04-05"), Calendario.Pascoa(2026));
        var f = Calendario.FeriadosNacionais(2026);
        Assert.Subset(f, new HashSet<DateOnly> { D("2026-02-16"), D("2026-02-17"), D("2026-04-03"), D("2026-06-04") });
        Assert.DoesNotContain(D("2023-11-20"), Calendario.FeriadosNacionais(2023));
    }

    [Fact]
    public void FeriadoExtra() => Assert.Equal(D("2026-11-30"), Calendario.DiasUteisAtras(D("2026-12-02"), 1, [D("2026-12-01")]));

    [Fact]
    public void LerData()
    {
        Assert.Equal(D("2026-11-30"), Calendario.LerData("30/11/2026"));
        Assert.Equal(D("2026-11-30"), Calendario.LerData("2026-11-30"));
        Assert.Throws<FormatException>(() => Calendario.LerData("31/02/2026"));
    }

    // ---------- contas ----------
    [Fact]
    public void LerContas()
    {
        var cs = Contas.Ler(["# comentário", "123.456-7", "", "7654321;Grupo B"], "Grupo A");
        Assert.Equal([(1, "1234567", "Grupo A", "01_12345XX"), (2, "7654321", "Grupo B", "02_76543XX")],
            cs.Select(c => (c.Indice, c.Digitos, c.Grupo, c.Pasta)));
    }

    [Theory]
    [InlineData("")]
    [InlineData("# só comentário")]
    [InlineData("70241XX")]
    [InlineData("abc")]
    [InlineData("12")]
    public void LerContasInvalidas(string linha) => Assert.Throws<ErroParametros>(() => Contas.Ler(linha.Length == 0 ? [] : [linha]));

    // ---------- máscara e números ----------
    [Theory]
    [InlineData("1234567", "12345XX")]
    [InlineData("12345-6", "1234XX")]
    [InlineData("123", "1XX")]
    [InlineData("12", "XX")]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void MascararConta(string? entrada, string? esperado) => Assert.Equal(esperado, Mascara.MascararConta(entrada));

    [Fact]
    public void RemoverContaEmTexto()
    {
        Assert.Equal("Carteira 12345XX", Mascara.RemoverConta("Carteira 1234567", "1234567"));
        Assert.Equal("Conta 12345XX", Mascara.RemoverConta("Conta 12345-67", "1234567"));
        Assert.Equal("11234567", Mascara.RemoverConta("11234567", "1234567"));
    }

    [Theory]
    [InlineData("R$ 1.234,56", "1234.56")]
    [InlineData("1.234.567", "1234567")]
    [InlineData("(R$ 1,50)", "-1.50")]
    [InlineData("-10,5%", "-10.5")]
    [InlineData("1.234,56-", "-1234.56")]
    [InlineData("0,00", "0.00")]
    [InlineData("-", null)]
    public void ConverterNumero(string entrada, string? esperado) =>
        Assert.Equal(esperado is null ? null : decimal.Parse(esperado, CultureInfo.InvariantCulture), Numeros.ConverterNumero(entrada));

    [Theory]
    [InlineData("abc")]
    [InlineData("1,2,3")]
    [InlineData("1.2.3")]
    [InlineData("R$")]
    public void ConverterNumeroInvalido(string entrada) => Assert.Throws<FormatException>(() => Numeros.ConverterNumero(entrada));

    // ---------- transformação ----------
    private static ConfigRelatorio Rel(IReadOnlyList<string>? numericas = null) =>
        new("table", "table", SecoesForaDaPosicao: ["rentabilidade", "evolu[cç][aã]o patrimonial"], ColunasNumericas: numericas);

    private static LinhaBruta L(params string[] c) => new(c);
    private static LinhaBruta G(string c) => new([c], true);

    [Fact]
    public void ChaveColuna()
    {
        Assert.Equal("preco_medio", Transformacao.ChaveColuna("Preço Médio"));
        Assert.Equal("percentual_resultado", Transformacao.ChaveColuna("% Resultado"));
    }

    [Fact]
    public void TransformarClassesCorteENumeros()
    {
        string[] cab = ["Código", "Quantidade", "Valor", "Conta"];
        var tabelas = new[]
        {
            new TabelaBruta("Posição", cab, [G("AÇÕES"), L("ABCD3", "100", "R$ 1.000,00", "1234567"), L("", "", "", ""), G("FII"), L("IJKL11", "10", "R$ 5,00", "-")]),
            new TabelaBruta("Posição (continuação)", cab, [L("XPTO", "1", "R$ 2,00", "0123")]),
            new TabelaBruta("Rentabilidade", ["Mês", "Carteira"], [L("11/2026", "1,0%")]),
            new TabelaBruta("Resumo", cab, [G("Evolução patrimonial"), L("x", "1", "2", "3")]),
        };
        var r = Transformacao.Transformar(tabelas, Rel(), ["1234567"]);
        Assert.Equal(["Rentabilidade", "Evolução patrimonial"], r.SecoesExcluidas);
        Assert.Equal(["AÇÕES", "FII", "FII"], r.Textos.Select(l => l["classe_ativo"]));
        Assert.Equal(["quantidade", "valor"], r.Numericas);
        Assert.Equal(100m, r.Linhas[0]["quantidade"]);
        Assert.Equal(1000.00m, r.Linhas[0]["valor"]);
        Assert.Equal("12345XX", r.Textos[0]["conta"]);
        Assert.Equal("Valor", r.Rotulos["valor"]);
    }

    [Fact]
    public void ColunaNumericaExplicitaComValorInvalido()
    {
        var r = Transformacao.Transformar([new TabelaBruta(null, ["A", "B"], [L("x", "abc"), L("y", "1,0")])], Rel(["b"]), []);
        Assert.Equal(1, r.ValoresInvalidos);
        Assert.Null(r.Linhas[0]["b"]);
        Assert.Equal(1.0m, r.Linhas[1]["b"]);
    }

    [Fact]
    public void MarkdownEscapaBarraVertical()
    {
        var res = Transformacao.Transformar([new TabelaBruta("P", ["Nome"], [L("A|B")])], Rel(), []);
        var md = Paginas.Markdown("12345XX", "30/11/2026", "agora", res, false);
        Assert.Contains("| A\\|B |", md);
        Assert.Contains("## P", md);
    }

    [Fact]
    public void PreencherModeloNaoReinterpretaConteudo() =>
        Assert.Equal("{{B}}-x", Paginas.PreencherModelo("{{A}}-{{B}}", new Dictionary<string, string> { ["A"] = "{{B}}", ["B"] = "x" }));

    // ---------- configuração ----------
    private static string Cfg(string extra = "") => $$"""
        { "url_login": "https://portal.exemplo.com.br/login",
          "seletores_login": { "usuario": "#u", "senha": "#s", "entrar": "#e", "login_ok": "#ok" },
          "formulario": [ { "acao": "clicar", "seletor": "#gerar" } ],
          "relatorio": { "tabelas": "table" } {{extra}} }
        """;

    private static Configuracao Parse(string json) => Configuracao.DeJson(JsonDocument.Parse(json).RootElement);

    [Fact]
    public void ConfigValidaComPadroes()
    {
        var c = Parse(Cfg());
        Assert.Equal((30000, 5, "table"), (c.TempoLimiteMs, c.DiasUteisAtras, c.Relatorio.Aguardar));
    }

    [Fact]
    public void ConfigExemploValida()
    {
        var c = Configuracao.Carregar(Path.Combine(PortalFicticio.Raiz, "config.exemplo.json"));
        Assert.Equal("Grupo A", c.GrupoPadrao);
        Assert.Equal(7, c.Formulario.Count);
    }

    [Theory]
    [InlineData(""", "senha": "x" """)]
    [InlineData(""", "contas": ["1"] """)]
    [InlineData(""", "tempo_limite_ms": 10 """)]
    [InlineData(""", "calendario": { "feriados_extras": ["01/12/2026"] } """)]
    [InlineData(""", "baixar_pdf": [ { "acao": "clicar", "seletor": "#s" } ] """)]
    public void ConfigInvalida(string extra) => Assert.Throws<ErroParametros>(() => Parse(Cfg(extra)));

    [Theory]
    [InlineData("https://portal", "http://portal")]
    [InlineData("\"acao\": \"clicar\"", "\"acao\": \"apagar\"")]
    [InlineData("\"acao\": \"clicar\", \"seletor\": \"#gerar\"", "\"acao\": \"preencher\", \"seletor\": \"#gerar\"")]
    [InlineData("\"tabelas\": \"table\"", "\"tabelas\": \"t\", \"secoes_fora_da_posicao\": [\"(\"]")]
    public void ConfigInvalidaPorTroca(string de, string para) => Assert.Throws<ErroParametros>(() => Parse(Cfg().Replace(de, para)));
}
