/** Cliente da API .NET. A sessão é um cookie HttpOnly; nenhum segredo fica no navegador. */

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export interface User {
  username: string;
  role: "admin" | "user";
}
export interface AppVersion {
  id: number;
  label: string;
  filename: string;
  sha256: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  isActive: boolean;
}
export interface CaseSummary {
  id: string;
  clientName: string;
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
export interface SystemInfo {
  user: User;
  database: string;
  persistent: boolean;
  ai: { enabled: boolean; provider: string; model: string; maxImages: number };
  activeVersion: AppVersion | null;
  warnings: string[];
}
export interface IntegrationStatus {
  name: string;
  kind: string;
  enabled: boolean;
  configured: boolean;
  note: string | null;
  circuit: "closed" | "open" | "half-open";
  lastError: string | null;
  lastCheckAt: string | null;
}
export interface ImportReport {
  dryRun: boolean;
  kv: { total: number; new: number; updated: number; unchanged: number };
  cases: { total: number; new: number; updated: number; unchanged: number };
}

async function request<T>(method: string, url: string, body?: unknown, contentType = "application/json"): Promise<T> {
  const headers: Record<string, string> = { "X-App-Csrf": "1" };
  let payload: BodyInit | undefined;
  if (body !== undefined) {
    headers["Content-Type"] = contentType;
    payload = typeof body === "string" ? body : JSON.stringify(body);
  }
  const r = await fetch(url, { method, headers, body: payload, credentials: "same-origin" });
  if (r.status === 401 && !url.endsWith("/api/auth/login")) {
    const next = encodeURIComponent(location.pathname + location.search);
    location.assign(`/login?next=${next}`);
    throw new ApiError("Sessão expirada.", 401, "unauthorized");
  }
  const text = await r.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  if (!r.ok) {
    const d = (data ?? {}) as { message?: string; code?: string; details?: unknown };
    throw new ApiError(d.message || `HTTP ${r.status}`, r.status, d.code || "error", d.details);
  }
  return data as T;
}

export const api = {
  login: (username: string, password: string) => request<{ user: User }>("POST", "/api/auth/login", { username, password }),
  logout: () => request<{ ok: boolean }>("POST", "/api/auth/logout"),
  me: () => request<{ user: User }>("GET", "/api/auth/me"),
  system: () => request<SystemInfo>("GET", "/api/system"),

  versions: () => request<{ versions: AppVersion[] }>("GET", "/api/app-versions"),
  uploadVersion: (html: string, filename: string, label: string) =>
    request<{ version: AppVersion; duplicate: boolean }>(
      "PUT",
      `/api/app-versions?${new URLSearchParams({ filename, label })}`,
      html,
      "text/html; charset=utf-8",
    ),
  activateVersion: (id: number) => request<{ version: AppVersion }>("POST", `/api/app-versions/${id}/activate`),

  cases: () => request<{ cases: CaseSummary[] }>("GET", "/api/cases"),
  caseDetail: (id: string) => request<{ case: CaseSummary; payload: Record<string, unknown> }>("GET", `/api/cases/${encodeURIComponent(id)}`),
  deleteCase: (id: string) => request<{ ok: boolean }>("DELETE", `/api/cases/${encodeURIComponent(id)}`),

  importData: (file: unknown, dryRun: boolean) => request<ImportReport>("POST", `/api/import${dryRun ? "?dryRun=1" : ""}`, file),

  integrations: () => request<{ integrations: IntegrationStatus[] }>("GET", "/api/integrations"),
  checkIntegration: (name: string) =>
    request<{ ok: boolean; latencyMs: number; detail: unknown }>("POST", `/api/integrations/${encodeURIComponent(name)}/check`),
};

/** Baixa um arquivo de uma rota da API (via fetch, para funcionar também no modo demonstração). */
export async function downloadFrom(url: string, fallbackName: string) {
  const r = await fetch(url, { credentials: "same-origin" });
  if (!r.ok) throw new ApiError(`Não foi possível baixar (HTTP ${r.status}).`, r.status, "error");
  const cd = r.headers.get("Content-Disposition") ?? "";
  const name = /filename="?([^";]+)"?/i.exec(cd)?.[1] ?? fallbackName;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await r.blob());
  a.download = decodeURIComponent(name);
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
}

export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleString("pt-BR") : "—");
export const fmtMb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
