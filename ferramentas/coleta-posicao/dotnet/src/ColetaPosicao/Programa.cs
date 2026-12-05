using System.Diagnostics;

namespace ColetaPosicao;

/// <summary>
/// Linha de comando: ColetaPosicao --config config.json --usuario U [--senha-stdin]
/// Mesmos parâmetros, variáveis de ambiente, saídas e códigos de saída da versão Python.
/// </summary>
public static class Programa
{
    private const string Ajuda = """
        Uso: ColetaPosicao [opções]
             ColetaPosicao instalar-navegador [--with-deps]   (baixa o Chromium do Playwright)

          --config ARQ          JSON com URLs e seletores (padrão: COLETA_CONFIG ou config.json)
          --usuario U           usuário (ou PORTAL_USUARIO)
          --senha S             senha (evite: fica no histórico; prefira PORTAL_SENHA ou --senha-stdin)
          --senha-stdin         lê a senha da entrada padrão (primeira linha)
          --codigo-mfa C        código de verificação, se o portal pedir (ou PORTAL_CODIGO_MFA)
          --saida PASTA         pasta dos arquivos gerados (padrão: COLETA_SAIDA ou saida)
          --formato F           json | csv | ambos (padrão: ambos)
          --stdout              escreve o JSON na saída padrão em vez de gravar arquivos
          --visivel             abre o navegador com janela (depuração)
          --chromium CAMINHO    executável do Chromium (ou CHROMIUM_PATH)
          --evidencia-erro DIR  salva captura de tela quando falhar (contém dados sensíveis)

        Códigos de saída: 0 sucesso · 1 inesperado · 2 parâmetros · 3 autenticação · 4 extração · 5 navegação
        """;

    public static async Task<int> Main(string[] args)
    {
        if (args is ["instalar-navegador", .. var extras])  // ex.: instalar-navegador --with-deps
            return Microsoft.Playwright.Program.Main(["install", .. extras, "chromium"]);
        if (args.Contains("--ajuda") || args.Contains("-h") || args.Contains("--help")) { Console.WriteLine(Ajuda); return 0; }
        return await ExecutarAsync(args);
    }

    private sealed class Argumentos
    {
        public string Config = Env("COLETA_CONFIG") ?? "config.json";
        public string? Usuario = Env("PORTAL_USUARIO");
        public string? Senha;
        public bool SenhaStdin;
        public string? CodigoMfa = Env("PORTAL_CODIGO_MFA");
        public string Saida = Env("COLETA_SAIDA") ?? "saida";
        public string Formato = "ambos";
        public bool Stdout, Visivel;
        public string? Chromium = Env("CHROMIUM_PATH");
        public string? EvidenciaErro;
    }

    private static string? Env(string nome) => Environment.GetEnvironmentVariable(nome) is { Length: > 0 } v ? v : null;

    private static Argumentos Ler(string[] args)
    {
        var a = new Argumentos();
        for (var i = 0; i < args.Length; i++)
        {
            string Valor() => i + 1 < args.Length ? args[++i] : throw new ErroParametros($"{args[i]} exige um valor");
            switch (args[i])
            {
                case "--config": a.Config = Valor(); break;
                case "--usuario": a.Usuario = Valor(); break;
                case "--senha": a.Senha = Valor(); break;
                case "--senha-stdin": a.SenhaStdin = true; break;
                case "--codigo-mfa": a.CodigoMfa = Valor(); break;
                case "--saida": a.Saida = Valor(); break;
                case "--formato":
                    a.Formato = Valor();
                    if (a.Formato is not ("json" or "csv" or "ambos")) throw new ErroParametros("--formato deve ser json, csv ou ambos");
                    break;
                case "--stdout": a.Stdout = true; break;
                case "--visivel": a.Visivel = true; break;
                case "--chromium": a.Chromium = Valor(); break;
                case "--evidencia-erro": a.EvidenciaErro = Valor(); break;
                default: throw new ErroParametros($"parâmetro desconhecido: {args[i]} (use --ajuda)");
            }
        }
        return a;
    }

    private static string LerSenha(Argumentos a, LogJson log)
    {
        if (a.Senha is not null)
        {
            log.Aviso("parametro.senha_linha_comando", "senha recebida pela linha de comando; prefira PORTAL_SENHA ou --senha-stdin");
            return a.Senha;
        }
        if (a.SenhaStdin) return Console.In.ReadLine() ?? "";
        if (Env("PORTAL_SENHA") is { } s) return s;
        if (!Console.IsInputRedirected)
        {
            Console.Error.Write("Senha: ");
            var senha = new System.Text.StringBuilder();
            for (var k = Console.ReadKey(true); k.Key != ConsoleKey.Enter; k = Console.ReadKey(true))
                if (k.Key == ConsoleKey.Backspace) { if (senha.Length > 0) senha.Length--; } else senha.Append(k.KeyChar);
            Console.Error.WriteLine();
            return senha.ToString();
        }
        throw new ErroParametros("informe a senha por PORTAL_SENHA, --senha-stdin ou --senha");
    }

    private static Dictionary<string, object?> Campos(params (string, object?)[] pares) => pares.ToDictionary(p => p.Item1, p => p.Item2);

    public static async Task<int> ExecutarAsync(string[] args)
    {
        var log = new LogJson(Guid.NewGuid().ToString());
        var relogio = Stopwatch.StartNew();
        var coletadoEm = DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:sszzz");
        try
        {
            var a = Ler(args);
            var cfg = Configuracao.Carregar(a.Config);
            if (string.IsNullOrEmpty(a.Usuario)) throw new ErroParametros("informe o usuário por --usuario ou PORTAL_USUARIO");
            var senha = LerSenha(a, log);
            if (senha.Length == 0) throw new ErroParametros("senha vazia");
            log.Proteger(a.Usuario, senha, a.CodigoMfa);
            log.Info("coleta.inicio", "coleta iniciada");

            var pagina = await new Coletor(cfg, log).ColetarAsync(
                new Credenciais(a.Usuario, senha, a.CodigoMfa), new OpcoesNavegador(a.Visivel, a.Chromium, a.EvidenciaErro));
            log.Proteger(pagina.ContaBruta);

            var res = Transformacao.Transformar(pagina.Tabelas, cfg.Relatorio, pagina.ContaBruta);
            foreach (var aviso in res.Avisos) log.Aviso("extracao.valor_invalido", aviso);
            if (res.Linhas.Count == 0) log.Aviso("extracao.vazia", "relatório sem linhas");

            var doc = Saida.MontarDocumento(log.ExecucaoId, coletadoEm, Mascara.MascararConta(pagina.ContaBruta),
                Transformacao.DataParaIso(pagina.DataReferenciaBruta), res.Colunas, res.Linhas);
            var arquivos = new List<string>();
            if (a.Stdout) Console.WriteLine(Saida.ParaJson(doc));
            else
            {
                arquivos = Saida.Gravar(doc, a.Saida, a.Formato);
                arquivos.ForEach(Console.WriteLine);
            }
            log.Info("coleta.concluida", "coleta concluída", Campos(("status", "sucesso"), ("conta", doc["conta"]),
                ("data_referencia", doc["data_referencia"]), ("linhas", res.Linhas.Count), ("tabelas", pagina.Tabelas.Count),
                ("valores_invalidos", res.ValoresInvalidos), ("arquivos", arquivos), ("duracao_ms", relogio.ElapsedMilliseconds)));
            return 0;
        }
        catch (ErroColeta ex)
        {
            log.Erro("coleta.falha", ex.Message, Campos(("status", "falha"), ("tipo_erro", ex.Tipo),
                ("codigo_saida", ex.CodigoSaida), ("duracao_ms", relogio.ElapsedMilliseconds)));
            return ex.CodigoSaida;
        }
        catch (Exception ex)
        {
            log.Erro("coleta.falha", $"erro inesperado: {ex.GetType().Name}", Campos(("status", "falha"),
                ("tipo_erro", "erro_inesperado"), ("codigo_saida", 1), ("duracao_ms", relogio.ElapsedMilliseconds)));
            return 1;
        }
    }
}
