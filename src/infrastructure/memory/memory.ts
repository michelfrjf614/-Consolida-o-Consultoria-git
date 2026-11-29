import type { AppVersion, AppVersionWithHtml, CaseRecord, KvEntry } from "../../domain/models.js";
import type { Database } from "../../ports/repositories.js";

/**
 * Banco em memória: mesmo contrato do PostgreSQL. Usado nos testes e para
 * experimentar sem banco instalado (os dados somem ao reiniciar o servidor).
 */
export function createMemoryDatabase(): Database {
  const versions: AppVersionWithHtml[] = [];
  const kv = new Map<string, Map<string, KvEntry>>();
  const cases = new Map<string, CaseRecord>();
  let nextId = 1;
  const strip = ({ html: _h, ...v }: AppVersionWithHtml): AppVersion => ({ ...v });
  const ownerMap = (o: string) => {
    let m = kv.get(o);
    if (!m) kv.set(o, (m = new Map()));
    return m;
  };

  return {
    kind: "memory",
    appVersions: {
      async insert(v) {
        const rec: AppVersionWithHtml = { ...v, id: nextId++, uploadedAt: new Date(), isActive: false };
        versions.push(rec);
        return strip(rec);
      },
      async findBySha(sha) {
        const v = versions.find((x) => x.sha256 === sha);
        return v ? strip(v) : null;
      },
      async list() {
        return [...versions].sort((a, b) => b.id - a.id).map(strip);
      },
      async getActive() {
        return versions.find((v) => v.isActive) ?? null;
      },
      async getHtml(id) {
        return versions.find((v) => v.id === id) ?? null;
      },
      async activate(id) {
        const v = versions.find((x) => x.id === id);
        if (!v) return null;
        versions.forEach((x) => (x.isActive = x.id === id));
        return strip(v);
      },
    },
    kv: {
      async list(owner) {
        return [...ownerMap(owner).values()].sort((a, b) => a.key.localeCompare(b.key));
      },
      async count(owner) {
        return ownerMap(owner).size;
      },
      async applyBatch(owner, changes) {
        const m = ownerMap(owner);
        let written = 0;
        let deleted = 0;
        for (const c of changes) {
          if (c.value === null) {
            if (m.delete(c.key)) deleted++;
          } else {
            const prev = m.get(c.key);
            if (!prev || prev.value !== c.value) {
              m.set(c.key, { key: c.key, value: c.value, version: (prev?.version ?? 0) + 1, updatedAt: new Date() });
            }
            written++;
          }
        }
        return { written, deleted };
      },
    },
    cases: {
      async list() {
        return [...cases.values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
      },
      async get(id) {
        return cases.get(id) ?? null;
      },
      async upsert(c) {
        const prev = cases.get(c.id);
        const now = new Date();
        const rec: CaseRecord = prev
          ? { ...prev, clientName: c.clientName, payload: c.payload, version: prev.version + 1, updatedAt: now }
          : { id: c.id, clientName: c.clientName, payload: c.payload, version: 1, createdBy: c.user, createdAt: now, updatedAt: now };
        cases.set(c.id, rec);
        return { record: rec, created: !prev };
      },
      async delete(id) {
        return cases.delete(id);
      },
    },
    audit: {
      async logAi() {},
      async logIntegration() {},
    },
    async ping() {
      return true;
    },
    async close() {},
  };
}
