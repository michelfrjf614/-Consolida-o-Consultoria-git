import cookie from "@fastify/cookie";
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { AppVersionService, AiService, CaseService, DataTransferService, KvService } from "./application/services.js";
import { LoginThrottle, SessionCodec, type AuthProvider } from "./auth/auth.js";
import type { Config } from "./config.js";
import { DomainError, forbidden } from "./domain/errors.js";
import type { SessionUser } from "./domain/models.js";
import { injectBridge } from "./infrastructure/html/inject.js";
import type { IntegrationRegistry } from "./integrations/registry.js";
import type { AiProvider } from "./ports/ai.js";
import type { Database } from "./ports/repositories.js";

declare module "fastify" {
  interface FastifyRequest {
    user: SessionUser | null;
  }
}

export interface AppDeps {
  config: Config;
  db: Database;
  auth: AuthProvider;
  ai: AiProvider;
  integrations: IntegrationRegistry;
}

const COOKIE = "sid";

function projectRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    if (existsSync(path.join(dir, "package.json"))) return dir;
    dir = path.dirname(dir);
  }
  return process.cwd();
}

const STATUS: Record<DomainError["code"], number> = {
  invalid: 400,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  too_large: 413,
  upstream: 502,
  unavailable: 503,
};

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config, db } = deps;
  const prod = config.NODE_ENV === "production";
  const app = Fastify({
    logger: config.NODE_ENV === "test" ? false : { level: config.LOG_LEVEL, redact: ["req.headers.cookie", "req.headers.authorization"] },
    trustProxy: true, // Heroku, Render, Caddy etc. ficam na frente
    bodyLimit: 2 * 1024 * 1024,
  });

  const versions = new AppVersionService(db);
  const kv = new KvService(db);
  const cases = new CaseService(db);
  const transfer = new DataTransferService(db);
  const ai = new AiService(deps.ai, db);
  const sessions = new SessionCodec(config.sessionSecret, config.SESSION_TTL_HOURS * 3600_000);
  const throttle = new LoginThrottle();
  const root = projectRoot();
  const publicDir = path.join(root, "public");

  await app.register(cookie);
  app.decorateRequest("user", null);

  // Página HTML enviada como corpo cru (até 60 MB)
  app.addContentTypeParser(["text/html", "application/octet-stream"], { parseAs: "string", bodyLimit: 64 * 1024 * 1024 }, (_req, body, done) =>
    done(null, body),
  );

  /* ---------------- segurança básica ---------------- */
  app.addHook("onRequest", async (req, reply) => {
    req.user = sessions.decode(req.cookies[COOKIE]);
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "same-origin");
    reply.header("X-Frame-Options", "SAMEORIGIN");
    if (prod) reply.header("Strict-Transport-Security", "max-age=31536000");
    // Proteção CSRF: toda chamada que altera dados precisa do cabeçalho X-App-Csrf
    // (um site de terceiros não consegue enviá-lo sem permissão de CORS, que não damos).
    if (req.url.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers["x-app-csrf"] !== "1") {
      return reply.code(403).send({ code: "forbidden", message: "Requisição sem o cabeçalho X-App-Csrf." });
    }
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof DomainError) {
      return reply.code(STATUS[err.code]).send({ code: err.code, message: err.message, details: err.details });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.code(status).send({ code: "invalid", message: (err as Error).message });
    req.log.error(err);
    return reply.code(500).send({ code: "error", message: "Erro interno no servidor." });
  });

  const requireUser = async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.user) {
      if (req.url.startsWith("/api/")) return reply.code(401).send({ code: "unauthorized", message: "Faça login." });
      return reply.redirect(`/login?next=${encodeURIComponent(req.url)}`);
    }
  };
  const requireAdmin = async (req: FastifyRequest, reply: FastifyReply) => {
    await requireUser(req, reply);
    if (reply.sent) return;
    if (req.user!.role !== "admin") throw forbidden("Apenas administradores.");
  };
  const user = (req: FastifyRequest) => req.user!;

  /* ---------------- arquivos estáticos (sem dados) ---------------- */
  const staticFile = (file: string, type: string, cache = "no-cache") => async (_req: FastifyRequest, reply: FastifyReply) => {
    const body = await readFile(path.join(publicDir, file));
    return reply.type(type).header("Cache-Control", cache).send(body);
  };
  app.get("/login", staticFile("login.html", "text/html; charset=utf-8"));
  app.get("/runtime/bridge.js", staticFile("runtime/bridge.js", "text/javascript; charset=utf-8"));
  app.get("/admin.js", staticFile("admin.js", "text/javascript; charset=utf-8"));
  app.get("/admin", { preHandler: requireUser }, staticFile("admin.html", "text/html; charset=utf-8"));

  /* ---------------- saúde ---------------- */
  app.get("/healthz", async (_req, reply) => {
    const ok = await db.ping();
    return reply.code(ok ? 200 : 503).send({ ok, db: db.kind });
  });

  /* ---------------- login / sessão ---------------- */
  app.post("/api/auth/login", async (req, reply) => {
    const ip = req.ip;
    if (throttle.blocked(ip)) return reply.code(429).send({ code: "throttled", message: "Muitas tentativas. Aguarde 15 minutos." });
    const b = (req.body ?? {}) as { username?: unknown; password?: unknown };
    const u = await deps.auth.verify(String(b.username ?? ""), String(b.password ?? ""));
    if (!u) {
      throttle.fail(ip);
      return reply.code(401).send({ code: "invalid_credentials", message: "Usuário ou senha incorretos." });
    }
    throttle.success(ip);
    reply.setCookie(COOKIE, sessions.encode(u), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: prod,
      maxAge: config.SESSION_TTL_HOURS * 3600,
    });
    return { user: u };
  });
  app.post("/api/auth/logout", async (_req, reply) => {
    reply.clearCookie(COOKIE, { path: "/" });
    return { ok: true };
  });
  app.get("/api/auth/me", { preHandler: requireUser }, async (req) => ({ user: user(req) }));

  /* ---------------- a aplicação ---------------- */
  app.get("/", async (req, reply) => reply.redirect(req.user ? "/app" : "/login"));
  app.get("/app", { preHandler: requireUser }, async (req, reply) => {
    const active = await versions.getActive();
    if (!active) return reply.redirect("/admin?semPagina=1");
    const [snapshot, saved] = await Promise.all([kv.snapshot(user(req).username), cases.list()]);
    const html = injectBridge(active.html, {
      user: user(req),
      kv: snapshot,
      cases: saved.map((c) => ({ id: c.id, payload: c.payload })),
      features: { ai: deps.ai.enabled, aiMaxImages: deps.ai.maxImages },
      version: { id: active.id, label: active.label },
    });
    return reply.type("text/html; charset=utf-8").header("Cache-Control", "no-store").send(html);
  });

  /* ---------------- dados da página (localStorage) ---------------- */
  app.get("/api/kv", { preHandler: requireUser }, async (req) => ({ entries: await kv.snapshot(user(req).username) }));
  app.put("/api/kv", { preHandler: requireUser, bodyLimit: 16 * 1024 * 1024 }, async (req) => {
    const b = (req.body ?? {}) as { changes?: unknown };
    return kv.apply(user(req).username, b.changes);
  });

  /* ---------------- casos ---------------- */
  app.get("/api/cases", { preHandler: requireUser }, async () => ({
    cases: (await cases.list()).map((c) => ({ id: c.id, clientName: c.clientName, version: c.version, createdBy: c.createdBy, createdAt: c.createdAt, updatedAt: c.updatedAt })),
  }));
  app.put<{ Params: { id: string } }>("/api/cases/:id", { preHandler: requireUser, bodyLimit: 8 * 1024 * 1024 }, async (req, reply) => {
    const b = (req.body ?? {}) as { payload?: Record<string, unknown> };
    if (!b.payload || String(b.payload.id) !== req.params.id) {
      return reply.code(400).send({ code: "invalid", message: "O número do caso na URL e no conteúdo precisam ser iguais." });
    }
    const r = await cases.save(b.payload, user(req).username);
    return reply.code(r.created ? 201 : 200).send({ created: r.created, id: r.record.id, version: r.record.version });
  });
  app.delete<{ Params: { id: string } }>("/api/cases/:id", { preHandler: requireAdmin }, async (req) => {
    await cases.remove(req.params.id);
    return { ok: true };
  });

  /* ---------------- IA ---------------- */
  app.get("/api/ai/status", { preHandler: requireUser }, async () => ai.status());
  app.post("/api/ai/json", { preHandler: requireUser, bodyLimit: 48 * 1024 * 1024 }, async (req) => {
    const r = await ai.json(user(req).username, req.body);
    return { value: r.value, model: r.model };
  });

  /* ---------------- versões da página ---------------- */
  app.get("/api/app-versions", { preHandler: requireUser }, async () => ({
    versions: await versions.list(),
  }));
  app.put<{ Querystring: { label?: string; filename?: string; activate?: string } }>(
    "/api/app-versions",
    { preHandler: requireAdmin, bodyLimit: 64 * 1024 * 1024 },
    async (req, reply) => {
      if (typeof req.body !== "string") return reply.code(415).send({ code: "invalid", message: "Envie o arquivo como text/html." });
      const r = await versions.upload({
        html: req.body,
        filename: req.query.filename ?? "pagina.html",
        label: req.query.label,
        user: user(req).username,
        activate: req.query.activate !== "0",
      });
      return reply.code(r.duplicate ? 200 : 201).send(r);
    },
  );
  app.post<{ Params: { id: string } }>("/api/app-versions/:id/activate", { preHandler: requireAdmin }, async (req) => ({
    version: await versions.activate(Number(req.params.id)),
  }));
  app.get<{ Params: { id: string } }>("/api/app-versions/:id/download", { preHandler: requireAdmin }, async (req, reply) => {
    const v = await versions.get(Number(req.params.id));
    return reply
      .type("text/html; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="${encodeURIComponent(v.filename)}"`)
      .send(v.html);
  });

  /* ---------------- exportar / importar ---------------- */
  app.get("/api/export", { preHandler: requireUser }, async (req, reply) => {
    const f = await transfer.export(user(req).username);
    const stamp = new Date().toISOString().slice(0, 10);
    return reply.header("Content-Disposition", `attachment; filename="consolidacao-dados-${stamp}.json"`).send(f);
  });
  app.post<{ Querystring: { dryRun?: string } }>("/api/import", { preHandler: requireAdmin, bodyLimit: 64 * 1024 * 1024 }, async (req) =>
    transfer.import(user(req).username, req.body, user(req).username, req.query.dryRun === "1"),
  );

  /* ---------------- integrações ---------------- */
  app.get("/api/integrations", { preHandler: requireUser }, async () => ({ integrations: deps.integrations.statuses() }));
  app.post<{ Params: { name: string } }>("/api/integrations/:name/check", { preHandler: requireAdmin }, async (req) =>
    deps.integrations.get(req.params.name).check(),
  );
  app.post<{ Params: { name: string; op: string } }>("/api/integrations/:name/call/:op", { preHandler: requireAdmin }, async (req) => {
    const args = (req.body ?? {}) as Record<string, unknown>;
    return { result: await deps.integrations.get(req.params.name).call(req.params.op, args) };
  });

  /* ---------------- informações gerais (tela /admin) ---------------- */
  app.get("/api/system", { preHandler: requireUser }, async (req) => {
    const active = await versions.getActive();
    return {
      user: user(req),
      database: db.kind,
      persistent: db.kind !== "memory",
      ai: ai.status(),
      activeVersion: active ? { id: active.id, label: active.label, filename: active.filename, sizeBytes: active.sizeBytes, uploadedAt: active.uploadedAt } : null,
      warnings: [
        ...(db.kind === "memory" ? ["Sem banco de dados (DATABASE_URL vazio): os dados somem quando o servidor reinicia."] : []),
        ...config.insecureDefaults.map((k) => `${k} está com valor padrão de desenvolvimento.`),
      ],
    };
  });

  return app;
}
