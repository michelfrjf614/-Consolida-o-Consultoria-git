import { describe, expect, it } from "vitest";
import { AiService, AppVersionService, CaseService, DataTransferService, KvService } from "../../src/application/services.js";
import { DomainError } from "../../src/domain/errors.js";
import { validateAppHtml, validateCasePayload } from "../../src/domain/models.js";
import { createMemoryDatabase } from "../../src/infrastructure/memory/memory.js";
import { injectBridge, safeJson } from "../../src/infrastructure/html/inject.js";
import type { AiProvider } from "../../src/ports/ai.js";

const html = (s = "") => `<!doctype html><html><head><title>t</title></head><body>${s}</body></html>`;

describe("domínio", () => {
  it("aceita HTML e calcula SHA-256", () => {
    const r = validateAppHtml(html());
    expect(r.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(r.sizeBytes).toBeGreaterThan(0);
  });
  it("recusa arquivo que não é HTML", () => {
    expect(() => validateAppHtml("{\"a\":1}")).toThrow(DomainError);
    expect(() => validateAppHtml("")).toThrow(/vazio/);
  });
  it("valida o número do caso", () => {
    expect(validateCasePayload({ id: "C1-2432", cli: "X", extra: 1 }).payload.extra).toBe(1);
    expect(() => validateCasePayload({ id: "../etc" })).toThrow(DomainError);
    expect(() => validateCasePayload({ cli: "sem id" })).toThrow(DomainError);
  });
});

describe("injeção do bridge", () => {
  const boot = { user: { username: "a", role: "admin" }, kv: {}, cases: [], features: { ai: false, aiMaxImages: 0 }, version: { id: 1, label: "v" } };
  it("insere logo depois do primeiro <head>", () => {
    const out = injectBridge(html(), boot);
    expect(out.indexOf("__APP_BOOT__")).toBeLessThan(out.indexOf("<title>"));
    expect(out).toContain('<script src="/runtime/bridge.js"></script>');
  });
  it("funciona sem <head>", () => {
    expect(injectBridge("<!doctype html><p>x</p>", boot).startsWith("<!doctype html><script>")).toBe(true);
  });
  it("não deixa conteúdo salvo fechar a tag <script>", () => {
    const s = safeJson({ v: "</script><script>alert(1)</script> " });
    expect(s).not.toContain("</script>");
    expect(s).not.toContain(" ");
    expect(JSON.parse(s)).toEqual({ v: "</script><script>alert(1)</script> " });
  });
});

describe("serviços (banco em memória)", () => {
  it("versões: envio, duplicata e ativação", async () => {
    const db = createMemoryDatabase();
    const s = new AppVersionService(db);
    const a = await s.upload({ html: html("a"), filename: "a.html", user: "u", activate: true });
    const b = await s.upload({ html: html("b"), filename: "b.html", user: "u", activate: true });
    expect((await s.getActive())?.id).toBe(b.version.id);
    const again = await s.upload({ html: html("a"), filename: "a.html", user: "u", activate: true });
    expect(again.duplicate).toBe(true);
    expect((await s.getActive())?.id).toBe(a.version.id);
    expect((await s.list()).length).toBe(2);
  });

  it("dados da página: grava, atualiza e apaga em lote; a última alteração da chave vale", async () => {
    const db = createMemoryDatabase();
    const kv = new KvService(db);
    await kv.apply("u", [{ key: "a", value: "1" }, { key: "b", value: "2" }, { key: "a", value: "3" }]);
    expect(await kv.snapshot("u")).toEqual({ a: "3", b: "2" });
    await kv.apply("u", [{ key: "b", value: null }]);
    expect(await kv.snapshot("u")).toEqual({ a: "3" });
    expect(await kv.snapshot("outro")).toEqual({});
    await expect(kv.apply("u", [{ key: "__bridge_x", value: "1" }])).rejects.toThrow(/reservada/);
    await expect(kv.apply("u", "nao-lista")).rejects.toThrow(DomainError);
  });

  it("casos: reenviar o mesmo número atualiza em vez de duplicar", async () => {
    const db = createMemoryDatabase();
    const c = new CaseService(db);
    expect((await c.save({ id: "C1-1", cli: "A" }, "u")).created).toBe(true);
    const r = await c.save({ id: "C1-1", cli: "A2" }, "u");
    expect(r.created).toBe(false);
    expect(r.record.version).toBe(2);
    expect((await c.list()).length).toBe(1);
  });

  it("exportar → importar em outro servidor é idempotente e detecta arquivo alterado", async () => {
    const origem = createMemoryDatabase();
    await new KvService(origem).apply("u", [{ key: "libCustom", value: "[1]" }]);
    await new CaseService(origem).save({ id: "C1-7", cli: "Z" }, "u");
    const file = await new DataTransferService(origem).export("u");

    const destino = createMemoryDatabase();
    const t = new DataTransferService(destino);
    const dry = await t.import("u", file, "u", true);
    expect(dry.kv.new).toBe(1);
    expect(await new KvService(destino).snapshot("u")).toEqual({}); // dry-run não grava
    const r1 = await t.import("u", file, "u", false);
    expect(r1.cases.new).toBe(1);
    const r2 = await t.import("u", file, "u", false);
    expect(r2.kv.unchanged).toBe(1);
    expect(r2.cases.unchanged).toBe(1);
    expect((await destino.cases.list()).length).toBe(1);

    const adulterado = { ...file, kv: [{ key: "libCustom", value: "[999]" }] };
    await expect(t.import("u", adulterado, "u", false)).rejects.toThrow(/checksum/);
  });

  it("IA: recusa sem provedor, valida imagens e registra uso", async () => {
    const db = createMemoryDatabase();
    const off: AiProvider = { name: "x", enabled: false, model: "-", maxImages: 0, json: async () => ({ value: null, model: "-" }) };
    await expect(new AiService(off, db).json("u", { prompt: "oi" })).rejects.toMatchObject({ code: "unavailable" });

    const calls: unknown[] = [];
    const on: AiProvider = {
      name: "fake", enabled: true, model: "m", maxImages: 2,
      json: async (r) => { calls.push(r); return { value: { ok: true }, model: "m" }; },
    };
    const svc = new AiService(on, db);
    await expect(svc.json("u", { prompt: "" })).rejects.toThrow(/vazio/);
    await expect(svc.json("u", { prompt: "x", images: [{ type: "image/tiff", data: "AAAA" }] })).rejects.toThrow(/Tipo/);
    await expect(svc.json("u", { prompt: "x", images: [1, 2, 3] })).rejects.toThrow(/No máximo/);
    const r = await svc.json("u", { prompt: "x", images: [{ type: "image/png", data: "iVBORw0KGgo=" }] });
    expect(r.value).toEqual({ ok: true });
    expect(calls).toHaveLength(1);
  });
});
