import { readFile } from "node:fs/promises";
import path from "node:path";
import { invalid, notFound, unavailable } from "../domain/errors.js";
import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  MAX_KV_BATCH,
  exportChecksum,
  exportFileSchema,
  validateAppHtml,
  validateCasePayload,
  validateKvKey,
  validateKvValue,
  type AppVersion,
  type ExportFile,
} from "../domain/models.js";
import type { AiImage, AiJsonResult, AiProvider } from "../ports/ai.js";
import type { Database } from "../ports/repositories.js";

/* ------------------------------------------------------------------ *
 * Versões da página
 * ------------------------------------------------------------------ */
export class AppVersionService {
  constructor(private db: Database) {}

  /** Envia uma nova versão. Se já existir igual (mesmo SHA-256), reaproveita. */
  async upload(input: { html: string; filename: string; label?: string; user: string; activate: boolean }): Promise<{ version: AppVersion; duplicate: boolean }> {
    const { sha256, sizeBytes } = validateAppHtml(input.html);
    const filename = (input.filename || "pagina.html").replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 200);
    let version = await this.db.appVersions.findBySha(sha256);
    const duplicate = Boolean(version);
    if (!version) {
      version = await this.db.appVersions.insert({
        label: (input.label?.trim() || filename).slice(0, 200),
        filename,
        sha256,
        sizeBytes,
        html: input.html,
        uploadedBy: input.user,
      });
    }
    if (input.activate) version = (await this.db.appVersions.activate(version.id)) ?? version;
    return { version, duplicate };
  }

  list() {
    return this.db.appVersions.list();
  }
  getActive() {
    return this.db.appVersions.getActive();
  }
  async get(id: number) {
    const v = await this.db.appVersions.getHtml(id);
    if (!v) throw notFound("Versão não encontrada.");
    return v;
  }
  async activate(id: number) {
    const v = await this.db.appVersions.activate(id);
    if (!v) throw notFound("Versão não encontrada.");
    return v;
  }

  /** Na primeira subida, importa app-html/app.html se o banco ainda não tiver página. */
  async seedFromFile(filePath: string, log: (m: string) => void): Promise<AppVersion | null> {
    if (await this.db.appVersions.getActive()) return null;
    let html: string;
    try {
      html = await readFile(filePath, "utf8");
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (code === "EACCES") log(`sem permissão para ler ${filePath} — rode "chmod 644" no arquivo, ou envie a página pela tela /admin`);
      else if (code === "ENOENT") log(`nenhuma página ativa e ${filePath} não existe — envie a página pela tela /admin`);
      else log(`não foi possível ler ${filePath} (${code ?? (e as Error).message}) — envie a página pela tela /admin`);
      return null;
    }
    const { version } = await this.upload({ html, filename: path.basename(filePath), label: "Importada na inicialização", user: "sistema", activate: true });
    log(`página importada de ${filePath} (versão ${version.id})`);
    return version;
  }
}

/* ------------------------------------------------------------------ *
 * Dados da página (antes no localStorage do navegador)
 * ------------------------------------------------------------------ */
export class KvService {
  constructor(private db: Database) {}
  async snapshot(owner: string): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const e of await this.db.kv.list(owner)) out[e.key] = e.value;
    return out;
  }
  async apply(owner: string, changes: unknown) {
    if (!Array.isArray(changes)) throw invalid("Formato inválido: esperado uma lista de alterações.");
    if (changes.length > MAX_KV_BATCH) throw invalid(`No máximo ${MAX_KV_BATCH} alterações por vez.`);
    const clean = changes.map((c) => {
      const o = c as { key?: unknown; value?: unknown };
      const key = validateKvKey(o.key);
      return { key, value: o.value === null ? null : validateKvValue(o.value) };
    });
    // Se a mesma chave aparece duas vezes, vale a última.
    const last = new Map(clean.map((c) => [c.key, c]));
    return this.db.kv.applyBatch(owner, [...last.values()]);
  }
}

/* ------------------------------------------------------------------ *
 * Casos enviados do Consultor para o Consolidador
 * ------------------------------------------------------------------ */
export class CaseService {
  constructor(private db: Database) {}
  async save(payload: unknown, user: string) {
    const c = validateCasePayload(payload);
    return this.db.cases.upsert({ ...c, user });
  }
  list() {
    return this.db.cases.list();
  }
  async remove(id: string) {
    if (!(await this.db.cases.delete(id))) throw notFound("Caso não encontrado.");
  }
}

/* ------------------------------------------------------------------ *
 * Exportar / importar (migração de dados entre servidores e aparelhos)
 * ------------------------------------------------------------------ */
export class DataTransferService {
  constructor(private db: Database) {}

  async export(owner: string): Promise<ExportFile> {
    const kv = (await this.db.kv.list(owner)).map((e) => ({ key: e.key, value: e.value, updatedAt: e.updatedAt.toISOString() }));
    const cases = (await this.db.cases.list()).map((c) => ({ id: c.id, payload: c.payload, updatedAt: c.updatedAt.toISOString() }));
    const base = { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: new Date().toISOString(), owner, kv, cases } as const;
    return { ...base, checksum: exportChecksum(base) };
  }

  /**
   * Importação idempotente: chaves e casos são gravados por chave/número,
   * então importar o mesmo arquivo duas vezes não duplica nada. Nada é apagado.
   * dryRun = só conta o que mudaria.
   */
  async import(owner: string, file: unknown, user: string, dryRun: boolean) {
    const parsed = exportFileSchema.safeParse(file);
    if (!parsed.success) throw invalid("Arquivo de exportação inválido.", parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`));
    const f = parsed.data;
    if (exportChecksum(f) !== f.checksum) throw invalid("O arquivo foi alterado ou está corrompido (checksum não confere).");

    const currentKv = new Map((await this.db.kv.list(owner)).map((e) => [e.key, e.value]));
    const kvChanges = f.kv.filter((e) => currentKv.get(e.key) !== e.value);
    const kvNew = kvChanges.filter((e) => !currentKv.has(e.key)).length;
    const existingCases = new Map((await this.db.cases.list()).map((c) => [c.id, JSON.stringify(c.payload)]));
    const caseChanges = f.cases.filter((c) => existingCases.get(c.id) !== JSON.stringify(c.payload));
    const casesNew = caseChanges.filter((c) => !existingCases.has(c.id)).length;

    const report = {
      dryRun,
      kv: { total: f.kv.length, new: kvNew, updated: kvChanges.length - kvNew, unchanged: f.kv.length - kvChanges.length },
      cases: { total: f.cases.length, new: casesNew, updated: caseChanges.length - casesNew, unchanged: f.cases.length - caseChanges.length },
    };
    if (dryRun) return report;

    for (let i = 0; i < kvChanges.length; i += MAX_KV_BATCH) {
      const chunk = kvChanges.slice(i, i + MAX_KV_BATCH).map((e) => ({ key: validateKvKey(e.key), value: validateKvValue(e.value) }));
      await this.db.kv.applyBatch(owner, chunk);
    }
    for (const c of caseChanges) {
      const v = validateCasePayload(c.payload);
      await this.db.cases.upsert({ ...v, user });
    }
    return report;
  }
}

/* ------------------------------------------------------------------ *
 * IA (o equivalente do window.claude.use("sample") da página)
 * ------------------------------------------------------------------ */
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const MAX_PROMPT_CHARS = 400_000;

export class AiService {
  constructor(
    private provider: AiProvider,
    private db: Database,
  ) {}

  status() {
    return { enabled: this.provider.enabled, provider: this.provider.name, model: this.provider.model, maxImages: this.provider.maxImages };
  }

  async json(user: string, body: unknown): Promise<AiJsonResult> {
    if (!this.provider.enabled) throw unavailable("A IA não está configurada neste servidor.");
    const b = (body ?? {}) as { prompt?: unknown; images?: unknown; tier?: unknown };
    if (typeof b.prompt !== "string" || !b.prompt.trim()) throw invalid("Prompt vazio.");
    if (b.prompt.length > MAX_PROMPT_CHARS) throw invalid("Prompt longo demais.");
    const rawImages = Array.isArray(b.images) ? b.images : [];
    if (rawImages.length > this.provider.maxImages) throw invalid(`No máximo ${this.provider.maxImages} imagens por chamada.`);
    const images: AiImage[] = rawImages.map((i) => {
      const o = i as { type?: unknown; data?: unknown };
      if (typeof o.type !== "string" || !ALLOWED_IMAGE_TYPES.has(o.type)) throw invalid("Tipo de imagem não suportado (use JPEG, PNG, GIF ou WebP).");
      if (typeof o.data !== "string" || !/^[A-Za-z0-9+/]+=*$/.test(o.data)) throw invalid("Imagem em formato inválido.");
      return { mediaType: o.type as AiImage["mediaType"], dataBase64: o.data };
    });
    const tier = typeof b.tier === "string" ? b.tier : "default";

    const t0 = performance.now();
    try {
      const r = await this.provider.json({ prompt: b.prompt, images, tier });
      await this.db.audit
        .logAi({ user, model: r.model, status: "ok", latencyMs: performance.now() - t0, inputTokens: r.inputTokens, outputTokens: r.outputTokens })
        .catch(() => {});
      return r;
    } catch (e) {
      await this.db.audit
        .logAi({ user, model: this.provider.model, status: "error", latencyMs: performance.now() - t0, error: (e as Error).message })
        .catch(() => {});
      throw e;
    }
  }
}
