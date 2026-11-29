import { createHash } from "node:crypto";
import { z } from "zod";
import { invalid, tooLarge } from "./errors.js";

/* ------------------------------------------------------------------ *
 * Versões da página (o HTML da aplicação)
 * ------------------------------------------------------------------ */
export interface AppVersion {
  id: number;
  label: string;
  filename: string;
  sha256: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: Date;
  isActive: boolean;
}
export interface AppVersionWithHtml extends AppVersion {
  html: string;
}

export const MAX_HTML_BYTES = 60 * 1024 * 1024;

export function validateAppHtml(html: string): { sha256: string; sizeBytes: number } {
  const sizeBytes = Buffer.byteLength(html, "utf8");
  if (sizeBytes === 0) throw invalid("O arquivo está vazio.");
  if (sizeBytes > MAX_HTML_BYTES) throw tooLarge(`A página tem ${(sizeBytes / 1048576).toFixed(1)} MB; o limite é 60 MB.`);
  const head = html.slice(0, 4096).toLowerCase();
  if (!head.includes("<html") && !head.includes("<!doctype html")) {
    throw invalid("O arquivo não parece ser uma página HTML.");
  }
  return { sha256: createHash("sha256").update(html, "utf8").digest("hex"), sizeBytes };
}

/* ------------------------------------------------------------------ *
 * Dados que a página guardava no navegador (localStorage)
 * ------------------------------------------------------------------ */
export interface KvEntry {
  key: string;
  value: string;
  version: number;
  updatedAt: Date;
}
export const MAX_KV_KEY = 512;
export const MAX_KV_VALUE_BYTES = 5 * 1024 * 1024;
export const MAX_KV_BATCH = 500;

export function validateKvKey(key: unknown): string {
  if (typeof key !== "string" || key.length === 0) throw invalid("Chave vazia.");
  if (key.length > MAX_KV_KEY) throw invalid("Chave longa demais.");
  if (key.startsWith("__bridge")) throw invalid("Chave reservada.");
  return key;
}
export function validateKvValue(value: unknown): string {
  if (typeof value !== "string") throw invalid("O valor precisa ser texto.");
  if (Buffer.byteLength(value, "utf8") > MAX_KV_VALUE_BYTES) throw tooLarge("Valor maior que 5 MB.");
  return value;
}

/* ------------------------------------------------------------------ *
 * Casos enviados do Consultor para o Consolidador (mensagem "c1-case")
 * ------------------------------------------------------------------ */
export interface CaseRecord {
  id: string;
  clientName: string;
  payload: Record<string, unknown>;
  version: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}
export const MAX_CASE_BYTES = 4 * 1024 * 1024;

export const casePayloadSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, "Número do caso inválido"),
    cli: z.string().max(300).optional(),
  })
  .passthrough();

export function validateCasePayload(payload: unknown): { id: string; clientName: string; payload: Record<string, unknown> } {
  const r = casePayloadSchema.safeParse(payload);
  if (!r.success) throw invalid("Caso inválido.", r.error.issues.map((i) => i.message));
  const size = Buffer.byteLength(JSON.stringify(r.data), "utf8");
  if (size > MAX_CASE_BYTES) throw tooLarge("Caso maior que 4 MB.");
  return { id: r.data.id, clientName: r.data.cli ?? "", payload: r.data as Record<string, unknown> };
}

/* ------------------------------------------------------------------ *
 * Exportação / importação (migração entre servidores e aparelhos)
 * ------------------------------------------------------------------ */
export const EXPORT_FORMAT = "consolidacao-export";
export const EXPORT_VERSION = 1;

export const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(EXPORT_VERSION),
  exportedAt: z.string(),
  owner: z.string(),
  kv: z.array(z.object({ key: z.string(), value: z.string(), updatedAt: z.string().optional() })),
  cases: z.array(z.object({ id: z.string(), payload: z.record(z.string(), z.unknown()), updatedAt: z.string().optional() })),
  checksum: z.string(),
});
export type ExportFile = z.infer<typeof exportFileSchema>;

export function exportChecksum(f: Omit<ExportFile, "checksum">): string {
  const body = JSON.stringify({ kv: f.kv, cases: f.cases });
  return createHash("sha256").update(body, "utf8").digest("hex");
}

/* ------------------------------------------------------------------ *
 * Usuários e perfis
 * ------------------------------------------------------------------ */
export type Role = "admin" | "user";
export interface SessionUser {
  username: string;
  role: Role;
}
