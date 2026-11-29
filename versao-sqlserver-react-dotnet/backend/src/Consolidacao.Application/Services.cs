using System.Diagnostics;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Consolidacao.Domain;

namespace Consolidacao.Application;

/* ------------------------------------------------------------------ *
 * Versões da página
 * ------------------------------------------------------------------ */
public sealed class AppVersionService(IAppVersionRepository repo)
{
    public async Task<(AppVersion Version, bool Duplicate)> UploadAsync(string html, string? fileName, string? label, string user, bool activate, CancellationToken ct = default)
    {
        var (sha, size) = AppHtml.Validate(html);
        var name = AppHtml.CleanFileName(fileName);
        var version = await repo.FindByShaAsync(sha, ct);
        var duplicate = version is not null;
        if (version is null)
        {
            var lbl = string.IsNullOrWhiteSpace(label) ? name : label.Trim();
            version = await repo.InsertAsync(lbl.Length > 200 ? lbl[..200] : lbl, name, sha, size, html, user, ct);
        }
        if (activate) version = await repo.ActivateAsync(version.Id, ct) ?? version;
        return (version, duplicate);
    }

    public Task<IReadOnlyList<AppVersion>> ListAsync(CancellationToken ct = default) => repo.ListAsync(ct);
    public Task<AppVersionWithHtml?> GetActiveAsync(CancellationToken ct = default) => repo.GetActiveAsync(ct);

    public async Task<AppVersionWithHtml> GetAsync(long id, CancellationToken ct = default) =>
        await repo.GetAsync(id, ct) ?? throw DomainException.NotFound("Versão não encontrada.");

    public async Task<AppVersion> ActivateAsync(long id, CancellationToken ct = default) =>
        await repo.ActivateAsync(id, ct) ?? throw DomainException.NotFound("Versão não encontrada.");

    /// <summary>Na primeira subida, importa a página do disco se o banco ainda não tiver nenhuma ativa.</summary>
    public async Task<AppVersion?> SeedFromFileAsync(string path, Action<string> log, CancellationToken ct = default)
    {
        if (await repo.GetActiveAsync(ct) is not null) return null;
        string html;
        try
        {
            html = await File.ReadAllTextAsync(path, ct);
        }
        catch (FileNotFoundException) { log($"nenhuma página ativa e {path} não existe — envie a página pela tela de administração"); return null; }
        catch (DirectoryNotFoundException) { log($"nenhuma página ativa e {path} não existe — envie a página pela tela de administração"); return null; }
        catch (UnauthorizedAccessException) { log($"sem permissão para ler {path} — rode \"chmod 644\" no arquivo ou envie a página pela tela de administração"); return null; }
        var (v, _) = await UploadAsync(html, Path.GetFileName(path), "Importada na inicialização", "sistema", true, ct);
        log($"página importada de {path} (versão {v.Id})");
        return v;
    }
}

/* ------------------------------------------------------------------ *
 * Dados da página (antes no localStorage do navegador)
 * ------------------------------------------------------------------ */
public sealed class KvService(IKvRepository repo)
{
    public async Task<Dictionary<string, string>> SnapshotAsync(string owner, CancellationToken ct = default) =>
        (await repo.ListAsync(owner, ct)).ToDictionary(e => e.Key, e => e.Value, StringComparer.Ordinal);

    public Task<(int Written, int Deleted)> ApplyAsync(string owner, JsonNode? changes, CancellationToken ct = default)
    {
        if (changes is not JsonArray arr) throw DomainException.Invalid("Formato inválido: esperado uma lista de alterações.");
        if (arr.Count > Kv.MaxBatch) throw DomainException.Invalid($"No máximo {Kv.MaxBatch} alterações por vez.");
        var last = new Dictionary<string, KvChange>(StringComparer.Ordinal);
        foreach (var item in arr)
        {
            var key = Kv.ValidateKey(item?["key"] is JsonValue k && k.TryGetValue<string>(out var ks) ? ks : null);
            var v = item?["value"];
            string? value = v switch
            {
                null => null,
                JsonValue jv when jv.TryGetValue<string>(out var s) => Kv.ValidateValue(s),
                _ => throw DomainException.Invalid("O valor precisa ser texto."),
            };
            last[key] = new KvChange(key, value); // se a mesma chave aparece duas vezes, vale a última
        }
        return repo.ApplyBatchAsync(owner, last.Values.ToList(), ct);
    }
}

/* ------------------------------------------------------------------ *
 * Casos enviados do Consultor para o Consolidador
 * ------------------------------------------------------------------ */
public sealed class CaseService(ICaseRepository repo)
{
    public Task<(CaseRecord Record, bool Created)> SaveAsync(JsonNode? payload, string user, CancellationToken ct = default)
    {
        var (id, cli, json) = Cases.Validate(payload);
        return repo.UpsertAsync(id, cli, json, user, ct);
    }

    public Task<IReadOnlyList<CaseRecord>> ListAsync(CancellationToken ct = default) => repo.ListAsync(ct);

    public async Task<CaseRecord> GetAsync(string id, CancellationToken ct = default) =>
        await repo.GetAsync(id, ct) ?? throw DomainException.NotFound("Caso não encontrado.");

    public async Task RemoveAsync(string id, CancellationToken ct = default)
    {
        if (!await repo.DeleteAsync(id, ct)) throw DomainException.NotFound("Caso não encontrado.");
    }
}

/* ------------------------------------------------------------------ *
 * Exportar / importar (migração entre servidores, idempotente)
 * ------------------------------------------------------------------ */
public sealed record ImportCounts(int Total, int New, int Updated, int Unchanged);
public sealed record ImportReport(bool DryRun, ImportCounts Kv, ImportCounts Cases);

public sealed class DataTransferService(IKvRepository kvRepo, ICaseRepository caseRepo)
{
    private static string Iso(DateTimeOffset d) => d.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'");

    public async Task<ExportFile> ExportAsync(string owner, CancellationToken ct = default)
    {
        var kv = (await kvRepo.ListAsync(owner, ct)).Select(e => new ExportKv(e.Key, e.Value, Iso(e.UpdatedAt))).ToList();
        var cases = (await caseRepo.ListAsync(ct))
            .Select(c => new ExportCase(c.Id, (JsonNode.Parse(c.PayloadJson) as JsonObject) ?? new JsonObject(), Iso(c.UpdatedAt))).ToList();
        return new ExportFile(ExportFormat.Name, ExportFormat.Version, Iso(DateTimeOffset.UtcNow), owner, kv, cases, ExportFormat.Checksum(kv, cases));
    }

    public async Task<ImportReport> ImportAsync(string owner, JsonNode? file, string user, bool dryRun, CancellationToken ct = default)
    {
        var f = Parse(file);
        if (!string.Equals(ExportFormat.Checksum(f.Kv, f.Cases), f.Checksum, StringComparison.OrdinalIgnoreCase))
            throw DomainException.Invalid("O arquivo foi alterado ou está corrompido (checksum não confere).");

        var currentKv = (await kvRepo.ListAsync(owner, ct)).ToDictionary(e => e.Key, e => e.Value, StringComparer.Ordinal);
        var kvChanges = f.Kv.Where(e => !currentKv.TryGetValue(e.Key, out var v) || v != e.Value).ToList();
        var kvNew = kvChanges.Count(e => !currentKv.ContainsKey(e.Key));

        var currentCases = (await caseRepo.ListAsync(ct)).ToDictionary(c => c.Id, c => Normalize(c.PayloadJson), StringComparer.Ordinal);
        var caseChanges = f.Cases.Where(c => !currentCases.TryGetValue(c.Id, out var p) || p != Normalize(c.Payload.ToJsonString())).ToList();
        var casesNew = caseChanges.Count(c => !currentCases.ContainsKey(c.Id));

        var report = new ImportReport(dryRun,
            new ImportCounts(f.Kv.Count, kvNew, kvChanges.Count - kvNew, f.Kv.Count - kvChanges.Count),
            new ImportCounts(f.Cases.Count, casesNew, caseChanges.Count - casesNew, f.Cases.Count - caseChanges.Count));
        if (dryRun) return report;

        foreach (var chunk in kvChanges.Chunk(Kv.MaxBatch))
            await kvRepo.ApplyBatchAsync(owner, chunk.Select(e => new KvChange(Kv.ValidateKey(e.Key), Kv.ValidateValue(e.Value))).ToList(), ct);
        foreach (var c in caseChanges)
        {
            var (id, cli, json) = Cases.Validate(c.Payload.DeepClone());
            await caseRepo.UpsertAsync(id, cli, json, user, ct);
        }
        return report;
    }

    private static string Normalize(string json) => JsonNode.Parse(json)?.ToJsonString() ?? "null";

    private static ExportFile Parse(JsonNode? file)
    {
        static Exception Bad(string why) => DomainException.Invalid("Arquivo de exportação inválido.", new[] { why });
        if (file is not JsonObject o) throw Bad("o arquivo precisa ser um objeto JSON");
        if (o["format"]?.GetValue<string>() != ExportFormat.Name) throw Bad("format");
        if (o["version"] is not JsonValue ver || !ver.TryGetValue<int>(out var vn) || vn != ExportFormat.Version) throw Bad("version");
        if (o["kv"] is not JsonArray kvArr || o["cases"] is not JsonArray caseArr) throw Bad("kv/cases");
        var checksum = o["checksum"] is JsonValue cs && cs.TryGetValue<string>(out var c) ? c : throw Bad("checksum");
        var kv = kvArr.Select(x =>
        {
            var key = x?["key"] is JsonValue k && k.TryGetValue<string>(out var ks) ? ks : throw Bad("kv.key");
            var val = x?["value"] is JsonValue v && v.TryGetValue<string>(out var vs) ? vs : throw Bad("kv.value");
            var upd = x?["updatedAt"] is JsonValue u && u.TryGetValue<string>(out var us) ? us : null;
            return new ExportKv(key, val, upd);
        }).ToList();
        var cases = caseArr.Select(x =>
        {
            var id = x?["id"] is JsonValue i && i.TryGetValue<string>(out var ids) ? ids : throw Bad("cases.id");
            var payload = x?["payload"] as JsonObject ?? throw Bad("cases.payload");
            var upd = x?["updatedAt"] is JsonValue u && u.TryGetValue<string>(out var us) ? us : null;
            return new ExportCase(id, (JsonObject)payload.DeepClone(), upd);
        }).ToList();
        return new ExportFile(ExportFormat.Name, vn, o["exportedAt"]?.GetValue<string>() ?? "", o["owner"]?.GetValue<string>() ?? "", kv, cases, checksum);
    }
}

/* ------------------------------------------------------------------ *
 * IA (o equivalente do window.claude.use("sample") da página)
 * ------------------------------------------------------------------ */
public sealed partial class AiService(IAiProvider provider, IAuditRepository audit)
{
    private static readonly HashSet<string> AllowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    private const int MaxPromptChars = 400_000;

    [GeneratedRegex("^[A-Za-z0-9+/]+=*$")]
    private static partial Regex Base64();

    public object Status() => new { enabled = provider.Enabled, provider = provider.Name, model = provider.Model, maxImages = provider.MaxImages };

    public async Task<AiJsonResult> JsonAsync(string user, JsonNode? body, CancellationToken ct = default)
    {
        if (!provider.Enabled) throw DomainException.Unavailable("A IA não está configurada neste servidor.");
        var prompt = body?["prompt"] is JsonValue p && p.TryGetValue<string>(out var ps) ? ps : null;
        if (string.IsNullOrWhiteSpace(prompt)) throw DomainException.Invalid("Prompt vazio.");
        if (prompt.Length > MaxPromptChars) throw DomainException.Invalid("Prompt longo demais.");
        var raw = body?["images"] as JsonArray ?? [];
        if (raw.Count > provider.MaxImages) throw DomainException.Invalid($"No máximo {provider.MaxImages} imagens por chamada.");
        var images = raw.Select(i =>
        {
            var type = i?["type"] is JsonValue t && t.TryGetValue<string>(out var ts) ? ts : null;
            if (type is null || !AllowedTypes.Contains(type)) throw DomainException.Invalid("Tipo de imagem não suportado (use JPEG, PNG, GIF ou WebP).");
            var data = i?["data"] is JsonValue d && d.TryGetValue<string>(out var ds) ? ds : null;
            if (data is null || !Base64().IsMatch(data)) throw DomainException.Invalid("Imagem em formato inválido.");
            return new AiImage(type, data);
        }).ToList();
        var tier = body?["tier"] is JsonValue tv && tv.TryGetValue<string>(out var tierS) ? tierS : "default";

        var sw = Stopwatch.StartNew();
        try
        {
            var r = await provider.JsonAsync(new AiJsonRequest(prompt, images, tier), ct);
            await Safe(() => audit.LogAiAsync(user, r.Model, "ok", sw.ElapsedMilliseconds, r.InputTokens, r.OutputTokens, null, ct));
            return r;
        }
        catch (Exception e)
        {
            await Safe(() => audit.LogAiAsync(user, provider.Model, "error", sw.ElapsedMilliseconds, null, null, e.Message, ct));
            throw;
        }
    }

    private static async Task Safe(Func<Task> f)
    {
        try { await f(); } catch { /* o log nunca derruba a requisição */ }
    }
}

/* ------------------------------------------------------------------ *
 * Registro central de integrações (a aplicação só as conhece pelo nome)
 * ------------------------------------------------------------------ */
public sealed class IntegrationRegistry
{
    private readonly Dictionary<string, IIntegration> _items = new(StringComparer.Ordinal);

    public IntegrationRegistry Register(IIntegration i)
    {
        if (!_items.TryAdd(i.Name, i)) throw new InvalidOperationException($"Integração duplicada: {i.Name}");
        return this;
    }

    public IIntegration Get(string name) =>
        _items.TryGetValue(name, out var i) ? i : throw DomainException.NotFound($"Integração {name} não existe.");

    public IReadOnlyList<IntegrationStatus> Statuses() => _items.Values.Select(i => i.Status()).ToList();
}
