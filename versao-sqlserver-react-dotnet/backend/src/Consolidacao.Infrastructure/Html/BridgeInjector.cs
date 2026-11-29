using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Consolidacao.Infrastructure.Html;

/// <summary>
/// Insere o bridge no início da página, antes de qualquer script dela.
/// A página guardada no banco não é alterada: a injeção acontece a cada resposta.
/// </summary>
public static partial class BridgeInjector
{
    /// <summary>
    /// O encoder padrão escapa &lt;, &gt;, &amp;, aspas e tudo fora do ASCII (inclusive U+2028/U+2029),
    /// então o conteúdo salvo nunca consegue fechar a tag &lt;script&gt;.
    /// </summary>
    private static readonly JsonSerializerOptions SafeJson = new()
    {
        Encoder = JavaScriptEncoder.Default,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    [GeneratedRegex(@"<head(\s[^>]*)?>", RegexOptions.IgnoreCase)]
    private static partial Regex HeadTag();

    [GeneratedRegex(@"<!doctype[^>]*>", RegexOptions.IgnoreCase)]
    private static partial Regex Doctype();

    public static string ToSafeJson(object value) => JsonSerializer.Serialize(value, SafeJson);

    public static string Inject(string html, JsonObject boot, string bridgeSrc = "/runtime/bridge.js")
    {
        var tag = $"<script>window.__APP_BOOT__={boot.ToJsonString(SafeJson)};</script><script src=\"{bridgeSrc}\"></script>";
        var m = HeadTag().Match(html);
        if (m.Success) return html.Insert(m.Index + m.Length, tag);
        var d = Doctype().Match(html);
        if (d.Success) return html.Insert(d.Index + d.Length, tag);
        return tag + html;
    }
}
