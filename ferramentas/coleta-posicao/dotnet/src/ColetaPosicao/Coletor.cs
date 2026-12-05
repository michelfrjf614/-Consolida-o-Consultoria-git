using System.Diagnostics;
using System.Text.Json;
using Microsoft.Playwright;

namespace ColetaPosicao;

public sealed record Credenciais(string Usuario, string Senha, string? CodigoMfa);
public sealed record OpcoesNavegador(bool Visivel = false, string? Chromium = null, string? PastaEvidencia = null);
public sealed record PaginaLida(string? ContaBruta, string? DataReferenciaBruta, IReadOnlyList<TabelaBruta> Tabelas);

/// <summary>Navegação no portal com Playwright: login, caminho até o relatório e leitura das tabelas.</summary>
public sealed class Coletor(Configuracao cfg, LogJson log)
{
    // Mesmo script da versão Python: lê caption, cabeçalhos e células de cada tabela.
    private const string JsLerTabelas = """
        (tabelas) => tabelas.map(t => {
          const txt = el => ((el.innerText ?? el.textContent) || '').trim();
          const cap = t.querySelector('caption');
          let trs = Array.from(t.querySelectorAll('tr')).filter(r => r.closest('table') === t && !r.closest('tfoot'));
          let cab = [];
          const thead = t.querySelector('thead tr');
          if (thead) { cab = Array.from(thead.cells).map(txt); trs = trs.filter(r => !r.closest('thead')); }
          else if (trs.length && trs[0].querySelector('th')) { cab = Array.from(trs[0].cells).map(txt); trs = trs.slice(1); }
          return { secao: cap ? txt(cap) : null, cabecalhos: cab, linhas: trs.map(r => Array.from(r.cells).map(txt)) };
        })
        """;

    public async Task<PaginaLida> ColetarAsync(Credenciais cred, OpcoesNavegador opcoes, CancellationToken ct = default)
    {
        using var playwright = await Playwright.CreateAsync();
        await using var navegador = await playwright.Chromium.LaunchAsync(new()
        {
            Headless = !opcoes.Visivel,
            ExecutablePath = string.IsNullOrEmpty(opcoes.Chromium) ? null : opcoes.Chromium,
        });
        // Contexto novo a cada execução: nenhum cookie/sessão fica salvo em disco.
        await using var contexto = await navegador.NewContextAsync(new() { Locale = "pt-BR", TimezoneId = "America/Sao_Paulo" });
        var page = await contexto.NewPageAsync();
        page.SetDefaultTimeout(cfg.TempoLimiteMs);
        try
        {
            await NavegarAsync(page, cfg.UrlLogin, ct);
            await LoginAsync(page, cred, ct);
            await AteRelatorioAsync(page, ct);
            return await LerAsync(page);
        }
        catch when (opcoes.PastaEvidencia is not null)
        {
            try
            {
                Directory.CreateDirectory(opcoes.PastaEvidencia);
                var arquivo = Path.Combine(opcoes.PastaEvidencia, $"erro_{log.ExecucaoId}.png");
                await page.ScreenshotAsync(new() { Path = arquivo, FullPage = true });
                log.Aviso("evidencia.salva", "captura de tela do erro salva (contém dados sensíveis)", new Dictionary<string, object?> { ["arquivo"] = arquivo });
            }
            catch (PlaywrightException) { }
            throw;
        }
    }

    private static async Task<bool> VisivelAsync(IPage page, string? seletor)
    {
        if (string.IsNullOrEmpty(seletor)) return false;
        try { return await page.Locator(seletor).First.IsVisibleAsync(); }
        catch (PlaywrightException) { return false; }
    }

    /// <summary>Espera até um dos seletores ficar visível; devolve o nome do primeiro que aparecer.</summary>
    private async Task<string?> AguardarUmAsync(IPage page, IReadOnlyDictionary<string, string?> candidatos, CancellationToken ct)
    {
        var relogio = Stopwatch.StartNew();
        while (relogio.ElapsedMilliseconds < cfg.TempoLimiteMs)
        {
            foreach (var (nome, seletor) in candidatos)
                if (await VisivelAsync(page, seletor)) return nome;
            await Task.Delay(200, ct);
        }
        return null;
    }

    private async Task NavegarAsync(IPage page, string url, CancellationToken ct, int tentativas = 3)
    {
        for (var t = 1; ; t++)
        {
            try { await page.GotoAsync(url, new() { WaitUntil = WaitUntilState.DOMContentLoaded }); return; }
            catch (Exception ex) when (ex is PlaywrightException or TimeoutException)
            {
                log.Aviso("navegacao.falha", "falha ao abrir página", new Dictionary<string, object?> { ["tentativa"] = t, ["erro"] = ex.GetType().Name });
                if (t == tentativas) throw new ErroNavegacao($"portal indisponível após {tentativas} tentativas", ex);
                await Task.Delay(TimeSpan.FromSeconds(Math.Pow(2, t - 1)), ct);
            }
        }
    }

    private async Task LoginAsync(IPage page, Credenciais cred, CancellationToken ct)
    {
        var s = cfg.SeletoresLogin;
        var relogio = Stopwatch.StartNew();
        try
        {
            await page.Locator(s.Usuario).First.FillAsync(cred.Usuario);
            await page.Locator(s.Senha).First.FillAsync(cred.Senha);
            await page.Locator(s.Entrar).First.ClickAsync();
        }
        catch (Exception ex) when (ex is PlaywrightException or TimeoutException)
        {
            throw new ErroNavegacao("formulário de login não encontrado (verifique os seletores)", ex);
        }

        var estado = await AguardarUmAsync(page, new Dictionary<string, string?> { ["ok"] = s.LoginOk, ["erro"] = s.ErroLogin, ["mfa"] = s.CodigoMfa }, ct);
        if (estado == "mfa")
        {
            if (string.IsNullOrEmpty(cred.CodigoMfa))
                throw new ErroAutenticacao("o portal pediu código de verificação; informe --codigo-mfa ou PORTAL_CODIGO_MFA");
            if (s.ConfirmarMfa is null)
                throw new ErroParametros("configure seletores_login.confirmar_mfa para concluir a verificação");
            log.Info("login.mfa", "código de verificação solicitado");
            await page.Locator(s.CodigoMfa!).First.FillAsync(cred.CodigoMfa);
            await page.Locator(s.ConfirmarMfa).First.ClickAsync();
            estado = await AguardarUmAsync(page, new Dictionary<string, string?> { ["ok"] = s.LoginOk, ["erro"] = s.ErroLogin }, ct);
        }
        // Sem nova tentativa em caso de recusa: repetir senha errada pode bloquear o usuário.
        if (estado == "erro") throw new ErroAutenticacao("login recusado pelo portal (usuário, senha ou código inválidos)");
        if (estado != "ok") throw new ErroAutenticacao("login não confirmado dentro do tempo limite");
        log.Info("login.ok", "login concluído", new Dictionary<string, object?> { ["duracao_ms"] = relogio.ElapsedMilliseconds });
    }

    private async Task AteRelatorioAsync(IPage page, CancellationToken ct)
    {
        if (cfg.UrlRelatorio is not null) await NavegarAsync(page, cfg.UrlRelatorio, ct);
        for (var i = 0; i < cfg.PassosAteRelatorio.Count; i++)
        {
            var p = cfg.PassosAteRelatorio[i];
            try
            {
                switch (p.Acao)
                {
                    case "navegar": await NavegarAsync(page, p.Url!, ct); break;
                    case "clicar": await page.Locator(p.Seletor!).First.ClickAsync(); break;
                    case "aguardar": await page.Locator(p.Seletor!).First.WaitForAsync(new() { State = WaitForSelectorState.Visible }); break;
                }
            }
            catch (Exception ex) when (ex is PlaywrightException or TimeoutException)
            {
                throw new ErroNavegacao($"passo {i + 1} ({p.Acao}) falhou", ex);
            }
        }
    }

    private static async Task<string?> TextoAsync(IPage page, string? seletor)
    {
        if (string.IsNullOrEmpty(seletor)) return null;
        var loc = page.Locator(seletor);
        if (await loc.CountAsync() == 0) return null;
        var t = (await loc.First.InnerTextAsync()).Trim();
        return t.Length > 0 ? t : null;
    }

    private async Task<PaginaLida> LerAsync(IPage page)
    {
        var rel = cfg.Relatorio;
        try { await page.Locator(rel.Tabelas).First.WaitForAsync(new() { State = WaitForSelectorState.Attached }); }
        catch (Exception ex) when (ex is PlaywrightException or TimeoutException)
        {
            throw new ErroExtracao("nenhuma tabela encontrada com o seletor relatorio.tabelas", ex);
        }
        var brutas = await page.Locator(rel.Tabelas).EvaluateAllAsync<JsonElement>(JsLerTabelas);
        var tabelas = brutas.EnumerateArray().Select(b => new TabelaBruta(
            b.TryGetProperty("secao", out var s) && s.ValueKind == JsonValueKind.String ? s.GetString() : null,
            b.GetProperty("cabecalhos").EnumerateArray().Select(c => c.GetString() ?? "").ToList(),
            b.GetProperty("linhas").EnumerateArray()
                .Select(l => (IReadOnlyList<string>)l.EnumerateArray().Select(c => c.GetString() ?? "").ToList()).ToList()
        )).ToList();
        return new PaginaLida(await TextoAsync(page, rel.Conta), await TextoAsync(page, rel.DataReferencia), tabelas);
    }
}
