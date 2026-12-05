using System.Globalization;
using System.Text.RegularExpressions;

namespace ColetaPosicao;

/// <summary>Conversão de números no formato brasileiro (mesmas regras da versão Python).</summary>
public static partial class Numeros
{
    private static readonly HashSet<string> Vazios = ["", "-", "--", "—", "n/a", "n/d", "nd"];

    [GeneratedRegex(@"(?i)r\$|us\$|\$|%|\s")] private static partial Regex Simbolos();
    [GeneratedRegex(@"^[\d.,]+$")] private static partial Regex SoNumero();
    [GeneratedRegex(@"^\d{1,3}(\.\d{3})+$")] private static partial Regex MilharComPonto();

    /// <summary>"R$ 1.234,56" → 1234.56; "(1,50)" → -1.50; "12,5%" → 12.5; "-" → null. Lança FormatException se não for número.</summary>
    public static decimal? ConverterNumero(string? texto)
    {
        if (texto is null) return null;
        var t = texto.Trim().Replace(' ', ' ');
        if (Vazios.Contains(t.ToLowerInvariant())) return null;
        var negativo = false;
        if (t.StartsWith('(') && t.EndsWith(')')) { negativo = true; t = t[1..^1]; }
        t = Simbolos().Replace(t, "");
        if (t.StartsWith('-')) { negativo = !negativo; t = t[1..]; }
        else if (t.StartsWith('+')) t = t[1..];
        if (t.EndsWith('-')) { negativo = !negativo; t = t[..^1]; }
        if (t.Length == 0 || !SoNumero().IsMatch(t)) throw new FormatException($"valor não numérico: '{texto}'");

        if (t.Contains(',') && t.Contains('.'))
        {
            var sepDecimal = t.LastIndexOf(',') > t.LastIndexOf('.') ? ',' : '.';
            var milhar = sepDecimal == ',' ? "." : ",";
            t = t.Replace(milhar, "").Replace(sepDecimal, '.');
        }
        else if (t.Contains(','))
        {
            if (t.Count(c => c == ',') > 1) throw new FormatException($"valor não numérico: '{texto}'");
            t = t.Replace(',', '.');
        }
        else if (t.Contains('.') && MilharComPonto().IsMatch(t)) t = t.Replace(".", "");
        else if (t.Count(c => c == '.') > 1) throw new FormatException($"valor não numérico: '{texto}'");

        if (!decimal.TryParse(t, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var valor))
            throw new FormatException($"valor não numérico: '{texto}'");
        return negativo ? -valor : valor;
    }
}
