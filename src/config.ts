import { z } from "zod";

/**
 * Toda a configuração vem de variáveis de ambiente (12-factor).
 * Nenhum segredo fica no código nem na página HTML.
 */
const bool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? def : ["1", "true", "yes", "sim", "on"].includes(v.toLowerCase())));

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default("0.0.0.0"),
  PUBLIC_URL: z.string().optional(),

  DATABASE_URL: z.string().optional(),
  DATABASE_SSL: z.enum(["auto", "require", "disable"]).default("auto"),

  APP_HTML_PATH: z.string().default("app-html/app.html"),

  SESSION_SECRET: z.string().optional(),
  SESSION_TTL_HOURS: z.coerce.number().positive().default(12),
  ADMIN_USER: z.string().default("admin"),
  ADMIN_PASSWORD: z.string().optional(),
  /** Usuários extras: "nome:senha:perfil,nome2:senha2:perfil" (perfil = admin | user). */
  AUTH_USERS: z.string().optional(),

  AI_ENABLED: bool(true),
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL: z.string().default("claude-opus-5-5"),
  AI_EFFORT: z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
  AI_MAX_TOKENS: z.coerce.number().int().positive().default(32000),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(120000),
  AI_MAX_IMAGES: z.coerce.number().int().positive().default(20),

  GORILA_ENABLED: bool(false),
  GORILA_MCP_URL: z.string().default("https://core.gorila.com.br/mcp"),
  GORILA_WEBKEY: z.string().optional(),
  /** Como a WebKey vai na requisição. Confirmar com a documentação da Gorila. */
  GORILA_AUTH_HEADER: z.string().default("Authorization"),
  GORILA_AUTH_SCHEME: z.string().default("Bearer"),
  GORILA_TIMEOUT_MS: z.coerce.number().int().positive().default(20000),

  /** Integrações REST genéricas, em JSON. Veja docs/integrations.md. */
  EXTRA_INTEGRATIONS: z.string().optional(),

  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export type Config = z.infer<typeof schema> & { sessionSecret: string; insecureDefaults: string[] };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuração inválida: ${msg}`);
  }
  const c = parsed.data;
  const insecureDefaults: string[] = [];
  const prod = c.NODE_ENV === "production";

  let sessionSecret = c.SESSION_SECRET ?? "";
  if (sessionSecret.length < 32) {
    if (prod) throw new Error("SESSION_SECRET é obrigatório em produção e precisa ter pelo menos 32 caracteres.");
    sessionSecret = "dev-only-session-secret-change-me-0123456789";
    insecureDefaults.push("SESSION_SECRET");
  }
  let adminPassword = c.ADMIN_PASSWORD;
  if (!adminPassword) {
    if (prod) throw new Error("ADMIN_PASSWORD é obrigatório em produção.");
    adminPassword = "admin";
    insecureDefaults.push("ADMIN_PASSWORD");
  }
  if (prod && adminPassword.length < 10) {
    throw new Error("ADMIN_PASSWORD precisa ter pelo menos 10 caracteres em produção.");
  }
  if (prod && !c.DATABASE_URL) {
    throw new Error("DATABASE_URL é obrigatório em produção (sem banco, nada seria salvo).");
  }
  return { ...c, ADMIN_PASSWORD: adminPassword, sessionSecret, insecureDefaults };
}
