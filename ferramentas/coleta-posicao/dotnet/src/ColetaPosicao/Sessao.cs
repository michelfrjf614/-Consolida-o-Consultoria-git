using System.Diagnostics;
using System.Text.Json;
using Microsoft.Playwright;

namespace ColetaPosicao;

public sealed record Credenciais(string Usuario, string Senha, string? CodigoMfa);
public sealed record OpcoesNavegador(bool Visivel = false, string? Chromium = null, string? PastaEvidencia = null);

public sealed class ColetaConta
{
    public bool SemDados { get; init; }
    public List<PaginaCapturada> Paginas { get; } = [];
    public List<TabelaBruta> Tabelas { get; } = [];
    public string? Pdf { get; set; }
}

/// <summary>Uma sessão de navegador: um login e várias contas. Nada fica salvo em disco. (Equivale ao coletor.py.)</summary>
public sealed class Sessao : IAsyncDisposable
{
    private readonly Configuracao _cfg;
    private readonly OpcoesNavegador _opcoes;
    private readonly LogJson _log;
    private IPlaywright? _pw;
    private IBrowser? _navegador;
    private IBrowserContext? _contexto;
    private IPage _page = null!;

    private Sessao(Configuracao cfg, OpcoesNavegador opcoes, LogJson log) { _cfg = cfg; _opcoes = opcoes; _log = log; }

    public static async Task<Sessao> AbrirAsync(Configuracao cfg, OpcoesNavegador opcoes, LogJson log)
    {
        var s = new Sessao(cfg, opcoes, log);
        try
        {
            s._pw = await Playwright.CreateAsync();
            s._navegador = await s._pw.Chromium.LaunchAsync(new()
            {
                Headless = !opcoes.Visivel,
                ExecutablePath = string.IsNullOrEmpty(opcoes.Chromium) ? null : opcoes.Chromium,
            });
            s._contexto = await s._navegador.NewContextAsync(new()
            {
                Locale = "pt-BR", TimezoneId = "America/Sao_Paulo", AcceptDownloads = true,
                ViewportSize = new() { Width = 1366, Height = 900 },
            });
            s._page = await s._contexto.NewPageAsync();
            s._page.SetDefaultTimeout(cfg.TempoLimiteMs);
            return s;
        }
        catch
        {
            await s.DisposeAsync();
            throw;
        }
    }

    public async ValueTask DisposeAsync()
    {
        try { if (_contexto is not null) await _contexto.CloseAsync(); } catch (PlaywrightException) { }
        try { if (_navegador is not null) await _navegador.CloseAsync(); } catch (PlaywrightException) { }
        _pw?.Dispose();
    }

    private static bool ErroNavegador(Exception ex) => ex is PlaywrightException or TimeoutException;

    // ---------- utilidades ----------
    private static async Task<bool> VisivelAsync(IFrame? escopo, string? seletor)
    {
        if (escopo is null || string.IsNullOrEmpty(seletor)) return false;
        try { return await escopo.Locator(seletor).First.IsVisibleAsync(); }
        catch (Exception ex) when (ErroNavegador(ex)) { return false; }
    }

    private async Task<string?> AguardarUmAsync(IReadOnlyDictionary<string, string?> candidatos, int tempoMs)
    {
        var relogio = Stopwatch.StartNew();
        while (relogio.ElapsedMilliseconds < tempoMs)
        {
            foreach (var (nome, seletor) in candidatos)
                if (await VisivelAsync(_page.MainFrame, seletor)) return nome;
            await _page.WaitForTimeoutAsync(200);
        }
        return null;
    }

    private async Task NavegarAsync(string url, int tentativas = 3)
    {
        for (var t = 1; ; t++)
        {
            try { await _page.GotoAsync(url, new() { WaitUntil = WaitUntilState.DOMContentLoaded }); return; }
            catch (Exception ex) when (ErroNavegador(ex))
            {
                _log.Aviso("navegacao.falha", "falha ao abrir página", new Dictionary<string, object?> { ["tentativa"] = t, ["erro"] = ex.GetType().Name });
                if (t == tentativas) throw new ErroNavegacao($"portal indisponível após {tentativas} tentativas", ex);
                await Task.Delay(TimeSpan.FromSeconds(Math.Pow(2, t - 1)));
            }
        }
    }

    public async Task EvidenciaAsync(string nome)
    {
        if (_opcoes.PastaEvidencia is null) return;
        try
        {
            Directory.CreateDirectory(_opcoes.PastaEvidencia);
            var arquivo = Path.Combine(_opcoes.PastaEvidencia, $"erro_{_log.ExecucaoId[..8]}_{nome}.png");
            await _page.ScreenshotAsync(new() { Path = arquivo, FullPage = true });
            _log.Aviso("evidencia.salva", "captura de tela do erro salva (contém dados sensíveis)", new Dictionary<string, object?> { ["arquivo"] = arquivo });
        }
        catch (Exception ex) when (ErroNavegador(ex)) { }
    }

    // ---------- login ----------
    public async Task LoginAsync(Credenciais cred)
    {
        var s = _cfg.SeletoresLogin;
        var relogio = Stopwatch.StartNew();
        await NavegarAsync(_cfg.UrlLogin);
        try
        {
            await _page.Locator(s.Usuario).First.FillAsync(cred.Usuario);
            await _page.Locator(s.Senha).First.FillAsync(cred.Senha);
            await _page.Locator(s.Entrar).First.ClickAsync();
        }
        catch (Exception ex) when (ErroNavegador(ex)) { throw new ErroNavegacao("formulário de login não encontrado (verifique os seletores)", ex); }

        var estado = await AguardarUmAsync(new Dictionary<string, string?> { ["ok"] = s.LoginOk, ["erro"] = s.ErroLogin, ["mfa"] = s.CodigoMfa }, _cfg.TempoLimiteMs);
        if (estado == "mfa")
        {
            if (string.IsNullOrEmpty(cred.CodigoMfa))
                throw new ErroAutenticacao("o portal pediu código de verificação; informe --codigo-mfa ou PORTAL_CODIGO_MFA");
            if (s.ConfirmarMfa is null) throw new ErroParametros("configure seletores_login.confirmar_mfa para concluir a verificação");
            _log.Info("login.mfa", "código de verificação solicitado");
            await _page.Locator(s.CodigoMfa!).First.FillAsync(cred.CodigoMfa);
            await _page.Locator(s.ConfirmarMfa).First.ClickAsync();
            estado = await AguardarUmAsync(new Dictionary<string, string?> { ["ok"] = s.LoginOk, ["erro"] = s.ErroLogin }, _cfg.TempoLimiteMs);
        }
        // Sem nova tentativa: repetir senha errada pode bloquear o usuário.
        if (estado == "erro") throw new ErroAutenticacao("login recusado pelo portal (usuário, senha ou código inválidos)");
        if (estado != "ok") throw new ErroAutenticacao("login não confirmado dentro do tempo limite");
        _log.Info("login.ok", "login concluído", new Dictionary<string, object?> { ["duracao_ms"] = relogio.ElapsedMilliseconds });
    }

    /// <summary>Abre a página de login e espera a própria pessoa entrar (navegador visível).</summary>
    public async Task LoginManualAsync(int tempoS)
    {
        await NavegarAsync(_cfg.UrlLogin);
        _log.Info("login.manual", $"faça o login no navegador; aguardando até {tempoS}s");
        if (await AguardarUmAsync(new Dictionary<string, string?> { ["ok"] = _cfg.SeletoresLogin.LoginOk }, tempoS * 1000) != "ok")
            throw new ErroAutenticacao("login manual não concluído dentro do tempo");
        _log.Info("login.ok", "login manual concluído");
    }

    // ---------- passos configuráveis ----------
    public static Dictionary<string, string> Variaveis(EntradaConta conta, DateOnly data) => new()
    {
        ["conta"] = conta.Conta, ["conta_digitos"] = conta.Digitos, ["grupo"] = conta.Grupo ?? "",
        ["data_br"] = data.ToString("dd/MM/yyyy", System.Globalization.CultureInfo.InvariantCulture),
        ["data_iso"] = data.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture),
    };

    public static string Aplicar(string? valor, IReadOnlyDictionary<string, string> vars)
    {
        var v = valor ?? "";
        foreach (var (k, x) in vars) v = v.Replace("{" + k + "}", x);
        return v;
    }

    private async Task<string?> PassosAsync(IFrame escopo, IReadOnlyList<Passo> passos, IReadOnlyDictionary<string, string> vars,
        string nome, string? destinoDownload = null)
    {
        string? baixado = null;
        for (var i = 0; i < passos.Count; i++)
        {
            var p = passos[i];
            var loc = p.Seletor is null ? null : escopo.Locator(p.Seletor).First;
            try
            {
                switch (p.Acao)
                {
                    case "clicar": await loc!.ClickAsync(); break;
                    case "preencher": await loc!.FillAsync(Aplicar(p.Valor, vars)); break;
                    case "selecionar":
                        var valor = Aplicar(p.Valor, vars);
                        try { await loc!.SelectOptionAsync(new SelectOptionValue { Label = valor }, new() { Timeout = Math.Min(_cfg.TempoLimiteMs, 5000) }); }
                        catch (Exception ex) when (ErroNavegador(ex)) { await loc!.SelectOptionAsync(new SelectOptionValue { Value = valor }); }
                        break;
                    case "marcar": await loc!.CheckAsync(); break;
                    case "desmarcar": await loc!.UncheckAsync(); break;
                    case "pressionar": await loc!.PressAsync(Aplicar(p.Valor, vars)); break;
                    case "aguardar": await loc!.WaitForAsync(new() { State = WaitForSelectorState.Visible }); break;
                    case "navegar": await NavegarAsync(Aplicar(p.Url, vars)); break;
                    case "baixar":
                        if (destinoDownload is null) throw new ErroParametros("passo 'baixar' fora de baixar_pdf");
                        var download = await _page.RunAndWaitForDownloadAsync(() => loc!.ClickAsync(), new() { Timeout = _cfg.TempoLimiteMs });
                        await download.SaveAsAsync(destinoDownload);
                        baixado = destinoDownload;
                        break;
                }
            }
            catch (Exception ex) when (ErroNavegador(ex))
            {
                var campo = p.Campo is null ? "" : $" campo '{p.Campo}'";
                throw new ErroNavegacao($"{nome}: passo {i + 1} ({p.Acao}{campo}) falhou", ex);
            }
        }
        return baixado;
    }

    private async Task<IFrame?> EscopoRelatorioAsync()
    {
        var frame = _cfg.Relatorio.Frame;
        if (string.IsNullOrEmpty(frame)) return _page.MainFrame;
        try
        {
            var el = await _page.Locator(frame).First.ElementHandleAsync(new() { Timeout = 500 });
            return await el.ContentFrameAsync();
        }
        catch (Exception ex) when (ErroNavegador(ex)) { return null; }
    }

    private static async Task<string?> ImpressaoAsync(IFrame? escopo)
    {
        if (escopo is null) return null;
        try { return await escopo.EvaluateAsync<string>("() => document.body ? document.body.innerText : ''"); }
        catch (Exception ex) when (ErroNavegador(ex)) { return null; }
    }

    /// <summary>Espera o relatório mudar (conta nova ou página nova) e ficar pronto.</summary>
    private async Task<IFrame> AguardarRelatorioNovoAsync(string? antes, string motivo)
    {
        var rel = _cfg.Relatorio;
        var relogio = Stopwatch.StartNew();
        while (relogio.ElapsedMilliseconds < _cfg.TempoLimiteMs)
        {
            var esc = await EscopoRelatorioAsync();
            var atual = await ImpressaoAsync(esc);
            if (atual is not null && atual != antes && (await VisivelAsync(esc, rel.Aguardar) || await VisivelAsync(esc, rel.SemDados)))
            {
                await _page.WaitForTimeoutAsync(300);
                return esc!;
            }
            await _page.WaitForTimeoutAsync(200);
        }
        throw new ErroExtracao($"o relatório não carregou dentro do tempo limite ({motivo})");
    }

    private async Task GarantirFormularioAsync()
    {
        var primeiro = _cfg.Formulario.FirstOrDefault(p => p.Seletor is not null)?.Seletor;
        if (primeiro is not null && await VisivelAsync(_page.MainFrame, primeiro)) return;
        await PassosAsync(_page.MainFrame, _cfg.NavegacaoAteFormulario, new Dictionary<string, string>(), "navegacao_ate_formulario");
    }

    private async Task<PaginaCapturada> CapturarAsync(IFrame escopo)
    {
        var html = await escopo.EvaluateAsync<string>(Recursos.Texto("recursos/copiar_pagina.js"));
        var png = string.IsNullOrEmpty(_cfg.Relatorio.Frame)
            ? await _page.ScreenshotAsync(new() { FullPage = true })
            : await _page.Locator(_cfg.Relatorio.Frame).First.ScreenshotAsync();
        return new PaginaCapturada(html, png);
    }

    private async Task<List<TabelaBruta>> LerTabelasAsync(IFrame escopo)
    {
        var rel = _cfg.Relatorio;
        var brutas = await escopo.Locator(rel.Tabelas).EvaluateAllAsync<JsonElement>(Recursos.Texto("recursos/ler_tabelas.js"), new { titulos = rel.Titulos });
        return brutas.EnumerateArray().Select(b => new TabelaBruta(
            b.TryGetProperty("secao", out var s) && s.ValueKind == JsonValueKind.String ? s.GetString() : null,
            b.GetProperty("cabecalhos").EnumerateArray().Select(c => c.GetString() ?? "").ToList(),
            b.GetProperty("linhas").EnumerateArray().Select(l => new LinhaBruta(
                l.GetProperty("celulas").EnumerateArray().Select(c => c.GetString() ?? "").ToList(),
                l.TryGetProperty("grupo", out var g) && g.ValueKind == JsonValueKind.True)).ToList()
        )).ToList();
    }

    // ---------- uma conta ----------
    public async Task<ColetaConta> ColetarContaAsync(EntradaConta conta, DateOnly data, string pasta)
    {
        var rel = _cfg.Relatorio;
        var vars = Variaveis(conta, data);
        await GarantirFormularioAsync();
        var antes = await ImpressaoAsync(await EscopoRelatorioAsync());
        await PassosAsync(_page.MainFrame, _cfg.Formulario, vars, "formulario");
        var escopo = await AguardarRelatorioNovoAsync(antes, "após gerar");

        if (await VisivelAsync(escopo, rel.SemDados))
        {
            var vazia = new ColetaConta { SemDados = true };
            vazia.Paginas.Add(await CapturarAsync(escopo));
            return vazia;
        }

        var coleta = new ColetaConta { SemDados = false };
        for (var n = 1; n <= rel.MaxPaginas; n++)
        {
            coleta.Paginas.Add(await CapturarAsync(escopo));
            coleta.Tabelas.AddRange(await LerTabelasAsync(escopo));
            if (rel.ProximaPagina is null || !await VisivelAsync(escopo, rel.ProximaPagina)) break;
            if (n == rel.MaxPaginas)
            {
                _log.Aviso("relatorio.max_paginas", "limite de páginas atingido", new Dictionary<string, object?> { ["max_paginas"] = rel.MaxPaginas });
                break;
            }
            antes = await ImpressaoAsync(escopo);
            try { await escopo.Locator(rel.ProximaPagina).First.ClickAsync(); }
            catch (Exception ex) when (ErroNavegador(ex)) { throw new ErroNavegacao($"falha ao ir para a página {n + 1}", ex); }
            escopo = await AguardarRelatorioNovoAsync(antes, $"página {n + 1}");
        }

        if (_cfg.BaixarPdf.Count > 0)
            coleta.Pdf = await PassosAsync(await EscopoRelatorioAsync() ?? _page.MainFrame, _cfg.BaixarPdf, vars, "baixar_pdf",
                Path.Combine(pasta, "posicao.pdf"));
        return coleta;
    }
}
