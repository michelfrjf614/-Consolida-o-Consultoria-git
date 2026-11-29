import pg from "pg";
import { migrate } from "../infrastructure/db/migrate.js";
import { poolConfig } from "../infrastructure/db/postgres.js";

/** Roda só as migrações (o servidor também as roda ao iniciar). Uso: npm run migrate */
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Defina DATABASE_URL.");
  process.exit(1);
}
const ssl = (process.env.DATABASE_SSL as "auto" | "require" | "disable" | undefined) ?? "auto";
const pool = new pg.Pool(poolConfig(url, ssl));
migrate(pool, (m) => console.log(m))
  .then((applied) => console.log(applied.length ? `${applied.length} migração(ões) aplicada(s).` : "Banco já está atualizado."))
  .catch((e) => {
    console.error((e as Error).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
