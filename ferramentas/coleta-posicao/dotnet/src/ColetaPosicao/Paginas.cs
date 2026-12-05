using System.Text;
using System.Text.RegularExpressions;

namespace ColetaPosicao;

public sealed record PaginaCapturada(string Html, byte[] Png);

/// <summary>Página HTML por conta (visão completa + corte + somente posição) e Markdown — mesmo resultado do Python.</summary>
public static partial class Paginas
{
    public static readonly IReadOnlyDictionary<string, string> RotuloEstado = new Dictionary<string, string>
    {
        ["sucesso"] = "Sucesso", ["sem_dados"] = "Sem dados", ["erro"] = "Erro", ["pendente"] = "Pendente",
        ["executando"] = "Executando", ["concluida"] = "Concluída", ["concluida_com_erros"] = "Concluída com erros",
        ["falha"] = "Falha", ["aguardando"] = "Aguardando",
    };

    [GeneratedRegex(@"\{\{([A-Z_]+)\}\}")] private static partial Regex Marcador();
    [GeneratedRegex(@"\s+")] private static partial Regex Espacos();

    /// <summary>Igual ao html.escape do Python (quote=True).</summary>
    public static string Esc(string? s) => (s ?? "").Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;")
        .Replace("\"", "&quot;").Replace("'", "&#x27;");

    /// <summary>Substituição em uma passada: o conteúdo inserido nunca é reinterpretado.</summary>
    public static string PreencherModelo(string modelo, IReadOnlyDictionary<string, string> valores) =>
        Marcador().Replace(modelo, m => valores.TryGetValue(m.Groups[1].Value, out var v) ? v : m.Value);

    private static string Rotulo(string estado) => RotuloEstado.GetValueOrDefault(estado, estado);

    public static List<(string Classe, List<Dictionary<string, string?>> Itens)> Agrupar(ResultadoTransformacao res)
    {
        var grupos = new List<(string, List<Dictionary<string, string?>>)>();
        foreach (var linha in res.Textos)
        {
            var classe = linha.GetValueOrDefault("classe_ativo") ?? "Sem classe";
            var i = grupos.FindIndex(g => g.Item1 == classe);
            if (i < 0) grupos.Add((classe, [linha])); else grupos[i].Item2.Add(linha);
        }
        return grupos;
    }

    private static string Md(string? v) => Espacos().Replace(v ?? "", " ").Replace("|", "\\|").Trim();

    public static string Markdown(string conta, string dataBr, string coletadoEm, ResultadoTransformacao res, bool semDados)
    {
        var l = new List<string> { $"# Posição da conta {conta}", "", $"- Data de referência: {dataBr}", $"- Coletado em: {coletadoEm}" };
        if (res.SecoesExcluidas.Count > 0) l.Add($"- Seções retiradas (fora da posição): {string.Join("; ", res.SecoesExcluidas)}");
        if (semDados) l.AddRange(["", "_O portal não retornou registros para esta conta nesta data._"]);
        foreach (var (classe, itens) in Agrupar(res))
        {
            l.AddRange(["", $"## {Md(classe)}", "",
                "| " + string.Join(" | ", res.Colunas.Select(c => Md(res.Rotulos.GetValueOrDefault(c, c)))) + " |",
                "| " + string.Join(" | ", res.Colunas.Select(c => res.Numericas.Contains(c) ? "---:" : "---")) + " |"]);
            l.AddRange(itens.Select(i => "| " + string.Join(" | ", res.Colunas.Select(c => Md(i.GetValueOrDefault(c)))) + " |"));
        }
        return string.Join("\n", l) + "\n";
    }

    public static string HtmlPosicao(ResultadoTransformacao res, bool semDados)
    {
        if (semDados || res.Textos.Count == 0)
            return "<p class=\"nota\">O portal não retornou registros de posição para esta conta nesta data.</p>";
        var cab = string.Concat(res.Colunas.Select(c => $"<th>{Esc(res.Rotulos.GetValueOrDefault(c, c))}</th>"));
        var partes = Agrupar(res).Select(g =>
        {
            var corpo = string.Concat(g.Itens.Select(i => "<tr>" + string.Concat(res.Colunas.Select(c => $"<td>{Esc(i.GetValueOrDefault(c))}</td>")) + "</tr>"));
            return $"<h3 class=\"classe\">{Esc(g.Classe)}</h3>\n<table class=\"dados\"><thead><tr>{cab}</tr></thead><tbody>{corpo}</tbody></table>";
        });
        return string.Join("\n", partes);
    }

    public static string HtmlPaginas(IReadOnlyList<PaginaCapturada> paginas)
    {
        if (paginas.Count == 0) return "<p class=\"nota\">Nenhuma página capturada.</p>";
        var sb = new List<string>();
        for (var n = 1; n <= paginas.Count; n++)
        {
            var p = paginas[n - 1];
            sb.Add($"<article class=\"pagina\"><h3>Página {n} de {paginas.Count}</h3>" +
                   $"<figure><img alt=\"Captura da página {n}\" src=\"data:image/png;base64,{Convert.ToBase64String(p.Png)}\"></figure>" +
                   $"<details><summary>HTML copiado da página {n}</summary>" +
                   $"<iframe class=\"copia\" sandbox title=\"Cópia da página {n}\" srcdoc=\"{Esc(p.Html)}\"></iframe></details></article>");
        }
        return string.Join("\n", sb);
    }

    public static string PaginaConta(string conta, string dataBr, string coletadoEm, string estado, bool temPdf,
        IReadOnlyList<PaginaCapturada> paginas, ResultadoTransformacao res, bool semDados) =>
        PreencherModelo(Recursos.Texto("recursos/modelo_conta.html"), new Dictionary<string, string>
        {
            ["TITULO"] = Esc($"Posição — conta {conta} — {dataBr}"),
            ["CONTA"] = Esc(conta),
            ["DATA"] = Esc(dataBr),
            ["GERADO_EM"] = Esc(coletadoEm),
            ["ESTADO"] = Esc(Rotulo(estado)),
            ["LINK_PDF"] = temPdf ? "<a href=\"posicao.pdf\">posicao.pdf</a>" : "não gerado",
            ["PAGINAS"] = HtmlPaginas(paginas),
            ["SECOES_EXCLUIDAS"] = res.SecoesExcluidas.Count > 0 ? Esc(string.Join("; ", res.SecoesExcluidas)) : "nenhuma",
            ["POSICAO"] = HtmlPosicao(res, semDados),
            ["MARKDOWN"] = Esc(Markdown(conta, dataBr, coletadoEm, res, semDados)),
        });

    public static string PaginaIndice(ResumoLote resumo)
    {
        var linhas = resumo.Contas.Select(c =>
        {
            var links = string.Join(" · ", c.Arquivos.Select(a => $"<a href=\"{Esc(c.Pasta)}/{Esc(a)}\">{Esc(a.Split('.')[^1].ToUpperInvariant())}</a>"));
            return $"    <tr><td>{c.Indice}</td><td>{Esc(c.Conta)}</td><td>{Esc(Rotulo(c.Estado))}</td><td>{(c.Linhas is > 0 ? c.Linhas.ToString() : "")}</td>" +
                   $"<td>{links}</td><td>{Esc(c.Erro)}</td></tr>";
        });
        var dataBr = string.Join("/", resumo.DataReferencia.Split('-').Reverse());
        return PreencherModelo(Recursos.Texto("recursos/modelo_indice.html"), new Dictionary<string, string>
        {
            ["DATA"] = Esc(dataBr), ["ID"] = Esc(resumo.Id), ["ESTADO"] = Esc(Rotulo(resumo.Estado)),
            ["LINHAS"] = string.Join("\n", linhas),
        });
    }
}
