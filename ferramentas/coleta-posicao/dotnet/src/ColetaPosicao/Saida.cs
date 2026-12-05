using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace ColetaPosicao;

/// <summary>Gravação em JSON e CSV (CSV em pt-BR: ';' e vírgula decimal, UTF-8 com BOM) — mesmo formato do Python.</summary>
public static class Saida
{
    public const string Formato = "posicao-coleta";
    public const int VersaoFormato = 1;

    private static readonly JsonSerializerOptions OpcoesJson = new()
    {
        WriteIndented = true,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    public static Dictionary<string, object?> MontarDocumento(string execucaoId, string coletadoEm, string? conta,
        string? dataRef, IReadOnlyList<string> colunas, IReadOnlyList<Dictionary<string, object?>> linhas) => new()
    {
        ["formato"] = Formato,
        ["versao"] = VersaoFormato,
        ["execucao_id"] = execucaoId,
        ["coletado_em"] = coletadoEm,
        ["conta"] = conta,
        ["data_referencia"] = dataRef,
        ["total_linhas"] = linhas.Count,
        ["colunas"] = colunas,
        ["linhas"] = linhas,
    };

    public static string ParaJson(Dictionary<string, object?> doc) => JsonSerializer.Serialize(doc, OpcoesJson);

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

    public static List<string> Gravar(Dictionary<string, object?> doc, string pasta, string formato)
    {
        Directory.CreateDirectory(pasta);
        var data = (string?)doc["data_referencia"] ?? ((string)doc["coletado_em"]!)[..10];
        var nomeBase = $"posicao_{data}_{((string)doc["execucao_id"]!)[..8]}";
        var arquivos = new List<string>();
        if (formato is "json" or "ambos")
        {
            var caminho = Path.Combine(pasta, nomeBase + ".json");
            File.WriteAllText(caminho, ParaJson(doc), new UTF8Encoding(false));
            arquivos.Add(caminho);
        }
        if (formato is "csv" or "ambos")
        {
            var caminho = Path.Combine(pasta, nomeBase + ".csv");
            string[] fixas = ["execucao_id", "coletado_em", "conta", "data_referencia"];
            var colunas = (IReadOnlyList<string>)doc["colunas"]!;
            var sb = new StringBuilder();
            sb.Append(string.Join(';', fixas.Concat(colunas).Select(Celula))).Append("\r\n");
            foreach (var linha in (IReadOnlyList<Dictionary<string, object?>>)doc["linhas"]!)
            {
                var valores = fixas.Select(c => doc[c]).Concat(colunas.Select(c => linha.GetValueOrDefault(c)));
                sb.Append(string.Join(';', valores.Select(Celula))).Append("\r\n");
            }
            File.WriteAllText(caminho, sb.ToString(), new UTF8Encoding(true));
            arquivos.Add(caminho);
        }
        return arquivos;
    }
}
