import { invalid, upstream } from "../../domain/errors.js";
import type { ResilientHttp } from "../http/resilient.js";

/**
 * Autenticação plugável: cada servidor MCP pode usar um mecanismo diferente.
 * Nunca presumimos que todos usam o mesmo.
 */
export type McpAuth =
  | { type: "none" }
  | { type: "header"; header: string; scheme?: string; secret: string };

export function authHeaders(a: McpAuth): Record<string, string> {
  if (a.type === "none") return {};
  return { [a.header]: a.scheme ? `${a.scheme} ${a.secret}` : a.secret };
}

export const MCP_PROTOCOL_VERSION = "2025-06-18";

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id?: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: unknown;
}

/**
 * Cliente MCP sobre o transporte "Streamable HTTP" (JSON-RPC 2.0 via POST;
 * a resposta pode vir como JSON ou como stream SSE).
 * Transporte (ResilientHttp), autenticação (McpAuth) e regras de negócio (adaptadores) ficam separados.
 */
export class McpClient {
  private sessionId?: string;
  private protocolVersion?: string;
  private nextId = 1;
  serverInfo?: unknown;

  constructor(
    private url: string,
    private auth: McpAuth,
    private http: ResilientHttp,
    private clientInfo = { name: "consolidacao-consultoria", version: "0.1.0" },
  ) {}

  get initialized() {
    return Boolean(this.protocolVersion);
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...authHeaders(this.auth),
    };
    if (this.sessionId) h["Mcp-Session-Id"] = this.sessionId;
    if (this.protocolVersion) h["MCP-Protocol-Version"] = this.protocolVersion;
    return h;
  }

  private async rpc(method: string, params?: unknown, notification = false): Promise<unknown> {
    const id = notification ? undefined : this.nextId++;
    const body = JSON.stringify({ jsonrpc: "2.0", ...(id !== undefined ? { id } : {}), method, ...(params !== undefined ? { params } : {}) });
    const res = await this.http.request(method, this.url, { method: "POST", headers: this.headers(), body });
    const sid = res.headers.get("mcp-session-id");
    if (sid) this.sessionId = sid;
    if (notification) {
      await res.body?.cancel().catch(() => {});
      return undefined;
    }
    const msg = await readResponse(res, id!);
    if (msg.error) throw upstream(`MCP ${method}: ${msg.error.message}`, { code: msg.error.code });
    return msg.result;
  }

  async initialize() {
    const r = (await this.rpc("initialize", {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: this.clientInfo,
    })) as { protocolVersion?: string; serverInfo?: unknown; capabilities?: unknown };
    if (!r || typeof r.protocolVersion !== "string") throw upstream("Resposta de initialize inválida (sem protocolVersion).");
    this.protocolVersion = r.protocolVersion;
    this.serverInfo = r.serverInfo;
    await this.rpc("notifications/initialized", undefined, true);
    return r;
  }

  private async ensure() {
    if (!this.initialized) await this.initialize();
  }

  async listTools(): Promise<McpTool[]> {
    await this.ensure();
    const r = (await this.rpc("tools/list", {})) as { tools?: unknown };
    if (!r || !Array.isArray(r.tools)) throw upstream("Resposta de tools/list inválida.");
    return r.tools.filter((t): t is McpTool => typeof (t as McpTool)?.name === "string");
  }

  async callTool(name: string, args: Record<string, unknown>) {
    if (!/^[A-Za-z0-9_.:-]{1,128}$/.test(name)) throw invalid("Nome de ferramenta inválido.");
    await this.ensure();
    const r = (await this.rpc("tools/call", { name, arguments: args })) as { content?: unknown; isError?: boolean; structuredContent?: unknown };
    if (!r || !Array.isArray(r.content)) throw upstream("Resposta de tools/call inválida.");
    if (r.isError) throw upstream(`A ferramenta ${name} retornou erro.`, r.content);
    return r;
  }

  reset() {
    this.sessionId = undefined;
    this.protocolVersion = undefined;
  }
}

/** Lê a resposta JSON-RPC, seja JSON puro, seja um stream SSE com vários eventos. */
export async function readResponse(res: Response, id: number | string): Promise<JsonRpcResponse> {
  const ct = res.headers.get("content-type") ?? "";
  const text = await res.text();
  const candidates: unknown[] = [];
  if (ct.includes("text/event-stream")) {
    for (const block of text.split(/\r?\n\r?\n/)) {
      const data = block
        .split(/\r?\n/)
        .filter((l) => l.startsWith("data:"))
        .map((l) => l.slice(5).trimStart())
        .join("\n");
      if (!data) continue;
      try {
        candidates.push(JSON.parse(data));
      } catch {
        /* evento não-JSON: ignora */
      }
    }
  } else {
    try {
      candidates.push(JSON.parse(text));
    } catch {
      throw upstream("Resposta do servidor MCP não é JSON.");
    }
  }
  const flat = candidates.flatMap((c) => (Array.isArray(c) ? c : [c])) as JsonRpcResponse[];
  const match = flat.find((m) => m && m.jsonrpc === "2.0" && m.id === id);
  if (!match) throw upstream("O servidor MCP não respondeu à requisição.");
  return match;
}
