import pg from "pg";
import { AppVersionService } from "./application/services.js";
import { EnvUsersProvider } from "./auth/auth.js";
import type { Config } from "./config.js";
import { migrate } from "./infrastructure/db/migrate.js";
import { createPostgresDatabase, poolConfig } from "./infrastructure/db/postgres.js";
import { createMemoryDatabase } from "./infrastructure/memory/memory.js";
import { AnthropicProvider, DisabledAiProvider } from "./integrations/ai/anthropic.js";
import { createGorilaIntegration } from "./integrations/gorila/gorila.js";
import type { Logger } from "./integrations/http/resilient.js";
import { IntegrationRegistry } from "./integrations/registry.js";
import { RestIntegration, parseRestConfigs } from "./integrations/rest/restIntegration.js";
import type { AppDeps } from "./app.js";
import type { Database } from "./ports/repositories.js";

/**
 * Raiz de composição: o ÚNICO lugar que escolhe as implementações concretas.
 * Trocar PostgreSQL por outro banco, ou a IA por outro provedor, é mudar só aqui.
 */
export async function createDatabase(config: Config, log: (m: string) => void): Promise<Database> {
  if (!config.DATABASE_URL) {
    log("AVISO: DATABASE_URL não definido — usando banco em memória (os dados somem ao reiniciar).");
    return createMemoryDatabase();
  }
  const pool = new pg.Pool(poolConfig(config.DATABASE_URL, config.DATABASE_SSL));
  pool.on("error", (e) => log(`erro no pool do banco: ${e.message}`));
  await migrate(pool, log);
  return createPostgresDatabase(pool);
}

export async function createDeps(config: Config, log: (m: string) => void, env: NodeJS.ProcessEnv = process.env): Promise<AppDeps> {
  const db = await createDatabase(config, log);
  const integrationLog: Logger = (e) => {
    db.audit.logIntegration(e).catch(() => {});
  };
  const integrations = new IntegrationRegistry().register(createGorilaIntegration(config, integrationLog));
  for (const rc of parseRestConfigs(config.EXTRA_INTEGRATIONS)) integrations.register(new RestIntegration(rc, env, integrationLog));

  const ai = config.AI_ENABLED && config.ANTHROPIC_API_KEY ? new AnthropicProvider(config) : new DisabledAiProvider();
  if (!ai.enabled) log("IA desativada (ANTHROPIC_API_KEY não definido). A página funciona, mas sem leitura de PDF por IA.");

  await new AppVersionService(db).seedFromFile(config.APP_HTML_PATH, log);
  return { config, db, auth: new EnvUsersProvider(config.ADMIN_USER, config.ADMIN_PASSWORD!, config.AUTH_USERS), ai, integrations };
}
