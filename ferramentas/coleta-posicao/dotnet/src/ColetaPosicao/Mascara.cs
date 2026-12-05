using System.Text.RegularExpressions;

namespace ColetaPosicao;

/// <summary>Mascaramento da conta: os últimos 2 dígitos viram XX ("1234567" → "12345XX").</summary>
public static partial class Mascara
{
    [GeneratedRegex(@"\D")]
    private static partial Regex NaoDigito();

    public static string? MascararConta(string? conta)
    {
        if (conta is null) return null;
        var digitos = NaoDigito().Replace(conta, "");
        if (digitos.Length == 0) return null;
        if (digitos.Length <= 2) return new string('X', digitos.Length);
        return digitos[..^2] + "XX";
    }

    /// <summary>Troca ocorrências da conta (com ou sem separadores) pelo valor mascarado.</summary>
    public static string? RemoverConta(string? texto, string? conta)
    {
        if (texto is null || string.IsNullOrEmpty(conta)) return texto;
        var digitos = NaoDigito().Replace(conta, "");
        if (digitos.Length < 3) return texto;
        var padrao = @"(?<!\d)" + string.Join(@"[\s./-]?", digitos.Select(d => d.ToString())) + @"(?!\d)";
        return Regex.Replace(texto, padrao, MascararConta(digitos)!);
    }
}
