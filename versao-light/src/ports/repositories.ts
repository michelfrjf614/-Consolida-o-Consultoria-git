import type { AppVersion, AppVersionWithHtml, CaseRecord, KvEntry } from "../domain/models.js";

/**
 * Contratos de persistência. As regras de negócio conhecem só estas interfaces;
 * PostgreSQL, memória (testes) ou outro banco (ex.: Azure SQL) são adaptadores.
 */
export interface AppVersionRepository {
  insert(v: { label: string; filename: string; sha256: string; sizeBytes: number; html: string; uploadedBy: string }): Promise<AppVersion>;
  findBySha(sha256: string): Promise<AppVersion | null>;
  list(): Promise<AppVersion[]>;
  getActive(): Promise<AppVersionWithHtml | null>;
  getHtml(id: number): Promise<AppVersionWithHtml | null>;
  activate(id: number): Promise<AppVersion | null>;
}

export interface KvRepository {
  list(owner: string): Promise<KvEntry[]>;
  /** Grava várias chaves numa transação. value null = apagar. */
  applyBatch(owner: string, changes: { key: string; value: string | null }[]): Promise<{ written: number; deleted: number }>;
  count(owner: string): Promise<number>;
}

export interface CaseRepository {
  list(): Promise<CaseRecord[]>;
  get(id: string): Promise<CaseRecord | null>;
  /** Cria ou atualiza pelo número do caso (idempotente: reenviar não duplica). */
  upsert(c: { id: string; clientName: string; payload: Record<string, unknown>; user: string }): Promise<{ record: CaseRecord; created: boolean }>;
  delete(id: string): Promise<boolean>;
}

export interface AuditRepository {
  logAi(e: { user: string; model: string; status: string; latencyMs: number; inputTokens?: number; outputTokens?: number; error?: string }): Promise<void>;
  logIntegration(e: { integration: string; operation: string; status: string; latencyMs: number; error?: string }): Promise<void>;
}

export interface Database {
  appVersions: AppVersionRepository;
  kv: KvRepository;
  cases: CaseRepository;
  audit: AuditRepository;
  /** "postgres" | "memory" — mostrado na tela de administração. */
  kind: string;
  ping(): Promise<boolean>;
  close(): Promise<void>;
}
