import { unavailable } from "../../domain/errors.js";
import type { Integration, IntegrationCheckResult, IntegrationStatus } from "../../ports/integrations.js";
import { CircuitBreaker, ResilientHttp, type Logger } from "../http/resilient.js";
import { McpClient, type McpAuth } from "./mcpClient.js";

export interface McpIntegrationConfig {
  name: string;
  url: string;
  enabled: boolean;
  auth: McpAuth | null; // null = credencial ainda não fornecida
  timeoutMs: number;
  note?: string;
  log?: Logger;
  fetchImpl?: typeof fetch;
}

/** Adaptador genérico para qualquer servidor MCP. */
export class McpIntegration implements Integration {
  readonly kind = "mcp" as const;
  readonly name: string;
  private client: McpClient | null = null;
  private http: ResilientHttp;
  private lastCheckAt?: string;

  constructor(private cfg: McpIntegrationConfig) {
    this.name = cfg.name;
    this.http = new ResilientHttp({
      integration: cfg.name,
      timeoutMs: cfg.timeoutMs,
      retries: 1,
      breaker: new CircuitBreaker(5, 30_000),
      log: cfg.log,
      fetchImpl: cfg.fetchImpl,
    });
    if (cfg.auth) this.client = new McpClient(cfg.url, cfg.auth, this.http);
  }

  status(): IntegrationStatus {
    const configured = Boolean(this.cfg.auth);
    return {
      name: this.name,
      kind: this.kind,
      enabled: this.cfg.enabled,
      configured,
      note: !this.cfg.enabled ? this.cfg.note ?? "Desativada na configuração." : !configured ? "Credencial não configurada." : undefined,
      circuit: this.http.breaker.state,
      lastError: this.http.lastError,
      lastCheckAt: this.lastCheckAt,
    };
  }

  private ready(): McpClient {
    if (!this.cfg.enabled) throw unavailable(`A integração ${this.name} está desativada.`);
    if (!this.client) throw unavailable(`A integração ${this.name} não tem credencial configurada.`);
    return this.client;
  }

  async check(): Promise<IntegrationCheckResult> {
    const c = this.ready();
    const t0 = performance.now();
    this.lastCheckAt = new Date().toISOString();
    c.reset();
    const init = await c.initialize();
    const tools = await c.listTools();
    return {
      ok: true,
      latencyMs: Math.round(performance.now() - t0),
      detail: { protocolVersion: init.protocolVersion, serverInfo: init.serverInfo, tools: tools.map((t) => ({ name: t.name, description: t.description })) },
    };
  }

  async call(operation: string, args: Record<string, unknown>) {
    return this.ready().callTool(operation, args);
  }

  listTools() {
    return this.ready().listTools();
  }
}
