using System.Text;
using System.Text.RegularExpressions;

namespace ColetaPosicao;

public sealed record LinhaBruta(IReadOnlyList<string> Celulas, bool Grupo = false);
public sealed record TabelaBruta(string? Secao, IReadOnlyList<string> Cabecalhos, IReadOnlyList<LinhaBruta> Linhas);

public sealed class ResultadoTransformacao
{
    public List<Dictionary<string, object?>> Linhas { get; } = [];   // valores (números convertidos)
    public List<Dictionary<string, string?>> Textos { get; } = [];   // texto exatamente como no relatório
    public List<string> Colunas { get; } = [];
    public Dictionary<string, string> Rotulos { get; } = [];
    public List<string> Numericas { get; } = [];
    public List<string> SecoesExcluidas { get; } = [];
    public int ValoresInvalidos { get; set; }
    public List<string> Avisos { get; } = [];
}

/// <summary>Transforma as tabelas lidas em linhas de posição (puro, sem navegador; mesmas regras do Python).</summary>
public static partial class Transformacao
{
    public static readonly string[] ColunasFixas = ["secao", "classe_ativo"];

    [GeneratedRegex(@"\s+")] private static partial Regex Espacos();
    [GeneratedRegex(@"[^a-z0-9]+")] private static partial Regex NaoAlfanum();
    [GeneratedRegex(@"^0\d")] private static partial Regex ZeroAEsquerda();

    private static string Limpar(string? t) => Espacos().Replace(t ?? "", " ").Trim();

    /// <summary>"Preço Médio" → "preco_medio"; "% Resultado" → "percentual_resultado".</summary>
    public static string ChaveColuna(string cabecalho)
    {
        var sb = new StringBuilder();
        foreach (var ch in cabecalho.Replace("%", " percentual ").Normalize(NormalizationForm.FormKD))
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

    private static string Mascarar(string texto, IEnumerable<string> contas)
    {
        foreach (var c in contas) texto = Mascara.RemoverConta(texto, c) ?? "";
        return texto;
    }

    private static bool NumeroOk(string v)
    {
        try { Numeros.ConverterNumero(v); return true; }
        catch (FormatException) { return false; }
    }

    public static ResultadoTransformacao Transformar(IEnumerable<TabelaBruta> tabelas, ConfigRelatorio rel, IReadOnlyList<string> contas)
    {
        var res = new ResultadoTransformacao();
        var padroes = rel.SecoesFora.Select(p => new Regex(p, RegexOptions.IgnoreCase)).ToList();
        bool Fora(string? t) => !string.IsNullOrEmpty(t) && padroes.Any(p => p.IsMatch(t));
        void Excluir(string nome) { if (!res.SecoesExcluidas.Contains(nome)) res.SecoesExcluidas.Add(nome); }

        IReadOnlyList<string>? cabAnterior = null;
        string? classe = null;
        foreach (var tab in tabelas)
        {
            var secaoTxt = Mascarar(Limpar(tab.Secao), contas);
            string? secao = secaoTxt.Length > 0 ? secaoTxt : null;
            if (Fora(secao)) { Excluir(secao!); continue; }
            var chaves = new List<string>();
            foreach (var h in tab.Cabecalhos)
            {
                var k = Mapear(h, rel.ColunasMapa);
                var (base_, n) = (k, 2);
                while (chaves.Contains(k) || ColunasFixas.Contains(k)) k = $"{base_}_{n++}";
                chaves.Add(k);
                res.Rotulos.TryAdd(k, Limpar(h));
            }
            if (cabAnterior is null || !cabAnterior.SequenceEqual(tab.Cabecalhos)) classe = null;
            cabAnterior = tab.Cabecalhos;
            var grupoFora = false;
            foreach (var linha in tab.Linhas)
            {
                var textos = linha.Celulas.Select(c => Mascarar(Limpar(c), contas)).ToList();
                if (linha.Grupo)
                {
                    var nome = textos.Count > 0 ? textos[0] : "";
                    grupoFora = Fora(nome);
                    if (grupoFora) Excluir(nome);
                    else if (nome.Length > 0) classe = nome;
                    continue;
                }
                if (grupoFora || textos.All(t => t.Length == 0)) continue;
                var d = new Dictionary<string, string?> { ["secao"] = secao, ["classe_ativo"] = classe ?? secao };
                for (var ci = 0; ci < textos.Count; ci++)
                {
                    var k = ci < chaves.Count ? chaves[ci] : $"coluna_{ci + 1}";
                    res.Rotulos.TryAdd(k, k);
                    d[k] = textos[ci].Length > 0 ? textos[ci] : null;
                    if (!res.Colunas.Contains(k)) res.Colunas.Add(k);
                }
                res.Textos.Add(d);
            }
        }

        var numericas = res.Colunas.Where(c => rel.Numericas.Contains(c)).ToHashSet();
        if (rel.DetectarNumeros)
            foreach (var c in res.Colunas.Where(c => !numericas.Contains(c)))
            {
                var valores = res.Textos.Select(l => l.GetValueOrDefault(c)).Where(v => !string.IsNullOrEmpty(v)).Select(v => v!).ToList();
                if (valores.Count > 0 && !valores.Any(v => ZeroAEsquerda().IsMatch(v)) && valores.All(NumeroOk)) numericas.Add(c);
            }
        res.Numericas.AddRange(res.Colunas.Where(numericas.Contains));

        for (var i = 0; i < res.Textos.Count; i++)
        {
            var t = res.Textos[i];
            var v = t.ToDictionary(kv => kv.Key, kv => (object?)kv.Value);
            foreach (var c in res.Numericas)
            {
                if (t.GetValueOrDefault(c) is not { } texto) continue;
                try { v[c] = Numeros.ConverterNumero(texto); }
                catch (FormatException)
                {
                    res.ValoresInvalidos++;
                    res.Avisos.Add($"linha {i + 1}, coluna '{c}': valor não numérico");
                    v[c] = null;
                }
            }
            res.Linhas.Add(v);
        }
        return res;
    }
}
