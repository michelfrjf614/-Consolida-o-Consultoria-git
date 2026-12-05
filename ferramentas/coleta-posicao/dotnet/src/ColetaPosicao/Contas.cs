using System.Text.RegularExpressions;

namespace ColetaPosicao;

public sealed record EntradaConta(int Indice, string Conta, string? Grupo)
{
    public string Digitos => Regex.Replace(Conta, @"\D", "");
    public string Mascarada => Mascara.MascararConta(Conta) ?? "conta";
    public string Pasta => $"{Indice:00}_{Mascarada}";
}

/// <summary>Lista de contas de entrada: "conta" ou "conta;grupo" por linha.</summary>
public static partial class Contas
{
    [GeneratedRegex(@"^[\d.\-/ ]+$")] private static partial Regex Permitidos();

    public static List<EntradaConta> Ler(IEnumerable<string> linhas, string? grupoPadrao = null)
    {
        var contas = new List<EntradaConta>();
        foreach (var bruta in linhas)
        {
            var linha = bruta.Trim();
            if (linha.Length == 0 || linha.StartsWith('#')) continue;
            var partes = linha.Split(';', 2);
            var conta = partes[0].Trim();
            var grupo = partes.Length > 1 ? partes[1].Trim() : "";
            if (conta.Contains('x', StringComparison.OrdinalIgnoreCase))
                throw new ErroParametros($"'{conta}' é a conta de exemplo (mascarada): informe o número real");
            var digitos = Regex.Replace(conta, @"\D", "").Length;
            if (!Permitidos().IsMatch(conta) || digitos is < 3 or > 20)
                throw new ErroParametros($"conta inválida na linha {contas.Count + 1}: use apenas números (e . - /)");
            contas.Add(new EntradaConta(contas.Count + 1, conta, grupo.Length > 0 ? grupo : grupoPadrao));
        }
        if (contas.Count == 0) throw new ErroParametros("informe ao menos uma conta");
        if (contas.Count > 200) throw new ErroParametros("no máximo 200 contas por execução");
        return contas;
    }
}
