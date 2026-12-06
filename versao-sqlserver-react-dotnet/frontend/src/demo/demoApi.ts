/*
 * MODO DEMONSTRAÇÃO (build com VITE_DEMO=1, usado na Vercel).
 *
 * Substitui a API .NET por uma implementação que roda inteira no navegador, para que todas as
 * telas funcionem sem servidor e sem banco de dados:
 *   - casos, versões e sessão ficam no localStorage / IndexedDB DESTE navegador;
 *   - a página HTML (V6) é enviada pelo próprio usuário e guardada só no navegador dele
 *     (nenhum dado de cliente é publicado no servidor);
 *   - mesmo contrato de rotas e o mesmo formato de exportação das versões com servidor, então um
 *     arquivo exportado aqui pode ser importado na versão SQL Server ou na light (e vice-versa).
 * O login é só ilustrativo: qualquer usuário e senha entram, como administrador.
 */

export const DEMO = import.meta.env.VITE_DEMO === "1";

const K = { user: "demo:user", cases: "demo:cases", versions: "demo:versions" };
const IDB = { name: "consolidacao-demo", store: "pages" };

type Json = Record<string, unknown>;
interface DemoCase {
  id: string;
  clientName: string;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  payload: Json;
}
interface DemoVersion {
  id: number;
  label: string;
  filename: string;
  sha256: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  isActive: boolean;
}

/* ---------------- armazenamento ---------------- */
const read = <T>(k: string, def: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : def;
  } catch {
    return def;
  }
};
const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(IDB.name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(IDB.store);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbPut(id: number, html: string) {
  const db = await idb();
  await new Promise<void>((res, rej) => {
    const t = db.transaction(IDB.store, "readwrite");
    t.objectStore(IDB.store).put(html, id);
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
  });
}
export async function demoPageHtml(id: number): Promise<string | null> {
  const db = await idb();
  return new Promise((res, rej) => {
    const r = db.transaction(IDB.store).objectStore(IDB.store).get(id);
    r.onsuccess = () => res((r.result as string | undefined) ?? null);
    r.onerror = () => rej(r.error);
  });
}
export const demoActiveVersion = () => read<DemoVersion[]>(K.versions, []).find((v) => v.isActive) ?? null;

/** Chaves que pertencem à página (o que ela guardava no localStorage), sem as do modo demo. */
function pageKv(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && !k.startsWith("demo:") && !k.startsWith("__bridge")) out[k] = localStorage.getItem(k) ?? "";
  }
  return out;
}

async function sha256(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** Igual ao exportChecksum das versões com servidor: SHA-256 de JSON.stringify({kv, cases}). */
const checksum = (kv: unknown[], cases: unknown[]) => sha256(JSON.stringify({ kv, cases }));

/* ---------------- respostas ---------------- */
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const err = (status: number, code: string, message: string, details?: unknown) => json(status, { code, message, details });
const now = () => new Date().toISOString();
const user = () => read<{ username: string; role: string } | null>(K.user, null);
const summary = (c: DemoCase) => ({ id: c.id, clientName: c.clientName, version: c.version, createdBy: c.createdBy, createdAt: c.createdAt, updatedAt: c.updatedAt });

export function saveDemoCase(payload: Json, by: string) {
  const id = String(payload.id ?? "");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(id)) return { ok: false as const };
  const cases = read<Record<string, DemoCase>>(K.cases, {});
  const prev = cases[id];
  const t = now();
  cases[id] = prev
    ? { ...prev, clientName: String(payload.cli ?? ""), payload, version: prev.version + 1, updatedAt: t }
    : { id, clientName: String(payload.cli ?? ""), payload, version: 1, createdBy: by, createdAt: t, updatedAt: t };
  write(K.cases, cases);
  return { ok: true as const, created: !prev, record: cases[id]! };
}
export const demoCases = () => Object.values(read<Record<string, DemoCase>>(K.cases, {})).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

async function handle(method: string, path: string, query: URLSearchParams, body: string | null): Promise<Response> {
  const parse = () => {
    try {
      return body ? (JSON.parse(body) as Json) : {};
    } catch {
      return null;
    }
  };

  if (path === "/healthz") return json(200, { ok: true, db: "browser" });
  if (path === "/api/auth/login" && method === "POST") {
    const b = parse();
    const u = String(b?.username ?? "").trim();
    if (!u || !String(b?.password ?? "")) return err(401, "invalid_credentials", "Informe um usuário e uma senha (no modo demonstração, qualquer um serve).");
    write(K.user, { username: u, role: "admin" });
    return json(200, { user: user() });
  }
  if (path === "/api/auth/logout") {
    localStorage.removeItem(K.user);
    return json(200, { ok: true });
  }
  const u = user();
  if (!u) return err(401, "unauthorized", "Faça login.");
  if (path === "/api/auth/me") return json(200, { user: u });

  if (path === "/api/system") {
    const v = demoActiveVersion();
    return json(200, {
      user: u,
      database: "browser",
      persistent: true,
      ai: { enabled: false, provider: "nenhum", model: "-", maxImages: 0 },
      activeVersion: v,
      warnings: [
        "Modo demonstração: não há servidor nem banco. Os dados (inclusive a página enviada) ficam só neste navegador. Use Dados → Exportar para levar para outro lugar.",
      ],
    });
  }

  if (path === "/api/kv" && method === "GET") return json(200, { entries: pageKv() });
  if (path === "/api/kv" && method === "PUT") {
    const ch = parse()?.changes;
    if (!Array.isArray(ch)) return err(400, "invalid", "Formato inválido: esperado uma lista de alterações.");
    let written = 0, deleted = 0;
    for (const c of ch as { key: string; value: string | null }[]) {
      if (c.value === null) { localStorage.removeItem(c.key); deleted++; } else { localStorage.setItem(c.key, c.value); written++; }
    }
    return json(200, { written, deleted });
  }

  if (path === "/api/cases" && method === "GET") return json(200, { cases: demoCases().map(summary) });
  const caseMatch = /^\/api\/cases\/([^/]+)$/.exec(path);
  if (caseMatch) {
    const id = decodeURIComponent(caseMatch[1]!);
    const cases = read<Record<string, DemoCase>>(K.cases, {});
    if (method === "GET") return cases[id] ? json(200, { case: summary(cases[id]!), payload: cases[id]!.payload }) : err(404, "not_found", "Caso não encontrado.");
    if (method === "DELETE") {
      if (!cases[id]) return err(404, "not_found", "Caso não encontrado.");
      delete cases[id];
      write(K.cases, cases);
      return json(200, { ok: true });
    }
    if (method === "PUT") {
      const p = parse()?.payload as Json | undefined;
      if (!p || String(p.id) !== id) return err(400, "invalid", "O número do caso na URL e no conteúdo precisam ser iguais.");
      const r = saveDemoCase(p, u.username);
      if (!r.ok) return err(400, "invalid", "Caso inválido.");
      return json(r.created ? 201 : 200, { created: r.created, id, version: r.record.version });
    }
  }

  if (path === "/api/ai/status") return json(200, { enabled: false, provider: "nenhum", model: "-", maxImages: 0 });
  if (path === "/api/ai/json") return err(503, "unavailable", "A IA não está disponível no modo demonstração.");

  if (path === "/api/app-versions" && method === "GET") return json(200, { versions: [...read<DemoVersion[]>(K.versions, [])].reverse() });
  if (path === "/api/app-versions" && method === "PUT") {
    const html = body ?? "";
    if (!html) return err(400, "invalid", "O arquivo está vazio.");
    const head = html.slice(0, 4096).toLowerCase();
    if (!head.includes("<html") && !head.includes("<!doctype html")) return err(400, "invalid", "O arquivo não parece ser uma página HTML.");
    const sha = await sha256(html);
    const list = read<DemoVersion[]>(K.versions, []);
    let v = list.find((x) => x.sha256 === sha);
    const duplicate = !!v;
    if (!v) {
      v = {
        id: (list.at(-1)?.id ?? 0) + 1,
        label: query.get("label") || query.get("filename") || "pagina.html",
        filename: query.get("filename") || "pagina.html",
        sha256: sha,
        sizeBytes: new TextEncoder().encode(html).length,
        uploadedBy: u.username,
        uploadedAt: now(),
        isActive: false,
      };
      try {
        await idbPut(v.id, html);
      } catch {
        return err(507, "too_large", "Não foi possível guardar a página neste navegador (espaço insuficiente).");
      }
      list.push(v);
    }
    list.forEach((x) => (x.isActive = x.id === v!.id));
    write(K.versions, list);
    return json(duplicate ? 200 : 201, { version: v, duplicate });
  }
  const act = /^\/api\/app-versions\/(\d+)\/activate$/.exec(path);
  if (act) {
    const list = read<DemoVersion[]>(K.versions, []);
    const id = Number(act[1]);
    if (!list.some((x) => x.id === id)) return err(404, "not_found", "Versão não encontrada.");
    list.forEach((x) => (x.isActive = x.id === id));
    write(K.versions, list);
    return json(200, { version: list.find((x) => x.id === id) });
  }
  const dl = /^\/api\/app-versions\/(\d+)\/download$/.exec(path);
  if (dl) {
    const html = await demoPageHtml(Number(dl[1]));
    return html === null ? err(404, "not_found", "Versão não encontrada.") : new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  if (path === "/api/export") {
    const kv = Object.entries(pageKv()).map(([key, value]) => ({ key, value }));
    const cases = demoCases().map((c) => ({ id: c.id, payload: c.payload, updatedAt: c.updatedAt }));
    return json(200, { format: "consolidacao-export", version: 1, exportedAt: now(), owner: u.username, kv, cases, checksum: await checksum(kv, cases) });
  }
  if (path === "/api/import" && method === "POST") {
    const f = parse() as { format?: string; version?: number; kv?: { key: string; value: string; updatedAt?: string }[]; cases?: { id: string; payload: Json; updatedAt?: string }[]; checksum?: string } | null;
    if (!f || f.format !== "consolidacao-export" || f.version !== 1 || !Array.isArray(f.kv) || !Array.isArray(f.cases))
      return err(400, "invalid", "Arquivo de exportação inválido.");
    if ((await checksum(f.kv, f.cases)) !== f.checksum) return err(400, "invalid", "O arquivo foi alterado ou está corrompido (checksum não confere).");
    const dry = query.get("dryRun") === "1";
    const cur = pageKv();
    const kvCh = f.kv.filter((e) => cur[e.key] !== e.value);
    const kvNew = kvCh.filter((e) => !(e.key in cur)).length;
    const existing = read<Record<string, DemoCase>>(K.cases, {});
    const caseCh = f.cases.filter((c) => JSON.stringify(existing[c.id]?.payload) !== JSON.stringify(c.payload));
    const caseNew = caseCh.filter((c) => !existing[c.id]).length;
    if (!dry) {
      kvCh.forEach((e) => localStorage.setItem(e.key, e.value));
      caseCh.forEach((c) => saveDemoCase(c.payload, u.username));
    }
    return json(200, {
      dryRun: dry,
      kv: { total: f.kv.length, new: kvNew, updated: kvCh.length - kvNew, unchanged: f.kv.length - kvCh.length },
      cases: { total: f.cases.length, new: caseNew, updated: caseCh.length - caseNew, unchanged: f.cases.length - caseCh.length },
    });
  }

  if (path === "/api/integrations" && method === "GET")
    return json(200, {
      integrations: [{ name: "gorila", kind: "mcp", enabled: false, configured: false, note: "Indisponível no modo demonstração (exige o servidor, onde fica a WebKey).", circuit: "closed", lastError: null, lastCheckAt: null }],
    });
  if (/^\/api\/integrations\/[^/]+\/(check|call\/.+)$/.test(path)) return err(503, "unavailable", "Integrações exigem o servidor (não existem no modo demonstração).");

  return err(404, "not_found", "Rota não encontrada.");
}

/** Intercepta fetch para /api/* e /healthz quando o build é de demonstração. */
export function installDemoApi() {
  if (!DEMO) return;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    if (url.origin !== location.origin || !(url.pathname.startsWith("/api/") || url.pathname === "/healthz")) return realFetch(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const body = typeof init?.body === "string" ? init.body : init?.body ? await new Response(init.body).text() : null;
    return handle(method, url.pathname, url.searchParams, body);
  };
}
