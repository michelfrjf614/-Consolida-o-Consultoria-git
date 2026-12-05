using System.Text.Encodings.Web;
using System.Text.Json;

namespace ColetaPosicao;

/// <summary>Log estruturado em JSON (uma linha por evento, em stderr) — pronto para Dynatrace/OneAgent ou Data Lake.</summary>
public sealed class LogJson(string execucaoId, TextWriter? saida = null, string servico = "coleta-posicao")
{
    private static readonly JsonSerializerOptions Opcoes = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
    private readonly TextWriter _saida = saida ?? Console.Error;
    private readonly List<string> _segredos = [];

    public string ExecucaoId { get; } = execucaoId;

    /// <summary>Registra valores que nunca podem aparecer no log (senha, usuário, conta).</summary>
    public void Proteger(params string?[] valores) =>
        _segredos.AddRange(valores.Where(v => v is { Length: >= 3 })!);

    public void Evento(string nivel, string evento, string mensagem, IDictionary<string, object?>? campos = null)
    {
        var registro = new Dictionary<string, object?>
        {
            ["timestamp"] = DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffzzz"),
            ["level"] = nivel,
            ["service.name"] = servico,
            ["execucao_id"] = ExecucaoId,
            ["evento"] = evento,
            ["content"] = mensagem,
        };
        if (campos is not null)
            foreach (var (k, v) in campos) registro[k] = v;
        var linha = JsonSerializer.Serialize(registro, Opcoes);
        foreach (var s in _segredos) linha = linha.Replace(s, "***");
        lock (_saida) { _saida.WriteLine(linha); _saida.Flush(); }
    }

    public void Info(string evento, string mensagem, IDictionary<string, object?>? campos = null) => Evento("INFO", evento, mensagem, campos);
    public void Aviso(string evento, string mensagem, IDictionary<string, object?>? campos = null) => Evento("WARN", evento, mensagem, campos);
    public void Erro(string evento, string mensagem, IDictionary<string, object?>? campos = null) => Evento("ERROR", evento, mensagem, campos);
}
