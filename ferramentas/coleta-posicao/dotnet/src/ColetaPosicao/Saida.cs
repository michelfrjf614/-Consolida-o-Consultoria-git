using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace ColetaPosicao;

/// <summary>Arquivos por conta: JSON e CSV (CSV pt-BR: ';' e vírgula decimal, UTF-8 com BOM) — mesmo formato do Python.</summary>
public static class Saida
{
    public const string Formato = "posicao-coleta";
    public const int VersaoFormato = 2;

    public static readonly JsonSerializerOptions OpcoesJson = new()
    {
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    };

    public static Dictionary<string, object?> DocumentoConta(string execucaoId, string coletadoEm, string conta, string dataIso,
        string estado, int paginas, ResultadoTransformacao res) => new()
    {
        ["formato"] = Formato, ["versao"] = VersaoFormato, ["execucao_id"] = execucaoId, ["coletado_em"] = coletadoEm,
        ["conta"] = conta, ["data_referencia"] = dataIso, ["estado"] = estado, ["paginas"] = paginas,
        ["secoes_excluidas"] = res.SecoesExcluidas, ["total_linhas"] = res.Linhas.Count,
        ["colunas"] = Transformacao.ColunasFixas.Concat(res.Colunas).ToList(), ["rotulos"] = res.Rotulos,
        ["colunas_numericas"] = res.Numericas, ["linhas"] = res.Linhas,
    };

    public static string ParaJson(object doc) => JsonSerializer.Serialize(doc, OpcoesJson);

    private static string Celula(object? v)
    {
        var t = v switch
        {
            null => "",
            decimal d => d.ToString(CultureInfo.InvariantCulture).Replace('.', ','),
            _ => Convert.ToString(v, CultureInfo.InvariantCulture) ?? "",
        };
        return t.IndexOfAny([';', '"', '\n', '\r']) >= 0 ? "\"" + t.Replace("\"", "\"\"") + "\"" : t;
    }

    public static List<string> GravarJsonCsv(Dictionary<string, object?> doc, string pasta)
    {
        File.WriteAllText(Path.Combine(pasta, "posicao.json"), ParaJson(doc), new UTF8Encoding(false));
        string[] fixas = ["execucao_id", "coletado_em", "conta", "data_referencia"];
        var colunas = (List<string>)doc["colunas"]!;
        var sb = new StringBuilder();
        sb.Append(string.Join(';', fixas.Concat(colunas).Select(Celula))).Append("\r\n");
        foreach (var linha in (List<Dictionary<string, object?>>)doc["linhas"]!)
            sb.Append(string.Join(';', fixas.Select(c => doc[c]).Concat(colunas.Select(c => linha.GetValueOrDefault(c))).Select(Celula))).Append("\r\n");
        File.WriteAllText(Path.Combine(pasta, "posicao.csv"), sb.ToString(), new UTF8Encoding(true));
        return ["posicao.json", "posicao.csv"];
    }
}
