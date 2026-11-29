import type { Config } from "../../config.js";
import type { Logger } from "../http/resilient.js";
import { McpIntegration } from "../mcp/mcpIntegration.js";

/**
 * Adaptador da Gorila (MCP em https://core.gorila.com.br/mcp).
 *
 * - A WebKey fica só no servidor (variável GORILA_WEBKEY); nunca vai para o navegador.
 * - O formato do cabeçalho de autenticação é configurável (GORILA_AUTH_HEADER / GORILA_AUTH_SCHEME)
 *   porque ainda não foi confirmado com a documentação da Gorila.
 * - Começa DESATIVADA (GORILA_ENABLED=false) até a credencial ser fornecida e testada em /admin.
 * - Nenhuma regra de negócio da Gorila foi inventada: o adaptador expõe as ferramentas que o
 *   próprio servidor MCP anuncia (tools/list) e as chama pelo nome (tools/call).
 */
export function createGorilaIntegration(cfg: Config, log?: Logger, fetchImpl?: typeof fetch) {
  return new McpIntegration({
    name: "gorila",
    url: cfg.GORILA_MCP_URL,
    enabled: cfg.GORILA_ENABLED,
    auth: cfg.GORILA_WEBKEY
      ? { type: "header", header: cfg.GORILA_AUTH_HEADER, scheme: cfg.GORILA_AUTH_SCHEME || undefined, secret: cfg.GORILA_WEBKEY }
      : null,
    timeoutMs: cfg.GORILA_TIMEOUT_MS,
    note: "Desativada até a WebKey ser configurada e testada (GORILA_ENABLED=true).",
    log,
    fetchImpl,
  });
}
