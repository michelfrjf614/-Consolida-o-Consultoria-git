using Consolidacao.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Consolidacao.Infrastructure;

/// <summary>Usado só pelo "dotnet ef migrations add" para gerar migrações sem subir a API.</summary>
public sealed class DesignTimeFactory : IDesignTimeDbContextFactory<AppDbContext>
{
    public AppDbContext CreateDbContext(string[] args)
    {
        var cs = Environment.GetEnvironmentVariable("DATABASE_CONNECTION")
                 ?? "Server=localhost,1433;Database=consolidacao_design;User Id=sa;Password=x;TrustServerCertificate=True";
        return new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlServer(cs, o => o.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName)).Options);
    }
}
