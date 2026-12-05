using System.Collections.Concurrent;

namespace ColetaPosicao;

/// <summary>Arquivos compartilhados com a versão Python (copiados para a saída do build).</summary>
public static class Recursos
{
    private static readonly ConcurrentDictionary<string, string> Cache = new();

    public static string Raiz { get; } = AcharRaiz();

    private static string AcharRaiz()
    {
        if (Environment.GetEnvironmentVariable("COLETA_RECURSOS") is { Length: > 0 } r) return r;
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d is not null; d = d.Parent)
            if (File.Exists(Path.Combine(d.FullName, "recursos", "ler_tabelas.js"))) return d.FullName;
        throw new FileNotFoundException("pasta 'recursos' não encontrada (defina COLETA_RECURSOS)");
    }

    public static string Texto(string relativo) =>
        Cache.GetOrAdd(relativo, r => File.ReadAllText(Path.Combine(Raiz, r.Replace('/', Path.DirectorySeparatorChar))));
}
