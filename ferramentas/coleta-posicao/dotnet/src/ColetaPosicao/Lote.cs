using System.Diagnostics;
using System.Globalization;
using System.Text;
using System.Text.Json;

namespace ColetaPosicao;

public sealed class ResumoConta
{
    public int Indice { get; set; }
    public string Conta { get; set; } = "";
    public string Pasta { get; set; } = "";
    public string? Grupo { get; set; }
    public string Estado { get; set; } = "pendente";
    public string? Erro { get; set; }
    public int? Linhas { get; set; }
    public int? Paginas { get; set; }
    public List<string> Arquivos { get; set; } = [];
    public long? DuracaoMs { get; set; }
}

/// <summary>resumo.json — mesmo formato da versão Python (posicao-coleta-lote v1).</summary>
public sealed class ResumoLote
{
    public string Formato { get; set; } = "posicao-coleta-lote";
    public int Versao { get; set; } = 1;
    public string Id { get; set; } = "";
    public string Estado { get; set; } = "aguardando";
    public string CriadoEm { get; set; } = "";
    public string? ConcluidoEm { get; set; }
    public string DataReferencia { get; set; } = "";
    public int TotalContas { get; set; }
    public string? Erro { get; set; }
    public int? CodigoSaida { get; set; }
    public List<ResumoConta> Contas { get; set; } = [];
}

/// <summary>Um lote: um login, várias contas; cada conta gera PDF, HTML, Markdown, JSON e CSV.</summary>
public static class Lote
{
    public static string Agora() => DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:sszzz", CultureInfo.InvariantCulture);

    public static ResumoLote NovoResumo(string id, IReadOnlyList<EntradaConta> contas, DateOnly data) => new()
    {
        Id = id, CriadoEm = Agora(), DataReferencia = data.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), TotalContas = contas.Count,
        Contas = contas.Select(c => new ResumoConta { Indice = c.Indice, Conta = c.Mascarada, Pasta = c.Pasta, Grupo = c.Grupo }).ToList(),
    };

    private static readonly object TravaArquivo = new();

    public static void GravarResumo(ResumoLote resumo, string pasta)
    {
        Directory.CreateDirectory(pasta);
        lock (TravaArquivo)
        {
            var tmp = Path.Combine(pasta, "resumo.json.tmp");
            File.WriteAllText(tmp, Saida.ParaJson(resumo), new UTF8Encoding(false));
            File.Move(tmp, Path.Combine(pasta, "resumo.json"), true);
            File.WriteAllText(Path.Combine(pasta, "indice.html"), Paginas.PaginaIndice(resumo), new UTF8Encoding(false));
        }
    }

    public static async Task<ResumoLote> ExecutarAsync(Configuracao cfg, IReadOnlyList<EntradaConta> contas, DateOnly data, string pasta,
        LogJson log, OpcoesNavegador opcoes, Credenciais? cred, int? loginManualS = null, ResumoLote? resumo = null)
    {
        resumo ??= NovoResumo(log.ExecucaoId, contas, data);
        log.Proteger([.. contas.Select(c => c.Conta), .. contas.Select(c => c.Digitos)]);
        var relogio = Stopwatch.StartNew();
        var dataIso = data.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        resumo.Estado = "executando";
        GravarResumo(resumo, pasta);
        log.Info("lote.inicio", "coleta iniciada", new Dictionary<string, object?> { ["total_contas"] = contas.Count, ["data_referencia"] = dataIso });
        try
        {
            await using var sessao = await Sessao.AbrirAsync(cfg, opcoes, log);
            try
            {
                if (loginManualS is > 0) await sessao.LoginManualAsync(loginManualS.Value);
                else await sessao.LoginAsync(cred ?? throw new ErroParametros("credenciais ausentes"));
            }
            catch
            {
                await sessao.EvidenciaAsync("login");
                throw;
            }
            var todas = contas.Select(c => c.Conta).ToList();
            for (var i = 0; i < contas.Count; i++)
            {
                await UmaContaAsync(sessao, cfg, contas[i], resumo.Contas[i], data, pasta, log, todas);
                GravarResumo(resumo, pasta);
            }
        }
        catch (ErroColeta ex)
        {
            (resumo.Erro, resumo.CodigoSaida) = (ex.Message, ex.CodigoSaida);
            log.Erro("lote.falha", ex.Message, new Dictionary<string, object?> { ["tipo_erro"] = ex.Tipo, ["codigo_saida"] = ex.CodigoSaida });
        }
        catch (Exception ex)
        {
            (resumo.Erro, resumo.CodigoSaida) = ($"erro inesperado: {ex.GetType().Name}", 1);
            log.Erro("lote.falha", resumo.Erro, new Dictionary<string, object?> { ["tipo_erro"] = "erro_inesperado" });
        }

        foreach (var item in resumo.Contas.Where(c => c.Estado is "pendente" or "executando"))
            (item.Estado, item.Erro) = ("erro", $"não executada: {resumo.Erro ?? "interrompida"}");
        var estados = resumo.Contas.Select(c => c.Estado).ToHashSet();
        resumo.Estado = resumo.Erro is not null && !estados.Overlaps(["sucesso", "sem_dados"]) ? "falha"
            : estados.Contains("erro") ? "concluida_com_erros" : "concluida";
        resumo.CodigoSaida = resumo.Estado switch { "concluida" => 0, "concluida_com_erros" => 6, _ => resumo.CodigoSaida ?? 1 };
        resumo.ConcluidoEm = Agora();
        GravarResumo(resumo, pasta);
        int Conta(string e) => resumo.Contas.Count(c => c.Estado == e);
        log.Info("lote.concluido", "coleta finalizada", new Dictionary<string, object?>
        {
            ["estado"] = resumo.Estado, ["total_contas"] = contas.Count, ["contas_sucesso"] = Conta("sucesso"),
            ["contas_sem_dados"] = Conta("sem_dados"), ["contas_erro"] = Conta("erro"), ["data_referencia"] = dataIso,
            ["duracao_ms"] = relogio.ElapsedMilliseconds,
        });
        return resumo;
    }

    private static async Task UmaContaAsync(Sessao sessao, Configuracao cfg, EntradaConta entrada, ResumoConta item, DateOnly data,
        string pastaLote, LogJson log, IReadOnlyList<string> todas)
    {
        var relogio = Stopwatch.StartNew();
        var pasta = Path.Combine(pastaLote, entrada.Pasta);
        Directory.CreateDirectory(pasta);
        item.Estado = "executando";
        log.Info("conta.inicio", "coletando conta", new Dictionary<string, object?> { ["conta"] = entrada.Mascarada, ["indice"] = entrada.Indice });
        try
        {
            var coleta = await sessao.ColetarContaAsync(entrada, data, pasta);
            var res = Transformacao.Transformar(coleta.Tabelas, cfg.Relatorio, todas);
            foreach (var aviso in res.Avisos)
                log.Aviso("extracao.valor_invalido", aviso, new Dictionary<string, object?> { ["conta"] = entrada.Mascarada });
            var estado = coleta.SemDados ? "sem_dados" : "sucesso";
            var coletadoEm = Agora();
            var dataBr = data.ToString("dd/MM/yyyy", CultureInfo.InvariantCulture);
            var arquivos = new List<string>();
            if (coleta.Pdf is not null) arquivos.Add("posicao.pdf");
            var utf8 = new UTF8Encoding(false);
            await File.WriteAllTextAsync(Path.Combine(pasta, "posicao.html"),
                Paginas.PaginaConta(entrada.Mascarada, dataBr, coletadoEm, estado, coleta.Pdf is not null, coleta.Paginas, res, coleta.SemDados), utf8);
            await File.WriteAllTextAsync(Path.Combine(pasta, "posicao.md"), Paginas.Markdown(entrada.Mascarada, dataBr, coletadoEm, res, coleta.SemDados), utf8);
            arquivos.AddRange(["posicao.html", "posicao.md"]);
            arquivos.AddRange(Saida.GravarJsonCsv(Saida.DocumentoConta(log.ExecucaoId, coletadoEm, entrada.Mascarada,
                data.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), estado, coleta.Paginas.Count, res), pasta));
            (item.Estado, item.Linhas, item.Paginas, item.Arquivos, item.Erro) = (estado, res.Linhas.Count, coleta.Paginas.Count, arquivos, null);
            log.Info("conta.concluida", "conta coletada", new Dictionary<string, object?>
            {
                ["conta"] = entrada.Mascarada, ["estado"] = estado, ["linhas"] = res.Linhas.Count, ["paginas"] = coleta.Paginas.Count,
                ["pdf"] = coleta.Pdf is not null, ["secoes_excluidas"] = res.SecoesExcluidas.Count,
                ["valores_invalidos"] = res.ValoresInvalidos, ["duracao_ms"] = relogio.ElapsedMilliseconds,
            });
        }
        catch (Exception ex) // uma conta com erro não interrompe as demais
        {
            await sessao.EvidenciaAsync(entrada.Pasta);
            var msg = ex is ErroColeta ec ? ec.Message : $"erro inesperado: {ex.GetType().Name}";
            (item.Estado, item.Erro) = ("erro", msg);
            log.Erro("conta.falha", msg, new Dictionary<string, object?>
            {
                ["conta"] = entrada.Mascarada, ["tipo_erro"] = ex is ErroColeta e2 ? e2.Tipo : "erro_inesperado",
                ["duracao_ms"] = relogio.ElapsedMilliseconds,
            });
        }
        item.DuracaoMs = relogio.ElapsedMilliseconds;
    }
}
