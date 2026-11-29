using Consolidacao.Application;
using Consolidacao.Domain;

namespace Consolidacao.Infrastructure.Memory;

/// <summary>
/// Banco em memória com o mesmo contrato do SQL Server. Usado nos testes e para experimentar
/// sem banco instalado (os dados somem ao reiniciar). Thread-safe por um lock simples.
/// </summary>
public sealed class MemoryStore : IAppVersionRepository, IKvRepository, ICaseRepository, IAuditRepository, IDatabaseInfo
{
    private readonly object _gate = new();
    private readonly List<(AppVersion V, string Html)> _versions = [];
    private readonly Dictionary<string, Dictionary<string, KvEntry>> _kv = new(StringComparer.Ordinal);
    private readonly Dictionary<string, CaseRecord> _cases = new(StringComparer.Ordinal);
    private long _nextId = 1;

    public string Kind => "memory";
    public Task<bool> PingAsync(CancellationToken ct = default) => Task.FromResult(true);

    /* versões */
    public Task<AppVersion> InsertAsync(string label, string fileName, string sha256, int sizeBytes, string html, string uploadedBy, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var v = new AppVersion(_nextId++, label, fileName, sha256, sizeBytes, uploadedBy, DateTimeOffset.UtcNow, false);
            _versions.Add((v, html));
            return Task.FromResult(v);
        }
    }
    public Task<AppVersion?> FindByShaAsync(string sha256, CancellationToken ct = default)
    {
        lock (_gate) return Task.FromResult(_versions.Select(x => x.V).FirstOrDefault(v => v.Sha256 == sha256));
    }
    public Task<IReadOnlyList<AppVersion>> ListAsync(CancellationToken ct = default)
    {
        lock (_gate) return Task.FromResult<IReadOnlyList<AppVersion>>(_versions.Select(x => x.V).OrderByDescending(v => v.Id).ToList());
    }
    public Task<AppVersionWithHtml?> GetActiveAsync(CancellationToken ct = default)
    {
        lock (_gate)
        {
            var x = _versions.FirstOrDefault(v => v.V.IsActive);
            return Task.FromResult(x.V is null ? null : new AppVersionWithHtml(x.V, x.Html));
        }
    }
    public Task<AppVersionWithHtml?> GetAsync(long id, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var x = _versions.FirstOrDefault(v => v.V.Id == id);
            return Task.FromResult(x.V is null ? null : new AppVersionWithHtml(x.V, x.Html));
        }
    }
    public Task<AppVersion?> ActivateAsync(long id, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_versions.All(v => v.V.Id != id)) return Task.FromResult<AppVersion?>(null);
            for (var i = 0; i < _versions.Count; i++) _versions[i] = (_versions[i].V with { IsActive = _versions[i].V.Id == id }, _versions[i].Html);
            return Task.FromResult<AppVersion?>(_versions.Single(v => v.V.Id == id).V);
        }
    }

    /* dados da página */
    Task<IReadOnlyList<KvEntry>> IKvRepository.ListAsync(string owner, CancellationToken ct)
    {
        lock (_gate)
            return Task.FromResult<IReadOnlyList<KvEntry>>(_kv.TryGetValue(owner, out var m) ? m.Values.OrderBy(e => e.Key, StringComparer.Ordinal).ToList() : []);
    }
    public Task<(int Written, int Deleted)> ApplyBatchAsync(string owner, IReadOnlyList<KvChange> changes, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (!_kv.TryGetValue(owner, out var m)) _kv[owner] = m = new(StringComparer.Ordinal);
            int w = 0, d = 0;
            foreach (var c in changes)
            {
                if (c.Value is null) { if (m.Remove(c.Key)) d++; continue; }
                m.TryGetValue(c.Key, out var prev);
                if (prev is null || prev.Value != c.Value) m[c.Key] = new KvEntry(c.Key, c.Value, (prev?.Version ?? 0) + 1, DateTimeOffset.UtcNow);
                w++;
            }
            return Task.FromResult((w, d));
        }
    }

    /* casos */
    Task<IReadOnlyList<CaseRecord>> ICaseRepository.ListAsync(CancellationToken ct)
    {
        lock (_gate) return Task.FromResult<IReadOnlyList<CaseRecord>>(_cases.Values.OrderBy(c => c.CreatedAt).ThenBy(c => c.Id, StringComparer.Ordinal).ToList());
    }
    Task<CaseRecord?> ICaseRepository.GetAsync(string id, CancellationToken ct)
    {
        lock (_gate) return Task.FromResult(_cases.GetValueOrDefault(id));
    }
    public Task<(CaseRecord Record, bool Created)> UpsertAsync(string id, string clientName, string payloadJson, string user, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var now = DateTimeOffset.UtcNow;
            var created = !_cases.TryGetValue(id, out var prev);
            var rec = prev is null
                ? new CaseRecord(id, clientName, payloadJson, 1, user, now, now)
                : prev with { ClientName = clientName, PayloadJson = payloadJson, Version = prev.Version + 1, UpdatedAt = now };
            _cases[id] = rec;
            return Task.FromResult((rec, created));
        }
    }
    public Task<bool> DeleteAsync(string id, CancellationToken ct = default)
    {
        lock (_gate) return Task.FromResult(_cases.Remove(id));
    }

    /* auditoria: em memória não há registro */
    public Task LogAiAsync(string user, string model, string status, long latencyMs, long? inputTokens, long? outputTokens, string? error, CancellationToken ct = default) => Task.CompletedTask;
    public Task LogIntegrationAsync(string integration, string operation, string status, long latencyMs, string? error, CancellationToken ct = default) => Task.CompletedTask;
}
