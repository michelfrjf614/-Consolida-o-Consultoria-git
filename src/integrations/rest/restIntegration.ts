import { z } from "zod";
import { invalid, notFound, unavailable, upstream } from "../../domain/errors.js";
import type { Integration, IntegrationCheckResult, IntegrationStatus } from "../../ports/integrations.js";
import { CircuitBreaker, ResilientHttp, type Logger } from "../http/resilient.js";

/**
 * Integração REST genérica, configurada por JSON (variável EXTRA_INTEGRATIONS).
 * A credencial é referenciada pelo NOME de uma variável de ambiente, nunca escrita no JSON.
 *
 * Exemplo:
 * [{"name":"cotacoes","baseUrl":"https://api.exemplo.com","enabled":true,
 *   "auth":{"type":"header","header":"Authorization","scheme":"Bearer","secretEnv":"COTACOES_TOKEN"},
 *   "healthPath":"/health","operations":{"buscar":{"method":"GET","path":"/v1/ativos/{codigo}"}}}]
 */
export const restConfigSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9-]{1,40}$/),
  baseUrl: z.string().url(),
  enabled: z.boolean().default(true),
  timeoutMs: z.number().int().positive().default(15000),
  auth: z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("none") }),
      z.object({ type: z.literal("header"), header: z.string(), scheme: z.string().optional(), secretEnv: z.string() }),
    ])
    .default({ type: "none" }),
  healthPath: z.string().default("/"),
  operations: z.record(
    z.string(),
    z.object({ method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]), path: z.string() }),
  ).default({}),
});
export type RestConfig = z.infer<typeof restConfigSchema>;

export class RestIntegration implements Integration {
  readonly kind = "rest" as const;
  readonly name: string;
  private http: ResilientHttp;
  private secret?: string;
  private lastCheckAt?: string;

  constructor(
    private cfg: RestConfig,
    env: NodeJS.ProcessEnv,
    log?: Logger,
    fetchImpl?: typeof fetch,
  ) {
    this.name = cfg.name;
    this.secret = cfg.auth.type === "header" ? env[cfg.auth.secretEnv] : undefined;
    this.http = new ResilientHttp({ integration: cfg.name, timeoutMs: cfg.timeoutMs, retries: 1, breaker: new CircuitBreaker(), log, fetchImpl });
  }

  private configured() {
    return this.cfg.auth.type === "none" || Boolean(this.secret);
  }

  status(): IntegrationStatus {
    return {
      name: this.name,
      kind: this.kind,
      enabled: this.cfg.enabled,
      configured: this.configured(),
      note: !this.cfg.enabled ? "Desativada na configuração." : !this.configured() ? "Credencial não configurada." : undefined,
      circuit: this.http.breaker.state,
      lastError: this.http.lastError,
      lastCheckAt: this.lastCheckAt,
    };
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { Accept: "application/json" };
    if (this.cfg.auth.type === "header" && this.secret) h[this.cfg.auth.header] = this.cfg.auth.scheme ? `${this.cfg.auth.scheme} ${this.secret}` : this.secret;
    return h;
  }

  private guard() {
    if (!this.cfg.enabled) throw unavailable(`A integração ${this.name} está desativada.`);
    if (!this.configured()) throw unavailable(`A integração ${this.name} não tem credencial configurada.`);
  }

  async check(): Promise<IntegrationCheckResult> {
    this.guard();
    const t0 = performance.now();
    this.lastCheckAt = new Date().toISOString();
    const res = await this.http.request("health", new URL(this.cfg.healthPath, this.cfg.baseUrl).toString(), { method: "GET", headers: this.headers() });
    await res.body?.cancel().catch(() => {});
    return { ok: true, latencyMs: Math.round(performance.now() - t0), detail: { status: res.status } };
  }

  async call(operation: string, args: Record<string, unknown>) {
    this.guard();
    const op = this.cfg.operations[operation];
    if (!op) throw notFound(`Operação ${operation} não existe em ${this.name}.`);
    const params = { ...args };
    const p = op.path.replace(/\{(\w+)\}/g, (_, k: string) => {
      const v = params[k];
      if (v === undefined || v === null) throw invalid(`Parâmetro obrigatório ausente: ${k}`);
      delete params[k];
      return encodeURIComponent(String(v));
    });
    const url = new URL(p, this.cfg.baseUrl);
    const init: RequestInit = { method: op.method, headers: this.headers() };
    if (op.method === "GET" || op.method === "DELETE") {
      for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    } else {
      init.body = JSON.stringify(params);
      (init.headers as Record<string, string>)["Content-Type"] = "application/json";
    }
    const res = await this.http.request(operation, url.toString(), init);
    const text = await res.text();
    try {
      return text ? JSON.parse(text) : null;
    } catch {
      throw upstream(`${this.name} respondeu algo que não é JSON.`);
    }
  }
}

export function parseRestConfigs(json: string | undefined): RestConfig[] {
  if (!json?.trim()) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error("EXTRA_INTEGRATIONS não é um JSON válido.");
  }
  const r = z.array(restConfigSchema).safeParse(raw);
  if (!r.success) throw new Error(`EXTRA_INTEGRATIONS inválido: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  return r.data;
}
