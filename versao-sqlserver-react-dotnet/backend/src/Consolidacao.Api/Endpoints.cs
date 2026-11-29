using System.Security.Claims;
using System.Text;
using System.Text.Json.Nodes;
using Consolidacao.Application;
using Consolidacao.Domain;
using Consolidacao.Infrastructure.Html;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace Consolidacao.Api;

/// <summary>Rotas HTTP. Mesmo contrato da versão light: a página e o bridge.js funcionam iguais nas duas.</summary>
public static class Endpoints
{
    private static async Task<JsonNode?> ReadJson(HttpRequest r)
    {
        try { return await JsonNode.ParseAsync(r.Body); }
        catch (System.Text.Json.JsonException) { throw DomainException.Invalid("JSON inválido."); }
    }

    private static object VersionDto(AppVersion v) => new
    {
        id = v.Id, label = v.Label, filename = v.FileName, sha256 = v.Sha256, sizeBytes = v.SizeBytes,
        uploadedBy = v.UploadedBy, uploadedAt = v.UploadedAt, isActive = v.IsActive,
    };

    private static object CaseSummary(CaseRecord c) => new
    {
        id = c.Id, clientName = c.ClientName, version = c.Version, createdBy = c.CreatedBy, createdAt = c.CreatedAt, updatedAt = c.UpdatedAt,
    };

    private static string RuntimeDir => Path.Combine(AppContext.BaseDirectory, "Runtime");

    public static void Map(WebApplication app)
    {
        var settings = app.Services.GetRequiredService<Settings>();

        /* ---------------- saúde ---------------- */
        app.MapGet("/healthz", async (IDatabaseInfo db) =>
        {
            var ok = await db.PingAsync();
            return Results.Json(new { ok, db = db.Kind }, statusCode: ok ? 200 : 503);
        });

        /* ---------------- bridge injetado na página ---------------- */
        app.MapGet("/runtime/bridge.js", () =>
            Results.File(Path.Combine(RuntimeDir, "bridge.js"), "text/javascript; charset=utf-8"));

        /* ---------------- login / sessão ---------------- */
        var auth = app.MapGroup("/api/auth");
        auth.MapPost("/login", async (HttpContext ctx, IAuthProvider provider, LoginThrottle throttle) =>
        {
            var ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
            if (throttle.Blocked(ip)) return Results.Json(new { code = "throttled", message = "Muitas tentativas. Aguarde 15 minutos." }, statusCode: 429);
            var b = await ReadJson(ctx.Request);
            var u = await provider.VerifyAsync(b?["username"]?.ToString() ?? "", b?["password"]?.ToString() ?? "");
            if (u is null)
            {
                throttle.Fail(ip);
                return Results.Json(new { code = "invalid_credentials", message = "Usuário ou senha incorretos." }, statusCode: 401);
            }
            throttle.Success(ip);
            var identity = new ClaimsIdentity([new Claim(ClaimTypes.Name, u.Username), new Claim(ClaimTypes.Role, u.Role)], CookieAuthenticationDefaults.AuthenticationScheme);
            await ctx.SignInAsync(new ClaimsPrincipal(identity));
            return Results.Ok(new { user = new { username = u.Username, role = u.Role } });
        });
        auth.MapPost("/logout", async (HttpContext ctx) =>
        {
            await ctx.SignOutAsync();
            return Results.Ok(new { ok = true });
        });
        auth.MapGet("/me", (HttpContext ctx) => Results.Ok(new { user = new { username = ctx.User().Username, role = ctx.User().Role } })).RequireAuthorization();

        /* ---------------- a aplicação (página HTML + bridge) ---------------- */
        app.MapGet("/app", async (HttpContext ctx, AppVersionService versions, KvService kv, CaseService cases, IAiProvider ai) =>
        {
            var active = await versions.GetActiveAsync();
            if (active is null) return Results.Redirect("/versoes?semPagina=1");
            var u = ctx.User();
            var kvSnap = await kv.SnapshotAsync(u.Username);
            var saved = await cases.ListAsync();
            var boot = new JsonObject
            {
                ["user"] = new JsonObject { ["username"] = u.Username, ["role"] = u.Role },
                ["kv"] = new JsonObject(kvSnap.Select(e => KeyValuePair.Create(e.Key, (JsonNode?)JsonValue.Create(e.Value)))),
                ["cases"] = new JsonArray(saved.Select(c => (JsonNode?)new JsonObject { ["id"] = c.Id, ["payload"] = JsonNode.Parse(c.PayloadJson) }).ToArray()),
                ["features"] = new JsonObject { ["ai"] = ai.Enabled, ["aiMaxImages"] = ai.MaxImages },
                ["version"] = new JsonObject { ["id"] = active.Version.Id, ["label"] = active.Version.Label },
            };
            ctx.Response.Headers.CacheControl = "no-store";
            return Results.Content(BridgeInjector.Inject(active.Html, boot), "text/html; charset=utf-8");
        }).RequireAuthorization();

        var api = app.MapGroup("/api").RequireAuthorization();

        /* ---------------- dados da página (localStorage) ---------------- */
        api.MapGet("/kv", async (HttpContext ctx, KvService kv) => Results.Ok(new { entries = await kv.SnapshotAsync(ctx.User().Username) }));
        api.MapPut("/kv", async (HttpContext ctx, KvService kv) =>
        {
            var b = await ReadJson(ctx.Request);
            var (written, deleted) = await kv.ApplyAsync(ctx.User().Username, b?["changes"]);
            return Results.Ok(new { written, deleted });
        });

        /* ---------------- casos ---------------- */
        api.MapGet("/cases", async (CaseService cases) => Results.Ok(new { cases = (await cases.ListAsync()).Select(CaseSummary) }));
        api.MapGet("/cases/{id}", async (string id, CaseService cases) =>
        {
            var c = await cases.GetAsync(id);
            return Results.Ok(new { @case = CaseSummary(c), payload = JsonNode.Parse(c.PayloadJson) });
        });
        api.MapPut("/cases/{id}", async (string id, HttpContext ctx, CaseService cases) =>
        {
            var b = await ReadJson(ctx.Request);
            var payload = b?["payload"];
            if (payload is not JsonObject p || p["id"]?.ToString() != id)
                return Results.Json(new { code = "invalid", message = "O número do caso na URL e no conteúdo precisam ser iguais." }, statusCode: 400);
            var (rec, created) = await cases.SaveAsync(payload, ctx.User().Username);
            return Results.Json(new { created, id = rec.Id, version = rec.Version }, statusCode: created ? 201 : 200);
        });
        api.MapDelete("/cases/{id}", async (string id, CaseService cases) =>
        {
            await cases.RemoveAsync(id);
            return Results.Ok(new { ok = true });
        }).RequireAuthorization("admin");

        /* ---------------- IA ---------------- */
        api.MapGet("/ai/status", (AiService ai) => Results.Ok(ai.Status()));
        api.MapPost("/ai/json", async (HttpContext ctx, AiService ai) =>
        {
            var r = await ai.JsonAsync(ctx.User().Username, await ReadJson(ctx.Request), ctx.RequestAborted);
            return Results.Ok(new { value = r.Value, model = r.Model });
        });

        /* ---------------- versões da página ---------------- */
        api.MapGet("/app-versions", async (AppVersionService v) => Results.Ok(new { versions = (await v.ListAsync()).Select(VersionDto) }));
        api.MapPut("/app-versions", async (HttpContext ctx, AppVersionService v, string? label, string? filename, string? activate) =>
        {
            var type = ctx.Request.ContentType ?? "";
            if (!type.StartsWith("text/html") && !type.StartsWith("application/octet-stream"))
                return Results.Json(new { code = "invalid", message = "Envie o arquivo como text/html." }, statusCode: 415);
            using var reader = new StreamReader(ctx.Request.Body, Encoding.UTF8);
            var html = await reader.ReadToEndAsync();
            var (version, duplicate) = await v.UploadAsync(html, filename, label, ctx.User().Username, activate != "0");
            return Results.Json(new { version = VersionDto(version), duplicate }, statusCode: duplicate ? 200 : 201);
        }).RequireAuthorization("admin");
        api.MapPost("/app-versions/{id:long}/activate", async (long id, AppVersionService v) =>
            Results.Ok(new { version = VersionDto(await v.ActivateAsync(id)) })).RequireAuthorization("admin");
        api.MapGet("/app-versions/{id:long}/download", async (long id, AppVersionService v) =>
        {
            var x = await v.GetAsync(id);
            return Results.File(Encoding.UTF8.GetBytes(x.Html), "text/html; charset=utf-8", x.Version.FileName);
        }).RequireAuthorization("admin");

        /* ---------------- exportar / importar ---------------- */
        api.MapGet("/export", async (HttpContext ctx, DataTransferService t) =>
        {
            var f = await t.ExportAsync(ctx.User().Username);
            ctx.Response.Headers.ContentDisposition = $"attachment; filename=\"consolidacao-dados-{DateTime.UtcNow:yyyy-MM-dd}.json\"";
            return Results.Json(new
            {
                format = f.Format, version = f.Version, exportedAt = f.ExportedAt, owner = f.Owner,
                kv = f.Kv.Select(e => new { key = e.Key, value = e.Value, updatedAt = e.UpdatedAt }),
                cases = f.Cases.Select(c => new { id = c.Id, payload = c.Payload, updatedAt = c.UpdatedAt }),
                checksum = f.Checksum,
            });
        });
        api.MapPost("/import", async (HttpContext ctx, DataTransferService t, string? dryRun) =>
            Results.Ok(await t.ImportAsync(ctx.User().Username, await ReadJson(ctx.Request), ctx.User().Username, dryRun == "1")))
            .RequireAuthorization("admin");

        /* ---------------- integrações ---------------- */
        api.MapGet("/integrations", (IntegrationRegistry reg) => Results.Ok(new { integrations = reg.Statuses() }));
        api.MapPost("/integrations/{name}/check", async (string name, IntegrationRegistry reg, CancellationToken ct) =>
            Results.Ok(await reg.Get(name).CheckAsync(ct))).RequireAuthorization("admin");
        api.MapPost("/integrations/{name}/call/{op}", async (string name, string op, HttpContext ctx, IntegrationRegistry reg) =>
        {
            var args = await ReadJson(ctx.Request) as JsonObject ?? [];
            return Results.Ok(new { result = await reg.Get(name).CallAsync(op, args, ctx.RequestAborted) });
        }).RequireAuthorization("admin");

        /* ---------------- situação do sistema (portal React) ---------------- */
        api.MapGet("/system", async (HttpContext ctx, IDatabaseInfo db, AppVersionService v, AiService ai) =>
        {
            var active = await v.GetActiveAsync();
            var warnings = new List<string>();
            if (db.Kind == "memory") warnings.Add("Sem banco de dados (DATABASE_CONNECTION vazio): os dados somem quando o servidor reinicia.");
            warnings.AddRange(settings.InsecureDefaults.Select(k => $"{k} está com valor padrão de desenvolvimento."));
            return Results.Ok(new
            {
                user = new { username = ctx.User().Username, role = ctx.User().Role },
                database = db.Kind,
                persistent = db.Kind != "memory",
                ai = ai.Status(),
                activeVersion = active is null ? null : VersionDto(active.Version),
                warnings,
            });
        });

        /* ---------------- portal React (SPA) ---------------- */
        app.MapFallback(async ctx =>
        {
            if (ctx.Request.Path.StartsWithSegments("/api")) { await Http.Json(ctx.Response, 404, "not_found", "Rota não encontrada."); return; }
            var index = Path.Combine(app.Environment.WebRootPath ?? Path.Combine(AppContext.BaseDirectory, "wwwroot"), "index.html");
            if (!File.Exists(index))
            {
                ctx.Response.ContentType = "text/plain; charset=utf-8";
                await ctx.Response.WriteAsync("Frontend React não compilado. Rode: cd frontend && npm install && npm run build");
                return;
            }
            ctx.Response.ContentType = "text/html; charset=utf-8";
            ctx.Response.Headers.CacheControl = "no-cache";
            await ctx.Response.SendFileAsync(index);
        });
    }
}
