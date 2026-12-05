using System.Globalization;

namespace ColetaPosicao;

/// <summary>
/// Linha de comando — mesmos parâmetros, variáveis de ambiente, saídas e códigos de saída da versão Python.
///   Lote:     ColetaPosicao --config config.json --arquivo-contas contas.txt
///   Servidor: ColetaPosicao servidor --porta 8080
/// </summary>
public static class Programa
{
    private const string Ajuda = """
        Uso: ColetaPosicao [opções]                      coleta a posição de uma lista de contas
             ColetaPosicao servidor [--host H] [--porta P] [--config ARQ] [--saida PASTA]
             ColetaPosicao instalar-navegador [--with-deps]

          --config ARQ          JSON com URLs e seletores (padrão: COLETA_CONFIG ou config.json)
          --contas C1,C2        contas separadas por vírgula (ou COLETA_CONTAS)
          --arquivo-contas ARQ  uma conta por linha (opcional: conta;grupo)
          --grupo G             grupo da carteira (padrão: parametros_padrao.grupo do config)
          --data D              data de referência (AAAA-MM-DD ou DD/MM/AAAA); padrão: D-N dias úteis
          --usuario U           usuário do portal (ou PORTAL_USUARIO)
          --senha S             evite (fica no histórico); prefira PORTAL_SENHA ou --senha-stdin
          --senha-stdin         lê a senha da entrada padrão
          --codigo-mfa C        código de verificação (ou PORTAL_CODIGO_MFA)
          --login-manual [S]    abre o navegador e espera você fazer o login (padrão 300 s)
          --saida PASTA         pasta dos arquivos (padrão: COLETA_SAIDA ou saida)
          --visivel             abre o navegador com janela
          --chromium CAMINHO    executável do Chromium (ou CHROMIUM_PATH)
          --evidencia-erro DIR  capturas de tela das falhas (contêm dados sensíveis)

        Códigos de saída: 0 sucesso · 1 inesperado · 2 parâmetros · 3 autenticação · 4 extração · 5 navegação
                          6 lote concluído com erro em alguma conta
        """;

    public static async Task<int> Main(string[] args)
    {
        if (args is ["instalar-navegador", .. var extras]) // ex.: instalar-navegador --with-deps
            return Microsoft.Playwright.Program.Main(["install", .. extras, "chromium"]);
        if (args.Contains("--ajuda") || args.Contains("-h") || args.Contains("--help")) { Console.WriteLine(Ajuda); return 0; }
        try
        {
            if (args is ["servidor", .. var resto]) return await Web.ExecutarAsync(resto);
        }
        catch (ErroColeta ex)
        {
            new LogJson("servidor").Erro("servidor.configuracao", ex.Message);
            return ex.CodigoSaida;
        }
        return await ExecutarAsync(args);
    }

    private sealed class Argumentos
    {
        public string Config = Env("COLETA_CONFIG") ?? "config.json";
        public string? Contas = Env("COLETA_CONTAS"), ArquivoContas, Grupo, Data;
        public string? Usuario = Env("PORTAL_USUARIO");
        public string? Senha;
        public bool SenhaStdin, Visivel;
        public string? CodigoMfa = Env("PORTAL_CODIGO_MFA");
        public int? LoginManual;
        public string Saida = Env("COLETA_SAIDA") ?? "saida";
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
                case "--contas": a.Contas = Valor(); break;
                case "--arquivo-contas": a.ArquivoContas = Valor(); break;
                case "--grupo": a.Grupo = Valor(); break;
                case "--data": a.Data = Valor(); break;
                case "--usuario": a.Usuario = Valor(); break;
                case "--senha": a.Senha = Valor(); break;
                case "--senha-stdin": a.SenhaStdin = true; break;
                case "--codigo-mfa": a.CodigoMfa = Valor(); break;
                case "--login-manual":
                    if (i + 1 < args.Length && int.TryParse(args[i + 1], out var seg)) { a.LoginManual = seg; i++; } else a.LoginManual = 300;
                    break;
                case "--saida": a.Saida = Valor(); break;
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

    public static async Task<int> ExecutarAsync(string[] args)
    {
        var log = new LogJson(Guid.NewGuid().ToString());
        try
        {
            var a = Ler(args);
            var cfg = Configuracao.Carregar(a.Config);
            var linhas = new List<string>();
            if (a.ArquivoContas is not null)
            {
                try { linhas.AddRange(File.ReadAllLines(a.ArquivoContas)); }
                catch (IOException ex) { throw new ErroParametros($"não foi possível ler {a.ArquivoContas}", ex); }
            }
            if (a.Contas is not null) linhas.AddRange(a.Contas.Split(','));
            var contas = Contas.Ler(linhas, a.Grupo ?? cfg.GrupoPadrao);
            DateOnly data;
            try { data = a.Data is not null ? Calendario.LerData(a.Data) : Calendario.DiasUteisAtras(Calendario.Hoje(), cfg.DiasUteisAtras, cfg.FeriadosExtras); }
            catch (FormatException ex) { throw new ErroParametros(ex.Message, ex); }

            Credenciais? cred = null;
            if (a.LoginManual is null)
            {
                if (string.IsNullOrEmpty(a.Usuario)) throw new ErroParametros("informe o usuário por --usuario ou PORTAL_USUARIO (ou use --login-manual)");
                var senha = LerSenha(a, log);
                if (senha.Length == 0) throw new ErroParametros("senha vazia");
                log.Proteger(a.Usuario, senha, a.CodigoMfa);
                cred = new Credenciais(a.Usuario, senha, a.CodigoMfa);
            }
            var opcoes = new OpcoesNavegador(a.Visivel || a.LoginManual is not null, a.Chromium, a.EvidenciaErro);
            var pasta = Path.Combine(a.Saida, $"{data.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}_{log.ExecucaoId[..8]}");
            var resumo = await Lote.ExecutarAsync(cfg, contas, data, pasta, log, opcoes, cred, a.LoginManual);
            Console.WriteLine(pasta);
            Console.WriteLine(Path.Combine(pasta, "indice.html"));
            return resumo.CodigoSaida ?? 1;
        }
        catch (ErroColeta ex)
        {
            log.Erro("coleta.falha", ex.Message, new Dictionary<string, object?> { ["tipo_erro"] = ex.Tipo, ["codigo_saida"] = ex.CodigoSaida });
            return ex.CodigoSaida;
        }
    }
}
