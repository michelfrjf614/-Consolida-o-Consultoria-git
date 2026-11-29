/**
 * Contrato comum a todas as integrações externas (APIs REST, servidores MCP, Gorila...).
 * Adicionar uma integração = escrever um adaptador que implemente esta interface
 * e registrá-lo; nada no restante da aplicação muda.
 */
export interface IntegrationStatus {
  name: string;
  kind: "mcp" | "rest";
  enabled: boolean;
  configured: boolean;
  /** Motivo de estar desativada ou sem configuração, em português. */
  note?: string;
  circuit: "closed" | "open" | "half-open";
  lastError?: string;
  lastCheckAt?: string;
}

export interface IntegrationCheckResult {
  ok: boolean;
  latencyMs: number;
  detail: unknown;
}

export interface Integration {
  readonly name: string;
  readonly kind: "mcp" | "rest";
  status(): IntegrationStatus;
  /** Teste de saúde (ex.: MCP initialize + tools/list; REST GET healthPath). */
  check(): Promise<IntegrationCheckResult>;
  /** Executa uma operação (ferramenta MCP ou chamada REST nomeada). */
  call(operation: string, args: Record<string, unknown>): Promise<unknown>;
}
