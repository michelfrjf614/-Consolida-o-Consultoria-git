import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../../src/app.js";
import { EnvUsersProvider } from "../../src/auth/auth.js";
import { loadConfig } from "../../src/config.js";
import { migrate } from "../../src/infrastructure/db/migrate.js";
import { createPostgresDatabase, poolConfig } from "../../src/infrastructure/db/postgres.js";
import { createMemoryDatabase } from "../../src/infrastructure/memory/memory.js";
import { DisabledAiProvider } from "../../src/integrations/ai/anthropic.js";
import { createGorilaIntegration } from "../../src/integrations/gorila/gorila.js";
import { IntegrationRegistry } from "../../src/integrations/registry.js";
import type { AiProvider } from "../../src/ports/ai.js";
import type { Database } from "../../src/ports/repositories.js";

/**
 * Testes de integração: API HTTP real + PostgreSQL real.
 * Banco: TEST_DATABASE_URL (padrão: postgres://app:app@localhost:5432/consolidacao_test).
 * O mesmo conjunto roda também contra o banco em memória, provando que os adaptadores são intercambiáveis.
 */
const URL = process.env.TEST_DATABASE_URL ?? "postgres://app:app@localhost:5432/consolidacao_test";
const HTML = (s: string) => `<!doctype html><html><head><title>${s}</title></head><body><p>${s}</p></body></html>`;
const CSRF = { "x-app-csrf": "1" };

let pool: pg.Pool;

beforeAll(async () => {
  pool = new pg.Pool(poolConfig(URL, "disable"));
  await pool.query("DROP TABLE IF EXISTS app_versions, kv_entries, cases, ai_requests, integration_logs, schema_migrations CASCADE");
  const applied = await migrate(pool);
  expect(applied).toEqual(["001_init.sql"]);
  expect(await migrate(pool)).toEqual([]); // rodar de novo não faz nada
});
afterAll(async () => {
  await pool?.end();
});

async function makeApp(db: Database, ai: AiProvider = new DisabledAiProvider()) {
  const config = loadConfig({ NODE_ENV: "test", ADMIN_PASSWORD: "senha-admin-1", SESSION_SECRET: "t".repeat(40) });
  return buildApp({
    config,
    db,
    auth: new EnvUsersProvider("admin", "senha-admin-1", "ana:senha-ana-1:user"),
    ai,
    integrations: new IntegrationRegistry().register(createGorilaIntegration(config)),
  });
}

async function login(app: FastifyInstance, username = "admin", password = "senha-admin-1") {
  const r = await app.inject({ method: "POST", url: "/api/auth/login", headers: CSRF, payload: { username, password } });
  expect(r.statusCode).toBe(200);
  const c = r.cookies.find((x) => x.name === "sid")!;
  expect(c.httpOnly).toBe(true);
  return { cookie: `sid=${c.value}` };
}

const backends: [string, () => Database][] = [
  ["PostgreSQL", () => createPostgresDatabase(pool)],
  ["memória", () => createMemoryDatabase()],
];

describe.each(backends)("API completa (%s)", (_name, makeDb) => {
  let app: FastifyInstance;
  let admin: { cookie: string };
  let ana: { cookie: string };

  beforeAll(async () => {
    if (_name === "PostgreSQL") await pool.query("TRUNCATE app_versions, kv_entries, cases RESTART IDENTITY");
    app = await makeApp(makeDb());
    admin = await login(app);
    ana = await login(app, "ana", "senha-ana-1");
  });
  afterAll(async () => app?.close());

  it("sem login: API responde 401 e páginas redirecionam para o login", async () => {
    expect((await app.inject({ url: "/api/kv" })).statusCode).toBe(401);
    const r = await app.inject({ url: "/app" });
    expect(r.statusCode).toBe(302);
    expect(r.headers.location).toMatch(/^\/login/);
    expect((await app.inject({ method: "POST", url: "/api/auth/login", headers: CSRF, payload: { username: "admin", password: "x" } })).statusCode).toBe(401);
  });

  it("bloqueia escrita sem o cabeçalho CSRF", async () => {
    const r = await app.inject({ method: "PUT", url: "/api/kv", headers: admin, payload: { changes: [] } });
    expect(r.statusCode).toBe(403);
  });

  it("sem página enviada, /app leva para /admin", async () => {
    const r = await app.inject({ url: "/app", headers: admin });
    expect(r.statusCode).toBe(302);
    expect(r.headers.location).toBe("/admin?semPagina=1");
  });

  it("administrador envia versões; usuário comum não pode", async () => {
    const put = (h: object, html: string, label: string) =>
      app.inject({ method: "PUT", url: `/api/app-versions?label=${label}&filename=p.html`, headers: { ...h, ...CSRF, "content-type": "text/html" }, payload: html });
    expect((await put(ana, HTML("x"), "x")).statusCode).toBe(403);
    const v1 = await put(admin, HTML("V1"), "V1");
    expect(v1.statusCode).toBe(201);
    const v2 = await put(admin, HTML("V2"), "V2");
    expect(v2.statusCode).toBe(201);
    expect((await put(admin, HTML("V1"), "V1")).statusCode).toBe(200); // duplicata reaproveitada e reativada
    const page = await app.inject({ url: "/app", headers: admin });
    expect(page.body).toContain("<p>V1</p>");
    const id2 = v2.json().version.id;
    await app.inject({ method: "POST", url: `/api/app-versions/${id2}/activate`, headers: { ...admin, ...CSRF } });
    expect((await app.inject({ url: "/app", headers: admin })).body).toContain("<p>V2</p>");
    expect((await put(admin, "não é html", "x")).statusCode).toBe(400);
  });

  it("dados da página são salvos por usuário e voltam injetados na página", async () => {
    const r = await app.inject({
      method: "PUT",
      url: "/api/kv",
      headers: { ...admin, ...CSRF },
      payload: { changes: [{ key: "catch1-soma-fav", value: '{"pages":["casos"]}' }, { key: "libCustom", value: "[]" }] },
    });
    expect(r.json()).toEqual({ written: 2, deleted: 0 });
    expect((await app.inject({ url: "/api/kv", headers: admin })).json().entries).toEqual({ "catch1-soma-fav": '{"pages":["casos"]}', libCustom: "[]" });
    expect((await app.inject({ url: "/api/kv", headers: ana })).json().entries).toEqual({});
    const page = (await app.inject({ url: "/app", headers: admin })).body;
    const boot = JSON.parse(/window\.__APP_BOOT__=(.*?);<\/script>/.exec(page)![1]!);
    expect(boot.kv["catch1-soma-fav"]).toBe('{"pages":["casos"]}');
    expect(boot.features.ai).toBe(false);
    // apagar
    await app.inject({ method: "PUT", url: "/api/kv", headers: { ...admin, ...CSRF }, payload: { changes: [{ key: "libCustom", value: null }] } });
    expect(Object.keys((await app.inject({ url: "/api/kv", headers: admin })).json().entries)).toEqual(["catch1-soma-fav"]);
  });

  it("casos: criar, atualizar sem duplicar e reaparecer na página", async () => {
    const put = (id: string, payload: object, h = admin) => app.inject({ method: "PUT", url: `/api/cases/${id}`, headers: { ...h, ...CSRF }, payload: { payload } });
    expect((await put("C1-9001", { id: "C1-9001", cli: "Cliente Teste" })).statusCode).toBe(201);
    const again = await put("C1-9001", { id: "C1-9001", cli: "Cliente Teste 2" }, ana);
    expect(again.statusCode).toBe(200);
    expect(again.json().version).toBe(2);
    expect((await put("C1-9002", { id: "OUTRO" })).statusCode).toBe(400);
    const list = (await app.inject({ url: "/api/cases", headers: admin })).json().cases;
    expect(list).toHaveLength(1);
    expect(list[0].clientName).toBe("Cliente Teste 2");
    const boot = JSON.parse(/window\.__APP_BOOT__=(.*?);<\/script>/.exec((await app.inject({ url: "/app", headers: ana })).body)![1]!);
    expect(boot.cases.map((c: { id: string }) => c.id)).toEqual(["C1-9001"]);
    expect((await app.inject({ method: "DELETE", url: "/api/cases/C1-9001", headers: { ...ana, ...CSRF } })).statusCode).toBe(403);
  });

  it("exportar e importar em outro servidor (migração sem perda nem duplicidade)", async () => {
    const file = (await app.inject({ url: "/api/export", headers: admin })).json();
    expect(file.format).toBe("consolidacao-export");
    const other = await makeApp(createMemoryDatabase());
    const h = await login(other);
    const dry = await other.inject({ method: "POST", url: "/api/import?dryRun=1", headers: { ...h, ...CSRF }, payload: file });
    expect(dry.json().cases.new).toBe(1);
    const imp = await other.inject({ method: "POST", url: "/api/import", headers: { ...h, ...CSRF }, payload: file });
    expect(imp.json().kv.new).toBe(1);
    const again = await other.inject({ method: "POST", url: "/api/import", headers: { ...h, ...CSRF }, payload: file });
    expect(again.json().cases.unchanged).toBe(1);
    expect((await other.inject({ url: "/api/kv", headers: h })).json().entries).toEqual({ "catch1-soma-fav": '{"pages":["casos"]}' });
    await other.close();
  });

  it("IA desativada responde 503 com código que a página entende", async () => {
    const r = await app.inject({ method: "POST", url: "/api/ai/json", headers: { ...admin, ...CSRF }, payload: { prompt: "x" } });
    expect(r.statusCode).toBe(503);
    expect(r.json().code).toBe("unavailable");
  });

  it("integrações: Gorila aparece desativada e o teste é recusado sem chamar a rede", async () => {
    const st = (await app.inject({ url: "/api/integrations", headers: admin })).json().integrations;
    expect(st).toEqual([expect.objectContaining({ name: "gorila", enabled: false, configured: false })]);
    const r = await app.inject({ method: "POST", url: "/api/integrations/gorila/check", headers: { ...admin, ...CSRF } });
    expect(r.statusCode).toBe(503);
    expect((await app.inject({ method: "POST", url: "/api/integrations/nao-existe/check", headers: { ...admin, ...CSRF } })).statusCode).toBe(404);
  });

  it("saúde e situação do sistema", async () => {
    expect((await app.inject({ url: "/healthz" })).json().ok).toBe(true);
    const s = (await app.inject({ url: "/api/system", headers: admin })).json();
    expect(s.activeVersion.label).toBe("V2");
  });
});

describe("IA com provedor substituto (troca de adaptador sem mudar a API)", () => {
  it("a rota /api/ai/json devolve o JSON do provedor e registra no banco", async () => {
    await pool.query("TRUNCATE ai_requests");
    const fake: AiProvider = { name: "fake", enabled: true, model: "modelo-teste", maxImages: 3, json: async (r) => ({ value: { eco: r.prompt, imgs: r.images.length }, model: "modelo-teste", inputTokens: 3, outputTokens: 4 }) };
    const app = await makeApp(createPostgresDatabase(pool), fake);
    const h = await login(app);
    const r = await app.inject({ method: "POST", url: "/api/ai/json", headers: { ...h, ...CSRF }, payload: { prompt: "olá", images: [{ type: "image/jpeg", data: "/9j/4AAQ" }] } });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ value: { eco: "olá", imgs: 1 }, model: "modelo-teste" });
    const log = await pool.query("SELECT username, model, status, input_tokens FROM ai_requests");
    expect(log.rows).toEqual([{ username: "admin", model: "modelo-teste", status: "ok", input_tokens: 3 }]);
    await app.close();
  });
});

describe("concorrência no banco", () => {
  it("duas gravações simultâneas no mesmo caso não duplicam e incrementam a versão", async () => {
    await pool.query("TRUNCATE cases");
    const db = createPostgresDatabase(pool);
    await Promise.all(Array.from({ length: 10 }, (_, i) => db.cases.upsert({ id: "C1-CONC", clientName: `v${i}`, payload: { id: "C1-CONC", i }, user: "u" })));
    const r = await pool.query("SELECT count(*)::int AS n, max(version) AS v FROM cases");
    expect(r.rows[0]).toEqual({ n: 1, v: 10 });
  });
  it("só uma versão da página fica ativa mesmo com ativações simultâneas", async () => {
    const db = createPostgresDatabase(pool);
    const ids = await Promise.all(
      ["a", "b", "c"].map(async (s) => (await db.appVersions.insert({ label: s, filename: s, sha256: s.repeat(64), sizeBytes: 1, html: HTML(s), uploadedBy: "u" })).id),
    );
    await Promise.allSettled(ids.map((id) => db.appVersions.activate(id)));
    const r = await pool.query("SELECT count(*)::int AS n FROM app_versions WHERE is_active");
    expect(r.rows[0].n).toBe(1);
  });
});
