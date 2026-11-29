using Consolidacao.Domain;

namespace Consolidacao.Application;

/*
 * Portas (interfaces). As regras de negócio conhecem só estes contratos;
 * SQL Server, memória (testes) ou outro banco são adaptadores na Infrastructure.
 */

public interface IAppVersionRepository
{
    Task<AppVersion> InsertAsync(string label, string fileName, string sha256, int sizeBytes, string html, string uploadedBy, CancellationToken ct = default);
    Task<AppVersion?> FindByShaAsync(string sha256, CancellationToken ct = default);
    Task<IReadOnlyList<AppVersion>> ListAsync(CancellationToken ct = default);
    Task<AppVersionWithHtml?> GetActiveAsync(CancellationToken ct = default);
    Task<AppVersionWithHtml?> GetAsync(long id, CancellationToken ct = default);
    Task<AppVersion?> ActivateAsync(long id, CancellationToken ct = default);
}

public interface IKvRepository
{
    Task<IReadOnlyList<KvEntry>> ListAsync(string owner, CancellationToken ct = default);
    /// <summary>Grava várias chaves numa transação. Value null = apagar.</summary>
    Task<(int Written, int Deleted)> ApplyBatchAsync(string owner, IReadOnlyList<KvChange> changes, CancellationToken ct = default);
}

public interface ICaseRepository
{
    Task<IReadOnlyList<CaseRecord>> ListAsync(CancellationToken ct = default);
    Task<CaseRecord?> GetAsync(string id, CancellationToken ct = default);
    /// <summary>Cria ou atualiza pelo número do caso (reenviar não duplica).</summary>
    Task<(CaseRecord Record, bool Created)> UpsertAsync(string id, string clientName, string payloadJson, string user, CancellationToken ct = default);
    Task<bool> DeleteAsync(string id, CancellationToken ct = default);
}

public interface IAuditRepository
{
    Task LogAiAsync(string user, string model, string status, long latencyMs, long? inputTokens, long? outputTokens, string? error, CancellationToken ct = default);
    Task LogIntegrationAsync(string integration, string operation, string status, long latencyMs, string? error, CancellationToken ct = default);
}

public interface IDatabaseInfo
{
    /// <summary>"sqlserver" ou "memory" — mostrado na tela de administração.</summary>
    string Kind { get; }
    Task<bool> PingAsync(CancellationToken ct = default);
}

/* ---------------- IA ---------------- */
public sealed record AiImage(string MediaType, string DataBase64);
public sealed record AiJsonRequest(string Prompt, IReadOnlyList<AiImage> Images, string Tier);
public sealed record AiJsonResult(System.Text.Json.Nodes.JsonNode? Value, string Model, long? InputTokens = null, long? OutputTokens = null);

public interface IAiProvider
{
    string Name { get; }
    bool Enabled { get; }
    string Model { get; }
    int MaxImages { get; }
    Task<AiJsonResult> JsonAsync(AiJsonRequest request, CancellationToken ct = default);
}

/* ---------------- Integrações externas (APIs REST, MCP, Gorila...) ---------------- */
public sealed record IntegrationStatus(string Name, string Kind, bool Enabled, bool Configured, string? Note, string Circuit, string? LastError, string? LastCheckAt);
public sealed record IntegrationCheckResult(bool Ok, long LatencyMs, object? Detail);

public interface IIntegration
{
    string Name { get; }
    string Kind { get; }
    IntegrationStatus Status();
    Task<IntegrationCheckResult> CheckAsync(CancellationToken ct = default);
    Task<object?> CallAsync(string operation, System.Text.Json.Nodes.JsonObject args, CancellationToken ct = default);
}

/* ---------------- Autenticação ---------------- */
public interface IAuthProvider
{
    string Name { get; }
    Task<SessionUser?> VerifyAsync(string username, string password, CancellationToken ct = default);
}
