using Consolidacao.Application;
using Consolidacao.Domain;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Consolidacao.Infrastructure.Data;

/*
 * Repositórios SQL Server (funcionam também no Azure SQL Database).
 * Gravações concorrentes usam MERGE com HOLDLOCK (sem duplicar, sem condição de corrida).
 */

internal static class Map
{
    public static AppVersion ToDomain(this AppVersionRow r) =>
        new(r.Id, r.Label, r.FileName, r.Sha256.Trim(), r.SizeBytes, r.UploadedBy, r.UploadedAt, r.IsActive);

    public static CaseRecord ToDomain(this CaseRow r) =>
        new(r.Id, r.ClientName, r.Payload, r.Version, r.CreatedBy, r.CreatedAt, r.UpdatedAt);
}

public sealed class SqlAppVersionRepository(AppDbContext db) : IAppVersionRepository
{
    private IQueryable<AppVersionRow> NoHtml => db.AppVersions.AsNoTracking().Select(r => new AppVersionRow
    {
        Id = r.Id, Label = r.Label, FileName = r.FileName, Sha256 = r.Sha256, SizeBytes = r.SizeBytes,
        UploadedBy = r.UploadedBy, UploadedAt = r.UploadedAt, IsActive = r.IsActive,
    });

    public async Task<AppVersion> InsertAsync(string label, string fileName, string sha256, int sizeBytes, string html, string uploadedBy, CancellationToken ct = default)
    {
        var row = new AppVersionRow { Label = label, FileName = fileName, Sha256 = sha256, SizeBytes = sizeBytes, Html = html, UploadedBy = uploadedBy, UploadedAt = DateTimeOffset.UtcNow };
        db.AppVersions.Add(row);
        await db.SaveChangesAsync(ct);
        db.Entry(row).State = EntityState.Detached;
        return row.ToDomain();
    }

    public async Task<AppVersion?> FindByShaAsync(string sha256, CancellationToken ct = default) =>
        (await NoHtml.FirstOrDefaultAsync(r => r.Sha256 == sha256, ct))?.ToDomain();

    public async Task<IReadOnlyList<AppVersion>> ListAsync(CancellationToken ct = default) =>
        (await NoHtml.OrderByDescending(r => r.UploadedAt).ThenByDescending(r => r.Id).ToListAsync(ct)).Select(r => r.ToDomain()).ToList();

    public async Task<AppVersionWithHtml?> GetActiveAsync(CancellationToken ct = default)
    {
        var r = await NoHtml.FirstOrDefaultAsync(x => x.IsActive, ct);
        return r is null ? null : new AppVersionWithHtml(r.ToDomain(), HtmlOf(r.Id));
    }

    public async Task<AppVersionWithHtml?> GetAsync(long id, CancellationToken ct = default)
    {
        var r = await NoHtml.FirstOrDefaultAsync(x => x.Id == id, ct);
        return r is null ? null : new AppVersionWithHtml(r.ToDomain(), HtmlOf(r.Id));
    }

    /*
     * O HTML de uma versão nunca muda depois de gravado, então fica em memória por número de versão
     * (seguro mesmo com várias instâncias). A leitura é síncrona de propósito: o driver do SQL Server
     * é muito lento para ler colunas grandes (nvarchar(max) de ~10 MB) no modo assíncrono.
     */
    private static readonly System.Collections.Concurrent.ConcurrentDictionary<long, string> HtmlCache = new();
    private const int MaxCached = 3;

    private string HtmlOf(long id)
    {
        if (HtmlCache.TryGetValue(id, out var html)) return html;
        html = db.AppVersions.AsNoTracking().Where(x => x.Id == id).Select(x => x.Html).First();
        if (HtmlCache.Count >= MaxCached)
            foreach (var k in HtmlCache.Keys.Order().Take(HtmlCache.Count - MaxCached + 1)) HtmlCache.TryRemove(k, out _);
        HtmlCache[id] = html;
        return html;
    }

    public async Task<AppVersion?> ActivateAsync(long id, CancellationToken ct = default)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
            var exists = await db.Database.SqlQuery<int>($"SELECT COUNT(*) AS [Value] FROM app_versions WITH (UPDLOCK, HOLDLOCK) WHERE Id = {id}").SingleAsync(ct);
            if (exists == 0) { await tx.RollbackAsync(ct); return null; }
            await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE app_versions SET IsActive = 0 WHERE IsActive = 1 AND Id <> {id}", ct);
            await db.Database.ExecuteSqlInterpolatedAsync($"UPDATE app_versions SET IsActive = 1 WHERE Id = {id}", ct);
            await tx.CommitAsync(ct);
            return (await NoHtml.SingleAsync(r => r.Id == id, ct)).ToDomain();
        });
    }
}

public sealed class SqlKvRepository(AppDbContext db) : IKvRepository
{
    public async Task<IReadOnlyList<KvEntry>> ListAsync(string owner, CancellationToken ct = default) =>
        (await db.KvEntries.AsNoTracking().Where(r => r.Owner == owner).OrderBy(r => r.Key).ToListAsync(ct))
            .Select(r => new KvEntry(r.Key, r.Value, r.Version, r.UpdatedAt)).ToList();

    public async Task<(int Written, int Deleted)> ApplyBatchAsync(string owner, IReadOnlyList<KvChange> changes, CancellationToken ct = default)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            int written = 0, deleted = 0;
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            foreach (var c in changes)
            {
                if (c.Value is null)
                {
                    deleted += await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM kv_entries WHERE Owner = {owner} AND [Key] = {c.Key}", ct);
                }
                else
                {
                    await db.Database.ExecuteSqlInterpolatedAsync($"""
                        MERGE kv_entries WITH (HOLDLOCK) AS t
                        USING (SELECT {owner} AS Owner, {c.Key} AS [Key], {c.Value} AS Value) AS s
                          ON t.Owner = s.Owner AND t.[Key] = s.[Key]
                        WHEN MATCHED AND t.Value <> s.Value THEN
                          UPDATE SET Value = s.Value, Version = t.Version + 1, UpdatedAt = SYSDATETIMEOFFSET()
                        WHEN NOT MATCHED THEN
                          INSERT (Owner, [Key], Value, Version, UpdatedAt) VALUES (s.Owner, s.[Key], s.Value, 1, SYSDATETIMEOFFSET());
                        """, ct);
                    written++;
                }
            }
            await tx.CommitAsync(ct);
            return (written, deleted);
        });
    }
}

public sealed class SqlCaseRepository(AppDbContext db) : ICaseRepository
{
    public async Task<IReadOnlyList<CaseRecord>> ListAsync(CancellationToken ct = default) =>
        (await db.Cases.AsNoTracking().OrderBy(r => r.CreatedAt).ThenBy(r => r.Id).ToListAsync(ct)).Select(r => r.ToDomain()).ToList();

    public async Task<CaseRecord?> GetAsync(string id, CancellationToken ct = default) =>
        (await db.Cases.AsNoTracking().FirstOrDefaultAsync(r => r.Id == id, ct))?.ToDomain();

    public async Task<(CaseRecord Record, bool Created)> UpsertAsync(string id, string clientName, string payloadJson, string user, CancellationToken ct = default)
    {
        var action = await db.Database.SqlQuery<string>($"""
            MERGE cases WITH (HOLDLOCK) AS t
            USING (SELECT {id} AS Id, {clientName} AS ClientName, {payloadJson} AS Payload, {user} AS CreatedBy) AS s
              ON t.Id = s.Id
            WHEN MATCHED THEN
              UPDATE SET ClientName = s.ClientName, Payload = s.Payload, Version = t.Version + 1, UpdatedAt = SYSDATETIMEOFFSET()
            WHEN NOT MATCHED THEN
              INSERT (Id, ClientName, Payload, Version, CreatedBy, CreatedAt, UpdatedAt)
              VALUES (s.Id, s.ClientName, s.Payload, 1, s.CreatedBy, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET())
            OUTPUT $action AS [Value];
            """).ToListAsync(ct);
        var rec = (await db.Cases.AsNoTracking().SingleAsync(r => r.Id == id, ct)).ToDomain();
        return (rec, action.SingleOrDefault() == "INSERT");
    }

    public async Task<bool> DeleteAsync(string id, CancellationToken ct = default) =>
        await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM cases WHERE Id = {id}", ct) > 0;
}

public sealed class SqlAuditRepository(AppDbContext db) : IAuditRepository
{
    private static string? Cut(string? s) => s is null ? null : s.Length > 1000 ? s[..1000] : s;

    public Task LogAiAsync(string user, string model, string status, long latencyMs, long? inputTokens, long? outputTokens, string? error, CancellationToken ct = default) =>
        db.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO ai_requests (Username, Model, Status, LatencyMs, InputTokens, OutputTokens, Error, CreatedAt) VALUES ({user}, {model}, {status}, {latencyMs}, {inputTokens}, {outputTokens}, {Cut(error)}, SYSDATETIMEOFFSET())", ct);

    public Task LogIntegrationAsync(string integration, string operation, string status, long latencyMs, string? error, CancellationToken ct = default) =>
        db.Database.ExecuteSqlInterpolatedAsync(
            $"INSERT INTO integration_logs (Integration, Operation, Status, LatencyMs, Error, CreatedAt) VALUES ({integration}, {operation}, {status}, {latencyMs}, {Cut(error)}, SYSDATETIMEOFFSET())", ct);
}

public sealed class SqlDatabaseInfo(AppDbContext db) : IDatabaseInfo
{
    public string Kind => "sqlserver";

    public async Task<bool> PingAsync(CancellationToken ct = default)
    {
        try { return await db.Database.CanConnectAsync(ct); }
        catch (SqlException) { return false; }
    }
}
