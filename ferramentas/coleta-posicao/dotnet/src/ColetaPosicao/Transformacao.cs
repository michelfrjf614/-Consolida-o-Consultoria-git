using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace ColetaPosicao;

public sealed record TabelaBruta(string? Secao, IReadOnlyList<string> Cabecalhos, IReadOnlyList<IReadOnlyList<string>> Linhas);

public sealed class ResultadoTransformacao
{
    public List<Dictionary<string, object?>> Linhas { get; } = [];
    public List<string> Colunas { get; } = [];
    public int ValoresInvalidos { get; set; }
    public List<string> Avisos { get; } = [];
}

/// <summary>Transforma as tabelas lidas em linhas normalizadas (puro, sem navegador; mesmas regras do Python).</summary>
public static partial class Transformacao
{
    [GeneratedRegex(@"\s+")] private static partial Regex Espacos();
    [GeneratedRegex(@"[^a-z0-9]+")] private static partial Regex NaoAlfanum();
    [GeneratedRegex(@"\d{2}/\d{2}/\d{4}")] private static partial Regex DataBr();
    [GeneratedRegex(@"\d{4}-\d{2}-\d{2}")] private static partial Regex DataIso();

    private static string Limpar(string? t) => Espacos().Replace(t ?? "", " ").Trim();

    /// <summary>"Preço Médio" → "preco_medio".</summary>
    public static string ChaveColuna(string cabecalho)
    {
        var sb = new StringBuilder();
        foreach (var ch in cabecalho.Normalize(NormalizationForm.FormKD))
            if (ch < 128) sb.Append(ch);
        var chave = NaoAlfanum().Replace(sb.ToString().ToLowerInvariant(), "_").Trim('_');
        return chave.Length > 0 ? chave : "coluna";
    }

    private static string Mapear(string cabecalho, IReadOnlyDictionary<string, string> colunas)
    {
        var c = Limpar(cabecalho);
        if (colunas.TryGetValue(c, out var destino)) return destino;
        foreach (var (origem, dest) in colunas)
            if (string.Equals(Limpar(origem), c, StringComparison.OrdinalIgnoreCase)) return dest;
        return ChaveColuna(c);
    }

    /// <summary>"28/11/2026" → "2026-11-28". Se não reconhecer, devolve o texto limpo.</summary>
    public static string? DataParaIso(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto)) return null;
        var t = Limpar(texto);
        var m = DataBr().Match(t);
        if (m.Success && DateOnly.TryParseExact(m.Value, "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d))
            return d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var iso = DataIso().Match(t);
        return iso.Success ? iso.Value : t;
    }

    public static ResultadoTransformacao Transformar(IEnumerable<TabelaBruta> tabelas, ConfigRelatorio rel, string? contaBruta)
    {
        var res = new ResultadoTransformacao();
        var numericas = rel.Numericas.ToHashSet();
        res.Colunas.Add("secao");
        var ti = 0;
        foreach (var tab in tabelas)
        {
            ti++;
            var chaves = new List<string>();
            foreach (var h in tab.Cabecalhos)
            {
                var k = Mapear(h, rel.ColunasMapa);
                var (base_, n) = (k, 2);
                while (chaves.Contains(k)) k = $"{base_}_{n++}";
                chaves.Add(k);
            }
            var li = 0;
            foreach (var celulas in tab.Linhas)
            {
                li++;
                if (celulas.All(c => Limpar(c).Length == 0)) continue;
                var linha = new Dictionary<string, object?>
                {
                    ["secao"] = tab.Secao is null ? null : Mascara.RemoverConta(Limpar(tab.Secao), contaBruta),
                };
                for (var ci = 0; ci < celulas.Count; ci++)
                {
                    var k = ci < chaves.Count ? chaves[ci] : $"coluna_{ci + 1}";
                    var texto = Mascara.RemoverConta(Limpar(celulas[ci]), contaBruta)!;
                    object? valor = texto.Length > 0 ? texto : null;
                    if (numericas.Contains(k))
                    {
                        try { valor = Numeros.ConverterNumero(texto); }
                        catch (FormatException)
                        {
                            res.ValoresInvalidos++;
                            res.Avisos.Add($"tabela {ti}, linha {li}, coluna '{k}': valor não numérico");
                            valor = null;
                        }
                    }
                    linha[k] = valor;
                    if (!res.Colunas.Contains(k)) res.Colunas.Add(k);
                }
                res.Linhas.Add(linha);
            }
        }
        return res;
    }
}
