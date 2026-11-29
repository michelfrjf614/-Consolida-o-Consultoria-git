using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace Consolidacao.Infrastructure.Data;

/* Entidades de persistência (mapeadas para tabelas). O domínio não as conhece. */

public sealed class AppVersionRow
{
    public long Id { get; set; }
    public string Label { get; set; } = "";
    public string FileName { get; set; } = "";
    public string Sha256 { get; set; } = "";
    public int SizeBytes { get; set; }
    public string Html { get; set; } = "";
    public string UploadedBy { get; set; } = "";
    public DateTimeOffset UploadedAt { get; set; }
    public bool IsActive { get; set; }
}

public sealed class KvRow
{
    public string Owner { get; set; } = "";
    public string Key { get; set; } = "";
    public string Value { get; set; } = "";
    public int Version { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public sealed class CaseRow
{
    public string Id { get; set; } = "";
    public string ClientName { get; set; } = "";
    public string Payload { get; set; } = "";
    public int Version { get; set; }
    public string CreatedBy { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

public sealed class AiRequestRow
{
    public long Id { get; set; }
    public string Username { get; set; } = "";
    public string Model { get; set; } = "";
    public string Status { get; set; } = "";
    public long LatencyMs { get; set; }
    public long? InputTokens { get; set; }
    public long? OutputTokens { get; set; }
    public string? Error { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class IntegrationLogRow
{
    public long Id { get; set; }
    public string Integration { get; set; } = "";
    public string Operation { get; set; } = "";
    public string Status { get; set; } = "";
    public long LatencyMs { get; set; }
    public string? Error { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options), IDataProtectionKeyContext
{
    public DbSet<AppVersionRow> AppVersions => Set<AppVersionRow>();
    public DbSet<KvRow> KvEntries => Set<KvRow>();
    public DbSet<CaseRow> Cases => Set<CaseRow>();
    public DbSet<AiRequestRow> AiRequests => Set<AiRequestRow>();
    public DbSet<IntegrationLogRow> IntegrationLogs => Set<IntegrationLogRow>();
    /// <summary>Chaves que assinam os cookies de sessão: no banco, para sobreviver a reinícios e a várias instâncias.</summary>
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<AppVersionRow>(e =>
        {
            e.ToTable("app_versions");
            e.HasKey(x => x.Id);
            e.Property(x => x.Label).HasMaxLength(200).IsRequired();
            e.Property(x => x.FileName).HasMaxLength(200).IsRequired();
            e.Property(x => x.Sha256).HasMaxLength(64).IsFixedLength().IsUnicode(false).IsRequired();
            e.HasIndex(x => x.Sha256).IsUnique();
            e.Property(x => x.Html).HasColumnType("nvarchar(max)").IsRequired();
            e.Property(x => x.UploadedBy).HasMaxLength(100).IsRequired();
            e.Property(x => x.UploadedAt).HasDefaultValueSql("SYSDATETIMEOFFSET()");
            // Só uma versão ativa: índice único filtrado.
            e.HasIndex(x => x.IsActive).IsUnique().HasFilter("[IsActive] = 1").HasDatabaseName("IX_app_versions_one_active");
            e.ToTable(t => t.HasCheckConstraint("CK_app_versions_size", "[SizeBytes] > 0"));
        });

        b.Entity<KvRow>(e =>
        {
            e.ToTable("kv_entries");
            e.HasKey(x => new { x.Owner, x.Key });
            e.Property(x => x.Owner).HasMaxLength(100);
            e.Property(x => x.Key).HasMaxLength(450);
            e.Property(x => x.Value).HasColumnType("nvarchar(max)").IsRequired();
            e.Property(x => x.Version).HasDefaultValue(1);
            e.Property(x => x.UpdatedAt).HasDefaultValueSql("SYSDATETIMEOFFSET()");
        });

        b.Entity<CaseRow>(e =>
        {
            e.ToTable("cases");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasMaxLength(64);
            e.Property(x => x.ClientName).HasMaxLength(300).IsRequired();
            e.Property(x => x.Payload).HasColumnType("nvarchar(max)").IsRequired();
            e.ToTable(t => t.HasCheckConstraint("CK_cases_payload_json", "ISJSON([Payload]) = 1"));
            e.Property(x => x.Version).HasDefaultValue(1);
            e.Property(x => x.CreatedBy).HasMaxLength(100).IsRequired();
            e.Property(x => x.CreatedAt).HasDefaultValueSql("SYSDATETIMEOFFSET()");
            e.Property(x => x.UpdatedAt).HasDefaultValueSql("SYSDATETIMEOFFSET()");
        });

        b.Entity<AiRequestRow>(e =>
        {
            e.ToTable("ai_requests");
            e.Property(x => x.Username).HasMaxLength(100);
            e.Property(x => x.Model).HasMaxLength(100);
            e.Property(x => x.Status).HasMaxLength(20);
            e.Property(x => x.Error).HasMaxLength(1000);
            e.Property(x => x.CreatedAt).HasDefaultValueSql("SYSDATETIMEOFFSET()");
        });

        b.Entity<IntegrationLogRow>(e =>
        {
            e.ToTable("integration_logs");
            e.Property(x => x.Integration).HasMaxLength(64);
            e.Property(x => x.Operation).HasMaxLength(128);
            e.Property(x => x.Status).HasMaxLength(20);
            e.Property(x => x.Error).HasMaxLength(1000);
            e.Property(x => x.CreatedAt).HasDefaultValueSql("SYSDATETIMEOFFSET()");
            e.HasIndex(x => new { x.Integration, x.CreatedAt });
        });

        b.Entity<DataProtectionKey>().ToTable("data_protection_keys");
    }
}
