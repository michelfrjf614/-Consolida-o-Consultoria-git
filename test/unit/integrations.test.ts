import { describe, expect, it } from "vitest";
import { parseJsonLoose, AnthropicProvider } from "../../src/integrations/ai/anthropic.js";
import { CircuitBreaker, ResilientHttp } from "../../src/integrations/http/resilient.js";
import { McpClient, readResponse } from "../../src/integrations/mcp/mcpClient.js";
import { McpIntegration } from "../../src/integrations/mcp/mcpIntegration.js";
import { createGorilaIntegration } from "../../src/integrations/gorila/gorila.js";
import { RestIntegration, parseRestConfigs } from "../../src/integrations/rest/restIntegration.js";
import { loadConfig } from "../../src/config.js";
import { EnvUsersProvider, LoginThrottle, SessionCodec } from "../../src/auth/auth.js";

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" }, ...init });

/** Servidor MCP falso: responde initialize / tools/list / tools/call e confere o cabeçalho de autenticação. */
function fakeMcp(opts: { sse?: boolean; expectAuth?: string } = {}) {
  const seen: { method: string; headers: Record<string, string> }[] = [];
  const f: typeof fetch = async (_url, init) => {
    const h = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    const req = JSON.parse(String(init?.body));
    seen.push({ method: req.method, headers: h });
    if (opts.expectAuth && h.authorization !== opts.expectAuth) return new Response("no", { status: 401 });
    if (req.id === undefined) return new Response(null, { status: 202 });
    let result: unknown;
    if (req.method === "initialize") result = { protocolVersion: "2025-06-18", serverInfo: { name: "fake" }, capabilities: {} };
    else if (req.method === "tools/list") result = { tools: [{ name: "posicoes", description: "lista posições" }] };
    else if (req.method === "tools/call") result = { content: [{ type: "text", text: `ok ${req.params.name}` }], isError: req.params.name === "falha" };
    const msg = { jsonrpc: "2.0", id: req.id, result };
    if (opts.sse) {
      const body = `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", method: "notifications/progress" })}\n\nevent: message\ndata: ${JSON.stringify(msg)}\n\n`;
      return new Response(body, { status: 200, headers: { "content-type": "text/event-stream", "mcp-session-id": "s-1" } });
    }
    return json(msg, { headers: { "content-type": "application/json", "mcp-session-id": "s-1" } });
  };
  return { f, seen };
}

describe("HTTP resiliente", () => {
  it("abre o disjuntor depois de falhas seguidas e fecha após o tempo de espera", async () => {
    let now = 0;
    const b = new CircuitBreaker(2, 1000, () => now);
    const http = new ResilientHttp({ integration: "x", timeoutMs: 1000, retries: 0, breaker: b, fetchImpl: async () => new Response("", { status: 500 }) });
    await expect(http.request("op", "http://x", {})).rejects.toMatchObject({ code: "upstream" });
    await expect(http.request("op", "http://x", {})).rejects.toMatchObject({ code: "upstream" });
    await expect(http.request("op", "http://x", {})).rejects.toMatchObject({ code: "unavailable" });
    now = 1500;
    expect(b.state).toBe("half-open");
  });
  it("respeita o timeout (API que não responde)", async () => {
    const hang: typeof fetch = (_u, init) =>
      new Promise((_r, rej) => init?.signal?.addEventListener("abort", () => rej(Object.assign(new Error("t"), { name: "TimeoutError" }))));
    const http = new ResilientHttp({ integration: "lenta", timeoutMs: 50, retries: 0, fetchImpl: hang });
    await expect(http.request("op", "http://x", {})).rejects.toThrow(/sem resposta/);
  });
  it("tenta de novo em erro transitório, mas não em 401", async () => {
    let n = 0;
    const http = new ResilientHttp({ integration: "x", timeoutMs: 1000, retries: 1, fetchImpl: async () => (++n === 1 ? new Response("", { status: 503 }) : json({ ok: 1 })) });
    expect((await http.request("op", "http://x", {})).status).toBe(200);
    expect(n).toBe(2);
    let m = 0;
    const http2 = new ResilientHttp({ integration: "x", timeoutMs: 1000, retries: 3, fetchImpl: async () => (m++, new Response("", { status: 401 })) });
    await expect(http2.request("op", "http://x", {})).rejects.toThrow(/autenticação/);
    expect(m).toBe(1);
  });
  it("registra cada chamada no log", async () => {
    const logs: string[] = [];
    const http = new ResilientHttp({ integration: "x", timeoutMs: 1000, retries: 0, log: (e) => logs.push(`${e.operation}:${e.status}`), fetchImpl: async () => json({}) });
    await http.request("buscar", "http://x", {});
    expect(logs).toEqual(["buscar:ok"]);
  });
});

describe("cliente MCP", () => {
  for (const sse of [false, true]) {
    it(`initialize, tools/list e tools/call (${sse ? "SSE" : "JSON"})`, async () => {
      const { f, seen } = fakeMcp({ sse, expectAuth: "Bearer k" });
      const http = new ResilientHttp({ integration: "m", timeoutMs: 1000, retries: 0, fetchImpl: f });
      const c = new McpClient("http://mcp", { type: "header", header: "Authorization", scheme: "Bearer", secret: "k" }, http);
      const tools = await c.listTools();
      expect(tools.map((t) => t.name)).toEqual(["posicoes"]);
      const r = await c.callTool("posicoes", { conta: "1" });
      expect(r.content).toEqual([{ type: "text", text: "ok posicoes" }]);
      expect(seen.map((s) => s.method)).toEqual(["initialize", "notifications/initialized", "tools/list", "tools/call"]);
      expect(seen[2]!.headers["mcp-session-id"]).toBe("s-1");
      expect(seen[2]!.headers["mcp-protocol-version"]).toBe("2025-06-18");
    });
  }
  it("erro da ferramenta vira erro tratado", async () => {
    const { f } = fakeMcp();
    const c = new McpClient("http://mcp", { type: "none" }, new ResilientHttp({ integration: "m", timeoutMs: 1000, fetchImpl: f }));
    await expect(c.callTool("falha", {})).rejects.toThrow(/retornou erro/);
    await expect(c.callTool("nome inválido!", {})).rejects.toThrow(/inválido/);
  });
  it("resposta sem o id esperado é rejeitada", async () => {
    await expect(readResponse(json({ jsonrpc: "2.0", id: 99, result: {} }), 1)).rejects.toThrow(/não respondeu/);
  });
});

describe("Gorila", () => {
  const base = { NODE_ENV: "test" } as NodeJS.ProcessEnv;
  it("fica desativada por padrão e não chama a rede", async () => {
    let called = false;
    const g = createGorilaIntegration(loadConfig(base), undefined, async () => ((called = true), json({})));
    expect(g.status()).toMatchObject({ name: "gorila", enabled: false, configured: false });
    await expect(g.check()).rejects.toMatchObject({ code: "unavailable" });
    expect(called).toBe(false);
  });
  it("com WebKey e ativada, autentica com o cabeçalho configurado", async () => {
    const { f, seen } = fakeMcp({ expectAuth: "Bearer wk-123" });
    const g = createGorilaIntegration(loadConfig({ ...base, GORILA_ENABLED: "true", GORILA_WEBKEY: "wk-123" }), undefined, f);
    const r = await g.check();
    expect(r.ok).toBe(true);
    expect(seen[0]!.headers.authorization).toBe("Bearer wk-123");
  });
  it("cabeçalho de autenticação alternativo (ex.: X-Api-Key sem prefixo)", async () => {
    const { f, seen } = fakeMcp();
    const g = createGorilaIntegration(
      loadConfig({ ...base, GORILA_ENABLED: "true", GORILA_WEBKEY: "wk", GORILA_AUTH_HEADER: "X-Api-Key", GORILA_AUTH_SCHEME: "" }),
      undefined,
      f,
    );
    await g.check();
    expect(seen[0]!.headers["x-api-key"]).toBe("wk");
    expect(seen[0]!.headers.authorization).toBeUndefined();
  });
  it("outro servidor MCP usa o mesmo adaptador genérico sem tocar na Gorila", async () => {
    const { f } = fakeMcp();
    const other = new McpIntegration({ name: "outro", url: "http://o", enabled: true, auth: { type: "none" }, timeoutMs: 1000, fetchImpl: f });
    expect((await other.check()).ok).toBe(true);
  });
});

describe("REST genérica", () => {
  it("lê a configuração, monta a URL e usa o segredo da variável de ambiente", async () => {
    const [cfg] = parseRestConfigs(
      JSON.stringify([{ name: "cotacoes", baseUrl: "https://api.exemplo.com", auth: { type: "header", header: "X-Key", secretEnv: "COT_KEY" }, operations: { buscar: { method: "GET", path: "/v1/ativos/{codigo}" } } }]),
    );
    let url = "";
    let key = "";
    const i = new RestIntegration(cfg!, { COT_KEY: "s3" }, undefined, async (u, init) => {
      url = String(u);
      key = (init?.headers as Record<string, string>)["X-Key"]!;
      return json({ preco: 10 });
    });
    expect(await i.call("buscar", { codigo: "PETR4", data: "2026-01-02" })).toEqual({ preco: 10 });
    expect(url).toBe("https://api.exemplo.com/v1/ativos/PETR4?data=2026-01-02");
    expect(key).toBe("s3");
  });
  it("sem a variável do segredo fica 'sem credencial' e não chama", async () => {
    const [cfg] = parseRestConfigs(JSON.stringify([{ name: "xy", baseUrl: "https://a.b", auth: { type: "header", header: "K", secretEnv: "NAO_EXISTE" } }]));
    const i = new RestIntegration(cfg!, {}, undefined, async () => json({}));
    expect(i.status().configured).toBe(false);
    await expect(i.check()).rejects.toMatchObject({ code: "unavailable" });
  });
  it("configuração inválida é recusada ao iniciar", () => {
    expect(() => parseRestConfigs("[{")).toThrow(/JSON/);
    expect(() => parseRestConfigs(JSON.stringify([{ name: "X Y", baseUrl: "nada" }]))).toThrow(/inválido/);
  });
});

describe("IA (Anthropic)", () => {
  it("extrai JSON mesmo com cercas de código ou texto em volta", () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Segue: {"markdown":"# x"} fim')).toEqual({ markdown: "# x" });
    expect(parseJsonLoose("[1,2]")).toEqual([1, 2]);
    expect(() => parseJsonLoose("sem json")).toThrow(/não devolveu/);
  });

  const cfg = { ANTHROPIC_API_KEY: "x", AI_MODEL: "claude-opus-5-5", AI_EFFORT: "medium" as const, AI_MAX_TOKENS: 1000, AI_TIMEOUT_MS: 1000, AI_MAX_IMAGES: 5 };
  const fakeClient = (msg: Record<string, unknown>, sink: unknown[] = []) =>
    ({ beta: { messages: { stream: (p: unknown) => (sink.push(p), { finalMessage: async () => msg }) } } }) as never;

  it("envia imagens antes do texto, com fallback de recusa, e devolve o JSON", async () => {
    const sent: Record<string, unknown>[] = [];
    const p = new AnthropicProvider(cfg, fakeClient({ stop_reason: "end_turn", model: "claude-opus-5-5", content: [{ type: "text", text: '{"ok":true}' }], usage: { input_tokens: 5, output_tokens: 2 } }, sent));
    const r = await p.json({ prompt: "leia", images: [{ mediaType: "image/png", dataBase64: "AAAA" }], tier: "default" });
    expect(r.value).toEqual({ ok: true });
    const req = sent[0] as { model: string; fallbacks: string; messages: { content: { type: string }[] }[] };
    expect(req.model).toBe("claude-opus-5-5");
    expect(req.fallbacks).toBe("default");
    expect(req.messages[0]!.content.map((c) => c.type)).toEqual(["image", "text"]);
  });
  it("recusa e resposta cortada viram erros claros", async () => {
    const refused = new AnthropicProvider(cfg, fakeClient({ stop_reason: "refusal", content: [], usage: {} }));
    await expect(refused.json({ prompt: "x", images: [], tier: "d" })).rejects.toThrow(/recusou/);
    const cut = new AnthropicProvider(cfg, fakeClient({ stop_reason: "max_tokens", content: [], usage: {} }));
    await expect(cut.json({ prompt: "x", images: [], tier: "d" })).rejects.toThrow(/cortada/);
  });
});

describe("autenticação", () => {
  it("verifica senha, perfil e usuários extras", async () => {
    const a = new EnvUsersProvider("admin", "senha-forte-1", "ana:abc12345:user");
    expect(await a.verify("admin", "senha-forte-1")).toEqual({ username: "admin", role: "admin" });
    expect(await a.verify("ADMIN", "senha-forte-1")).not.toBeNull();
    expect(await a.verify("admin", "errada")).toBeNull();
    expect(await a.verify("ana", "abc12345")).toEqual({ username: "ana", role: "user" });
    expect(await a.verify("ninguem", "x")).toBeNull();
    expect(() => new EnvUsersProvider("a", "b", "x:y:chefe")).toThrow(/perfil/);
  });
  it("sessão assinada: expira e não aceita adulteração", () => {
    const s = new SessionCodec("s".repeat(40), 1000);
    const t = s.encode({ username: "a", role: "user" }, 0);
    expect(s.decode(t, 500)).toEqual({ username: "a", role: "user" });
    expect(s.decode(t, 1500)).toBeNull();
    const [data, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ u: "a", r: "admin", e: 9e15 })).toString("base64url");
    expect(s.decode(`${forged}.${sig}`, 0)).toBeNull();
    expect(s.decode(`${data}.x`, 0)).toBeNull();
    expect(new SessionCodec("o".repeat(40), 1000).decode(t, 0)).toBeNull();
  });
  it("bloqueia após 5 senhas erradas", () => {
    const l = new LoginThrottle(5, 1000);
    for (let i = 0; i < 5; i++) l.fail("ip", 0);
    expect(l.blocked("ip", 10)).toBe(true);
    expect(l.blocked("ip", 2000)).toBe(false);
  });
});

describe("configuração", () => {
  it("em produção exige segredo, senha forte e banco", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(/SESSION_SECRET/);
    expect(() => loadConfig({ NODE_ENV: "production", SESSION_SECRET: "x".repeat(40), ADMIN_PASSWORD: "curta" })).toThrow(/10 caracteres/);
    expect(() => loadConfig({ NODE_ENV: "production", SESSION_SECRET: "x".repeat(40), ADMIN_PASSWORD: "senha-bem-longa" })).toThrow(/DATABASE_URL/);
    const ok = loadConfig({ NODE_ENV: "production", SESSION_SECRET: "x".repeat(40), ADMIN_PASSWORD: "senha-bem-longa", DATABASE_URL: "postgres://x" });
    expect(ok.insecureDefaults).toEqual([]);
    expect(ok.GORILA_ENABLED).toBe(false);
  });
});
