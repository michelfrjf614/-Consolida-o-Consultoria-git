using System.Security.Claims;
using System.Text.Json;
using Consolidacao.Api;
using Consolidacao.Application;
using Consolidacao.Domain;
using Consolidacao.Infrastructure.Data;
using Consolidacao.Infrastructure.Memory;
using Consolidacao.Integrations.Ai;
using Consolidacao.Integrations.Gorila;
using Consolidacao.Integrations.Http;
using Consolidacao.Integrations.Rest;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var settings = Settings.From(builder.Configuration, builder.Environment.IsProduction());
builder.Services.AddSingleton(settings);

if (builder.Configuration["PORT"] is { Length: > 0 } port) builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
builder.WebHost.ConfigureKestrel(k => k.Limits.MaxRequestBodySize = 70 * 1024 * 1024);

/* ------------------------------------------------------------------ *
 * Composição: o ÚNICO lugar que escolhe implementações concretas.
 * Trocar SQL Server por outro banco ou a IA por outro provedor é mudar só aqui.
 * ------------------------------------------------------------------ */
if (settings.DatabaseConnection is { } cs)
{
    builder.Services.AddDbContext<AppDbContext>(o => o.UseSqlServer(cs, sql => sql.EnableRetryOnFailure(5)));
    builder.Services.AddScoped<IAppVersionRepository, SqlAppVersionRepository>();
    builder.Services.AddScoped<IKvRepository, SqlKvRepository>();
    builder.Services.AddScoped<ICaseRepository, SqlCaseRepository>();
    builder.Services.AddScoped<IAuditRepository, SqlAuditRepository>();
    builder.Services.AddScoped<IDatabaseInfo, SqlDatabaseInfo>();
    // Chaves dos cookies de sessão no banco: sessões sobrevivem a reinícios.
    builder.Services.AddDataProtection().SetApplicationName("consolidacao").PersistKeysToDbContext<AppDbContext>();
}
else
{
    var mem = new MemoryStore();
    builder.Services.AddSingleton<IAppVersionRepository>(mem);
    builder.Services.AddSingleton<IKvRepository>(mem);
    builder.Services.AddSingleton<ICaseRepository>(mem);
    builder.Services.AddSingleton<IAuditRepository>(mem);
    builder.Services.AddSingleton<IDatabaseInfo>(mem);
    builder.Services.AddDataProtection().SetApplicationName("consolidacao");
}

builder.Services.AddScoped<AppVersionService>();
builder.Services.AddScoped<KvService>();
builder.Services.AddScoped<CaseService>();
builder.Services.AddScoped<DataTransferService>();
builder.Services.AddScoped<AiService>();
builder.Services.AddSingleton<IAuthProvider>(new EnvUsersProvider(settings.AdminUser, settings.AdminPassword, settings.AuthUsers));
builder.Services.AddSingleton<LoginThrottle>();

builder.Services.AddSingleton<IAiProvider>(settings.AiEnabled && settings.AnthropicApiKey is { } key
    ? new AnthropicProvider(new AiOptions(key, settings.AiModel, settings.AiEffort, settings.AiMaxTokens, TimeSpan.FromMilliseconds(settings.AiTimeoutMs), settings.AiMaxImages, settings.AnthropicBaseUrl))
    : new DisabledAiProvider());

builder.Services.AddSingleton(sp =>
{
    var scopes = sp.GetRequiredService<IServiceScopeFactory>();
    IntegrationLogger log = (i, op, st, ms, err) => _ = Task.Run(async () =>
    {
        try
        {
            using var s = scopes.CreateScope();
            await s.ServiceProvider.GetRequiredService<IAuditRepository>().LogIntegrationAsync(i, op, st, ms, err);
        }
        catch { /* log nunca derruba a chamada */ }
    });
    var http = new HttpClient(new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromMinutes(5) }) { Timeout = Timeout.InfiniteTimeSpan };
    var reg = new IntegrationRegistry().Register(GorilaIntegration.Create(
        new GorilaOptions(settings.GorilaEnabled, settings.GorilaUrl, settings.GorilaWebKey, settings.GorilaAuthHeader, settings.GorilaAuthScheme, TimeSpan.FromMilliseconds(settings.GorilaTimeoutMs)), http, log));
    foreach (var rc in RestIntegration.ParseConfigs(settings.ExtraIntegrations)) reg.Register(new RestIntegration(rc, Environment.GetEnvironmentVariable, http, log));
    return reg;
});

/* ---------------- autenticação por cookie ---------------- */
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o =>
{
    o.Cookie.Name = "sid";
    o.Cookie.HttpOnly = true;
    o.Cookie.SameSite = SameSiteMode.Lax;
    o.Cookie.SecurePolicy = settings.Production ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.None;
    o.ExpireTimeSpan = TimeSpan.FromHours(settings.SessionTtlHours);
    o.SlidingExpiration = false;
    o.Events.OnRedirectToLogin = ctx =>
    {
        if (ctx.Request.Path.StartsWithSegments("/api")) return Http.Json(ctx.Response, 401, "unauthorized", "Faça login.");
        ctx.Response.Redirect("/login?next=" + Uri.EscapeDataString(ctx.Request.Path + ctx.Request.QueryString));
        return Task.CompletedTask;
    };
    o.Events.OnRedirectToAccessDenied = ctx => Http.Json(ctx.Response, 403, "forbidden", "Apenas administradores.");
});
builder.Services.AddAuthorizationBuilder().AddPolicy("admin", p => p.RequireRole(Roles.Admin));
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.ForwardLimit = 1;
    o.KnownIPNetworks.Clear(); // atrás do Caddy/proxy do provedor
    o.KnownProxies.Clear();
});

var app = builder.Build();
var log = app.Logger;
foreach (var k in settings.InsecureDefaults) log.LogWarning("AVISO: {Var} não definido — usando valor de desenvolvimento. Não use assim em produção.", k);

/* ---------------- banco: migrações e página inicial ---------------- */
using (var scope = app.Services.CreateScope())
{
    if (settings.DatabaseConnection is not null)
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.MigrateAsync(); // EF Core usa trava no SQL Server: seguro com várias instâncias
        log.LogInformation("Banco SQL Server atualizado (migrações aplicadas).");
    }
    else log.LogWarning("AVISO: DATABASE_CONNECTION não definido — usando banco em memória (os dados somem ao reiniciar).");
    if (scope.ServiceProvider.GetRequiredService<IAiProvider>() is { Enabled: false })
        log.LogInformation("IA desativada (ANTHROPIC_API_KEY não definido). A página funciona, mas sem leitura de PDF por IA.");
    await scope.ServiceProvider.GetRequiredService<AppVersionService>().SeedFromFileAsync(settings.AppHtmlPath, m => log.LogInformation("{Msg}", m));
}

/* ---------------- pipeline ---------------- */
app.UseForwardedHeaders();
app.UseExceptionHandler(e => e.Run(async ctx =>
{
    var ex = ctx.Features.Get<IExceptionHandlerFeature>()?.Error;
    switch (ex)
    {
        case DomainException d:
            await Http.Json(ctx.Response, Http.StatusOf(d.Code), d.WireCode, d.Message, d.Details);
            break;
        case BadHttpRequestException b:
            await Http.Json(ctx.Response, b.StatusCode, b.StatusCode == 413 ? "too_large" : "invalid", b.StatusCode == 413 ? "Arquivo grande demais." : "Requisição inválida.");
            break;
        case JsonException:
            await Http.Json(ctx.Response, 400, "invalid", "JSON inválido.");
            break;
        default:
            await Http.Json(ctx.Response, 500, "error", "Erro interno no servidor.");
            break;
    }
}));
app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h["X-Content-Type-Options"] = "nosniff";
    h["Referrer-Policy"] = "same-origin";
    h["X-Frame-Options"] = "SAMEORIGIN";
    if (settings.Production && ctx.Request.IsHttps) h["Strict-Transport-Security"] = "max-age=31536000";
    // Proteção CSRF: toda escrita em /api precisa do cabeçalho X-App-Csrf
    // (um site de terceiros não consegue enviá-lo sem permissão de CORS, que não damos).
    if (ctx.Request.Path.StartsWithSegments("/api") && !HttpMethods.IsGet(ctx.Request.Method) && !HttpMethods.IsHead(ctx.Request.Method)
        && !HttpMethods.IsOptions(ctx.Request.Method) && ctx.Request.Headers["X-App-Csrf"] != "1")
    {
        await Http.Json(ctx.Response, 403, "forbidden", "Requisição sem o cabeçalho X-App-Csrf.");
        return;
    }
    await next();
});
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();

Endpoints.Map(app);
app.Run();

public partial class Program;

/// <summary>Utilitários HTTP compartilhados.</summary>
public static class Http
{
    public static int StatusOf(ErrorCode c) => c switch
    {
        ErrorCode.Invalid => 400,
        ErrorCode.Forbidden => 403,
        ErrorCode.NotFound => 404,
        ErrorCode.Conflict => 409,
        ErrorCode.TooLarge => 413,
        ErrorCode.Upstream => 502,
        ErrorCode.Unavailable => 503,
        _ => 500,
    };

    public static Task Json(HttpResponse r, int status, string code, string message, object? details = null)
    {
        r.StatusCode = status;
        return r.WriteAsJsonAsync(new { code, message, details });
    }

    public static SessionUser User(this HttpContext ctx) =>
        new(ctx.User.Identity?.Name ?? "", ctx.User.FindFirstValue(ClaimTypes.Role) ?? Roles.User);
}
