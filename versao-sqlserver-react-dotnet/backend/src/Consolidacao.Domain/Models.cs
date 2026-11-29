using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Consolidacao.Domain;

/* ------------------------------------------------------------------ *
 * Versões da página HTML da aplicação
 * ------------------------------------------------------------------ */
public sealed record AppVersion(long Id, string Label, string FileName, string Sha256, int SizeBytes, string UploadedBy, DateTimeOffset UploadedAt, bool IsActive);
public sealed record AppVersionWithHtml(AppVersion Version, string Html);

public static class AppHtml
{
    public const int MaxBytes = 60 * 1024 * 1024;

    public static (string Sha256, int SizeBytes) Validate(string html)
    {
        var size = Encoding.UTF8.GetByteCount(html ?? "");
        if (size == 0) throw DomainException.Invalid("O arquivo está vazio.");
        if (size > MaxBytes) throw DomainException.TooLarge($"A página tem {size / 1048576.0:0.0} MB; o limite é 60 MB.");
        var head = html![..Math.Min(4096, html.Length)].ToLowerInvariant();
        if (!head.Contains("<html") && !head.Contains("<!doctype html")) throw DomainException.Invalid("O arquivo não parece ser uma página HTML.");
        return (Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(html))), size);
    }

    public static string CleanFileName(string? name)
    {
        var n = string.IsNullOrWhiteSpace(name) ? "pagina.html" : name;
        n = Regex.Replace(n, @"[^\p{L}\p{N} ._()-]", "_");
        return n.Length > 200 ? n[..200] : n;
    }
}

/* ------------------------------------------------------------------ *
 * Dados que a página guardava no navegador (localStorage)
 * ------------------------------------------------------------------ */
public sealed record KvEntry(string Key, string Value, int Version, DateTimeOffset UpdatedAt);
public sealed record KvChange(string Key, string? Value);

public static class Kv
{
    public const int MaxKey = 450; // limite de chave de índice no SQL Server (nvarchar)
    public const int MaxValueBytes = 5 * 1024 * 1024;
    public const int MaxBatch = 500;

    public static string ValidateKey(string? key)
    {
        if (string.IsNullOrEmpty(key)) throw DomainException.Invalid("Chave vazia.");
        if (key.Length > MaxKey) throw DomainException.Invalid("Chave longa demais.");
        if (key.StartsWith("__bridge", StringComparison.Ordinal)) throw DomainException.Invalid("Chave reservada.");
        return key;
    }

    public static string ValidateValue(string value)
    {
        if (Encoding.UTF8.GetByteCount(value) > MaxValueBytes) throw DomainException.TooLarge("Valor maior que 5 MB.");
        return value;
    }
}

/* ------------------------------------------------------------------ *
 * Casos enviados do Consultor para o Consolidador ("c1-case")
 * ------------------------------------------------------------------ */
public sealed record CaseRecord(string Id, string ClientName, string PayloadJson, int Version, string CreatedBy, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);

public static partial class Cases
{
    public const int MaxBytes = 4 * 1024 * 1024;

    [GeneratedRegex(@"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")]
    private static partial Regex IdPattern();

    /// <summary>Valida o caso e devolve (número, nome do cliente, JSON normalizado).</summary>
    public static (string Id, string ClientName, string PayloadJson) Validate(JsonNode? payload)
    {
        if (payload is not JsonObject obj) throw DomainException.Invalid("Caso inválido.");
        var id = obj["id"] is JsonValue v && v.TryGetValue<string>(out var s) ? s : null;
        if (id is null || !IdPattern().IsMatch(id)) throw DomainException.Invalid("Caso inválido.", new[] { "Número do caso inválido" });
        var cli = obj["cli"] is JsonValue c && c.TryGetValue<string>(out var cs) ? cs : "";
        if (cli.Length > 300) throw DomainException.Invalid("Nome do cliente longo demais.");
        var json = obj.ToJsonString();
        if (Encoding.UTF8.GetByteCount(json) > MaxBytes) throw DomainException.TooLarge("Caso maior que 4 MB.");
        return (id, cli, json);
    }
}

/* ------------------------------------------------------------------ *
 * Exportação / importação (mesmo formato da versão light)
 * ------------------------------------------------------------------ */
public sealed record ExportKv(string Key, string Value, string? UpdatedAt = null);
public sealed record ExportCase(string Id, JsonObject Payload, string? UpdatedAt = null);
public sealed record ExportFile(string Format, int Version, string ExportedAt, string Owner, List<ExportKv> Kv, List<ExportCase> Cases, string Checksum);

public static class ExportFormat
{
    public const string Name = "consolidacao-export";
    public const int Version = 1;

    /// <summary>
    /// SHA-256 de {"kv":[...],"cases":[...]} serializado de forma compatível com o JSON.stringify da versão light,
    /// para que um arquivo exportado numa versão possa ser importado na outra.
    /// </summary>
    public static string Checksum(IEnumerable<ExportKv> kv, IEnumerable<ExportCase> cases)
    {
        var root = new JsonObject
        {
            ["kv"] = new JsonArray(kv.Select(e =>
            {
                var o = new JsonObject { ["key"] = e.Key, ["value"] = e.Value };
                if (e.UpdatedAt is not null) o["updatedAt"] = e.UpdatedAt;
                return (JsonNode)o;
            }).ToArray()),
            ["cases"] = new JsonArray(cases.Select(c =>
            {
                var o = new JsonObject { ["id"] = c.Id, ["payload"] = c.Payload.DeepClone() };
                if (c.UpdatedAt is not null) o["updatedAt"] = c.UpdatedAt;
                return (JsonNode)o;
            }).ToArray()),
        };
        var json = root.ToJsonString(JsCompatible);
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(json)));
    }

    /// <summary>Saída igual à do JSON.stringify do JavaScript (sem escapar acentos, &lt; &gt; &amp;).</summary>
    public static readonly JsonSerializerOptions JsCompatible = new()
    {
        Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };
}

/* ------------------------------------------------------------------ *
 * Usuários e perfis
 * ------------------------------------------------------------------ */
public static class Roles
{
    public const string Admin = "admin";
    public const string User = "user";
}

public sealed record SessionUser(string Username, string Role);
