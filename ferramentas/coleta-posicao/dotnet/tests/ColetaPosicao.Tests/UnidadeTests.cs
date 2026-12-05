using System.Text.Json;
using ColetaPosicao;

namespace ColetaPosicao.Tests;

public class UnidadeTests
{
    [Theory]
    [InlineData("1234567", "12345XX")]
    [InlineData("12345-6", "1234XX")]
    [InlineData(" 98.765-4 ", "9876XX")]
    [InlineData("123", "1XX")]
    [InlineData("12", "XX")]
    [InlineData("", null)]
    [InlineData(null, null)]
    [InlineData("abc", null)]
    public void MascararConta(string? entrada, string? esperado) => Assert.Equal(esperado, Mascara.MascararConta(entrada));

    [Fact]
    public void RemoverContaEmTexto()
    {
        Assert.Equal("Conta 12345XX ativa", Mascara.RemoverConta("Conta 1234567 ativa", "1234567"));
        Assert.Equal("Conta 12345XX", Mascara.RemoverConta("Conta 12345-67", "1234567"));
        Assert.Equal("11234567", Mascara.RemoverConta("11234567", "1234567"));
    }

    [Theory]
    [InlineData("R$ 1.234,56", "1234.56")]
    [InlineData("1.234.567", "1234567")]
    [InlineData("1,234.56", "1234.56")]
    [InlineData("(R$ 1,50)", "-1.50")]
    [InlineData("-10,5%", "-10.5")]
    [InlineData("1.234,56-", "-1234.56")]
    [InlineData("12.5", "12.5")]
    [InlineData("0,00", "0.00")]
    [InlineData("-", null)]
    [InlineData("", null)]
    [InlineData(null, null)]
    public void ConverterNumero(string? entrada, string? esperado) =>
        Assert.Equal(esperado is null ? null : decimal.Parse(esperado, System.Globalization.CultureInfo.InvariantCulture),
            Numeros.ConverterNumero(entrada));

    [Theory]
    [InlineData("abc")]
    [InlineData("1,2,3")]
    [InlineData("1.2.3")]
    [InlineData("R$")]
    public void ConverterNumeroInvalido(string entrada) => Assert.Throws<FormatException>(() => Numeros.ConverterNumero(entrada));

    [Fact]
    public void DataParaIso()
    {
        Assert.Equal("2026-11-28", Transformacao.DataParaIso("Posição em 28/11/2026"));
        Assert.Equal("2026-11-28", Transformacao.DataParaIso("2026-11-28"));
        Assert.Null(Transformacao.DataParaIso(null));
    }

    [Fact]
    public void TransformarMapeiaConverteEMascara()
    {
        var rel = new ConfigRelatorio("table", null, null,
            new Dictionary<string, string> { ["Ativo"] = "ativo", ["Valor bruto"] = "valor_bruto" }, ["valor_bruto"]);
        var tabs = new[]
        {
            new TabelaBruta("RF", ["Ativo", "Valor  bruto", "Preço Médio", "Ativo"],
                [["CDB X", "R$ 10,00", "1", "dup"], ["", "", "", ""], ["Conta 1234567", "abc", "2", ""]]),
        };
        var r = Transformacao.Transformar(tabs, rel, "1234567");
        Assert.Equal(["secao", "ativo", "valor_bruto", "preco_medio", "ativo_2"], r.Colunas);
        Assert.Equal(2, r.Linhas.Count);
        Assert.Equal(10.00m, r.Linhas[0]["valor_bruto"]);
        Assert.Equal("dup", r.Linhas[0]["ativo_2"]);
        Assert.Equal("Conta 12345XX", r.Linhas[1]["ativo"]);
        Assert.Null(r.Linhas[1]["valor_bruto"]);
        Assert.Equal(1, r.ValoresInvalidos);
    }

    private static string Cfg(string extra = "") => $$"""
        { "url_login": "https://portal.exemplo.com.br/login",
          "seletores_login": { "usuario": "#u", "senha": "#s", "entrar": "#e", "login_ok": "#ok" },
          "relatorio": { "tabelas": "table" } {{extra}} }
        """;

    [Fact]
    public void ConfigValida() => Assert.Equal(30000, Configuracao.DeJson(JsonDocument.Parse(Cfg()).RootElement).TempoLimiteMs);

    [Theory]
    [InlineData(""", "senha": "x" """)]
    [InlineData(""", "tempo_limite_ms": 10 """)]
    [InlineData(""", "passos_ate_relatorio": [ { "acao": "apagar", "seletor": "#x" } ] """)]
    public void ConfigInvalida(string extra) =>
        Assert.Throws<ErroParametros>(() => Configuracao.DeJson(JsonDocument.Parse(Cfg(extra)).RootElement));

    [Fact]
    public void ConfigComHttpExternoRecusada() =>
        Assert.Throws<ErroParametros>(() => Configuracao.DeJson(JsonDocument.Parse(
            Cfg().Replace("https://portal", "http://portal")).RootElement));
}
