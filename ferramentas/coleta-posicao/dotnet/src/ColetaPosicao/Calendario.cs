using System.Globalization;

namespace ColetaPosicao;

/// <summary>Dias úteis: fins de semana e feriados nacionais (calendário do mercado financeiro) + feriados extras.</summary>
public static class Calendario
{
    /// <summary>Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher).</summary>
    public static DateOnly Pascoa(int ano)
    {
        int a = ano % 19, b = ano / 100, c = ano % 100, d = b / 4, e = b % 4, f = (b + 8) / 25, g = (b - f + 1) / 3;
        int h = (19 * a + b - d - g + 15) % 30, i = c / 4, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
        int m = (a + 11 * h + 22 * l) / 451;
        return new DateOnly(ano, (h + l - 7 * m + 114) / 31, (h + l - 7 * m + 114) % 31 + 1);
    }

    public static HashSet<DateOnly> FeriadosNacionais(int ano)
    {
        var p = Pascoa(ano);
        var fixos = new List<(int M, int D)> { (1, 1), (4, 21), (5, 1), (9, 7), (10, 12), (11, 2), (11, 15), (12, 25) };
        if (ano >= 2024) fixos.Add((11, 20)); // Dia Nacional de Zumbi e da Consciência Negra (Lei 14.759/2023)
        var dias = fixos.Select(x => new DateOnly(ano, x.M, x.D)).ToHashSet();
        dias.UnionWith([p.AddDays(-48), p.AddDays(-47), p.AddDays(-2), p.AddDays(60)]); // carnaval, sexta santa, Corpus Christi
        return dias;
    }

    public static bool EhDiaUtil(DateOnly d, IEnumerable<DateOnly>? extras = null) =>
        d.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday) && !FeriadosNacionais(d.Year).Contains(d)
        && !(extras?.Contains(d) ?? false);

    /// <summary>Volta n dias úteis a partir de hoje (hoje não conta). Ex.: sáb 05/12/2026, n=5 → seg 30/11/2026.</summary>
    public static DateOnly DiasUteisAtras(DateOnly hoje, int n, IEnumerable<DateOnly>? extras = null)
    {
        var lista = extras?.ToHashSet() ?? [];
        var d = hoje;
        for (var contados = 0; contados < n;)
        {
            d = d.AddDays(-1);
            if (EhDiaUtil(d, lista)) contados++;
        }
        return d;
    }

    /// <summary>Aceita AAAA-MM-DD ou DD/MM/AAAA.</summary>
    public static DateOnly LerData(string texto)
    {
        var t = texto.Trim();
        var formato = t.Contains('/') ? "dd/MM/yyyy" : "yyyy-MM-dd";
        return DateOnly.TryParseExact(t, formato, CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)
            ? d : throw new FormatException($"data inválida: '{texto}' (use AAAA-MM-DD ou DD/MM/AAAA)");
    }

    public static DateOnly Hoje() => DateOnly.FromDateTime(DateTime.Now);
}
