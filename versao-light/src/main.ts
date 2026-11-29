import { buildApp } from "./app.js";
import { createDeps } from "./compose.js";
import { loadConfig } from "./config.js";

const log = (m: string) => console.log(`[app] ${m}`);

async function main() {
  const config = loadConfig();
  for (const k of config.insecureDefaults) log(`AVISO: ${k} não definido — usando valor de desenvolvimento. Não use assim em produção.`);
  const deps = await createDeps(config, log);
  const app = await buildApp(deps);

  const shutdown = async (sig: string) => {
    log(`recebido ${sig}, encerrando…`);
    await app.close().catch(() => {});
    await deps.db.close().catch(() => {});
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));

  await app.listen({ port: config.PORT, host: config.HOST });
  log(`pronto em http://localhost:${config.PORT}  (banco: ${deps.db.kind}, IA: ${deps.ai.enabled ? deps.ai.model : "desativada"})`);
}

main().catch((e) => {
  console.error(`[app] falha ao iniciar: ${(e as Error).message}`);
  process.exit(1);
});
