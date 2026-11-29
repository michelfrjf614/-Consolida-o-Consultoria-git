import pg from "pg";
import type { AppVersion, AppVersionWithHtml, CaseRecord, KvEntry } from "../../domain/models.js";
import type { AppVersionRepository, AuditRepository, CaseRepository, Database, KvRepository } from "../../ports/repositories.js";

type Row = Record<string, unknown>;

export function poolConfig(url: string, sslMode: "auto" | "require" | "disable"): pg.PoolConfig {
  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return "";
    }
  })();
  const local = ["localhost", "127.0.0.1", "::1", "postgres", "db", ""].includes(host) || host.endsWith(".internal");
  let ssl: pg.PoolConfig["ssl"];
  if (sslMode === "disable") ssl = false;
  else if (sslMode === "require") ssl = { rejectUnauthorized: false };
  else if (/[?&]sslmode=/.test(url)) ssl = undefined; // a própria URL decide (ex.: Neon)
  else ssl = local ? false : { rejectUnauthorized: false }; // Heroku/Render externos usam certificado próprio
  return { connectionString: url, ssl, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000 };
}

const toVersion = (r: Row): AppVersion => ({
  id: Number(r.id),
  label: String(r.label),
  filename: String(r.filename),
  sha256: String(r.sha256).trim(),
  sizeBytes: Number(r.size_bytes),
  uploadedBy: String(r.uploaded_by),
  uploadedAt: r.uploaded_at as Date,
  isActive: Boolean(r.is_active),
});
const VERSION_COLS = "id, label, filename, sha256, size_bytes, uploaded_by, uploaded_at, is_active";

class PgAppVersions implements AppVersionRepository {
  constructor(private pool: pg.Pool) {}
  async insert(v: { label: string; filename: string; sha256: string; sizeBytes: number; html: string; uploadedBy: string }) {
    const r = await this.pool.query(
      `INSERT INTO app_versions (label, filename, sha256, size_bytes, html, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${VERSION_COLS}`,
      [v.label, v.filename, v.sha256, v.sizeBytes, v.html, v.uploadedBy],
    );
    return toVersion(r.rows[0]!);
  }
  async findBySha(sha: string) {
    const r = await this.pool.query(`SELECT ${VERSION_COLS} FROM app_versions WHERE sha256 = $1`, [sha]);
    return r.rows[0] ? toVersion(r.rows[0]) : null;
  }
  async list() {
    const r = await this.pool.query(`SELECT ${VERSION_COLS} FROM app_versions ORDER BY uploaded_at DESC, id DESC`);
    return r.rows.map(toVersion);
  }
  async getActive(): Promise<AppVersionWithHtml | null> {
    const r = await this.pool.query(`SELECT ${VERSION_COLS}, html FROM app_versions WHERE is_active LIMIT 1`);
    return r.rows[0] ? { ...toVersion(r.rows[0]), html: String(r.rows[0].html) } : null;
  }
  async getHtml(id: number): Promise<AppVersionWithHtml | null> {
    const r = await this.pool.query(`SELECT ${VERSION_COLS}, html FROM app_versions WHERE id = $1`, [id]);
    return r.rows[0] ? { ...toVersion(r.rows[0]), html: String(r.rows[0].html) } : null;
  }
  async activate(id: number) {
    const c = await this.pool.connect();
    try {
      await c.query("BEGIN");
      const exists = await c.query("SELECT 1 FROM app_versions WHERE id = $1 FOR UPDATE", [id]);
      if (!exists.rowCount) {
        await c.query("ROLLBACK");
        return null;
      }
      await c.query("UPDATE app_versions SET is_active = false WHERE is_active");
      const r = await c.query(`UPDATE app_versions SET is_active = true WHERE id = $1 RETURNING ${VERSION_COLS}`, [id]);
      await c.query("COMMIT");
      return toVersion(r.rows[0]!);
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  }
}

class PgKv implements KvRepository {
  constructor(private pool: pg.Pool) {}
  async list(owner: string): Promise<KvEntry[]> {
    const r = await this.pool.query("SELECT key, value, version, updated_at FROM kv_entries WHERE owner = $1 ORDER BY key", [owner]);
    return r.rows.map((x: Row) => ({ key: String(x.key), value: String(x.value), version: Number(x.version), updatedAt: x.updated_at as Date }));
  }
  async count(owner: string) {
    const r = await this.pool.query("SELECT count(*)::int AS n FROM kv_entries WHERE owner = $1", [owner]);
    return Number(r.rows[0]?.n ?? 0);
  }
  async applyBatch(owner: string, changes: { key: string; value: string | null }[]) {
    const c = await this.pool.connect();
    let written = 0;
    let deleted = 0;
    try {
      await c.query("BEGIN");
      for (const ch of changes) {
        if (ch.value === null) {
          const r = await c.query("DELETE FROM kv_entries WHERE owner = $1 AND key = $2", [owner, ch.key]);
          deleted += r.rowCount ?? 0;
        } else {
          await c.query(
            `INSERT INTO kv_entries (owner, key, value) VALUES ($1,$2,$3)
             ON CONFLICT (owner, key) DO UPDATE
               SET value = EXCLUDED.value, version = kv_entries.version + 1, updated_at = now()
               WHERE kv_entries.value IS DISTINCT FROM EXCLUDED.value`,
            [owner, ch.key, ch.value],
          );
          written++;
        }
      }
      await c.query("COMMIT");
    } catch (e) {
      await c.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
    return { written, deleted };
  }
}

const toCase = (r: Row): CaseRecord => ({
  id: String(r.id),
  clientName: String(r.client_name),
  payload: r.payload as Record<string, unknown>,
  version: Number(r.version),
  createdBy: String(r.created_by),
  createdAt: r.created_at as Date,
  updatedAt: r.updated_at as Date,
});

class PgCases implements CaseRepository {
  constructor(private pool: pg.Pool) {}
  async list() {
    const r = await this.pool.query("SELECT * FROM cases ORDER BY created_at, id");
    return r.rows.map(toCase);
  }
  async get(id: string) {
    const r = await this.pool.query("SELECT * FROM cases WHERE id = $1", [id]);
    return r.rows[0] ? toCase(r.rows[0]) : null;
  }
  async upsert(c: { id: string; clientName: string; payload: Record<string, unknown>; user: string }) {
    const r = await this.pool.query(
      `INSERT INTO cases (id, client_name, payload, created_by) VALUES ($1,$2,$3,$4)
       ON CONFLICT (id) DO UPDATE
         SET client_name = EXCLUDED.client_name, payload = EXCLUDED.payload,
             version = cases.version + 1, updated_at = now()
       RETURNING *, (xmax = 0) AS inserted`,
      [c.id, c.clientName, JSON.stringify(c.payload), c.user],
    );
    const row = r.rows[0]!;
    return { record: toCase(row), created: Boolean(row.inserted) };
  }
  async delete(id: string) {
    const r = await this.pool.query("DELETE FROM cases WHERE id = $1", [id]);
    return (r.rowCount ?? 0) > 0;
  }
}

class PgAudit implements AuditRepository {
  constructor(private pool: pg.Pool) {}
  async logAi(e: { user: string; model: string; status: string; latencyMs: number; inputTokens?: number; outputTokens?: number; error?: string }) {
    await this.pool.query(
      "INSERT INTO ai_requests (username, model, status, latency_ms, input_tokens, output_tokens, error) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [e.user, e.model, e.status, Math.round(e.latencyMs), e.inputTokens ?? null, e.outputTokens ?? null, e.error?.slice(0, 1000) ?? null],
    );
  }
  async logIntegration(e: { integration: string; operation: string; status: string; latencyMs: number; error?: string }) {
    await this.pool.query(
      "INSERT INTO integration_logs (integration, operation, status, latency_ms, error) VALUES ($1,$2,$3,$4,$5)",
      [e.integration, e.operation, e.status, Math.round(e.latencyMs), e.error?.slice(0, 1000) ?? null],
    );
  }
}

export function createPostgresDatabase(pool: pg.Pool): Database {
  return {
    kind: "postgres",
    appVersions: new PgAppVersions(pool),
    kv: new PgKv(pool),
    cases: new PgCases(pool),
    audit: new PgAudit(pool),
    async ping() {
      try {
        await pool.query("SELECT 1");
        return true;
      } catch {
        return false;
      }
    },
    close: () => pool.end(),
  };
}
