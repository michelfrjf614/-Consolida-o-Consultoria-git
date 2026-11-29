import { upstream, unavailable } from "../../domain/errors.js";

export type Logger = (e: { integration: string; operation: string; status: string; latencyMs: number; error?: string }) => void;

/**
 * Disjuntor simples: após `threshold` falhas seguidas, para de chamar o serviço
 * por `cooldownMs` (estado "open"); depois deixa passar uma chamada de teste ("half-open").
 */
export class CircuitBreaker {
  private failures = 0;
  private openedAt = 0;
  constructor(
    private threshold = 5,
    private cooldownMs = 30_000,
    private now: () => number = Date.now,
  ) {}
  get state(): "closed" | "open" | "half-open" {
    if (this.failures < this.threshold) return "closed";
    return this.now() - this.openedAt >= this.cooldownMs ? "half-open" : "open";
  }
  canPass() {
    return this.state !== "open";
  }
  success() {
    this.failures = 0;
  }
  failure() {
    this.failures++;
    if (this.failures >= this.threshold) this.openedAt = this.now();
  }
}

export interface ResilientOptions {
  integration: string;
  timeoutMs: number;
  /** Tentativas extras só para erros transitórios (rede, 429, 5xx). */
  retries?: number;
  breaker?: CircuitBreaker;
  log?: Logger;
  fetchImpl?: typeof fetch;
}

export class HttpStatusError extends Error {
  constructor(
    public status: number,
    public body: string,
  ) {
    super(`HTTP ${status}`);
  }
}

const transient = (e: unknown) =>
  e instanceof HttpStatusError ? e.status === 429 || e.status >= 500 : !(e instanceof HttpStatusError);

/** fetch com timeout, novas tentativas, disjuntor e log — base de todas as integrações. */
export class ResilientHttp {
  readonly breaker: CircuitBreaker;
  lastError?: string;
  constructor(private o: ResilientOptions) {
    this.breaker = o.breaker ?? new CircuitBreaker();
  }

  async request(operation: string, url: string, init: RequestInit): Promise<Response> {
    if (!this.breaker.canPass()) {
      throw unavailable(`${this.o.integration} está temporariamente indisponível (muitas falhas seguidas). Tente de novo em instantes.`);
    }
    const f = this.o.fetchImpl ?? fetch;
    const attempts = 1 + (this.o.retries ?? 1);
    let lastErr: unknown;
    for (let i = 0; i < attempts; i++) {
      const t0 = performance.now();
      try {
        const res = await f(url, { ...init, signal: AbortSignal.timeout(this.o.timeoutMs) });
        if (!res.ok) throw new HttpStatusError(res.status, (await res.text().catch(() => "")).slice(0, 500));
        this.breaker.success();
        this.lastError = undefined;
        this.o.log?.({ integration: this.o.integration, operation, status: "ok", latencyMs: performance.now() - t0 });
        return res;
      } catch (e) {
        lastErr = e;
        const msg = describe(e, this.o.timeoutMs);
        this.lastError = msg;
        this.o.log?.({ integration: this.o.integration, operation, status: "error", latencyMs: performance.now() - t0, error: msg });
        if (!transient(e) || i === attempts - 1) break;
        await new Promise((r) => setTimeout(r, 300 * 2 ** i));
      }
    }
    this.breaker.failure();
    if (lastErr instanceof HttpStatusError && (lastErr.status === 401 || lastErr.status === 403)) {
      throw upstream(`${this.o.integration} recusou a autenticação (HTTP ${lastErr.status}). Verifique a credencial.`);
    }
    throw upstream(`Falha ao chamar ${this.o.integration}: ${describe(lastErr, this.o.timeoutMs)}`);
  }
}

function describe(e: unknown, timeoutMs: number): string {
  if (e instanceof HttpStatusError) return `HTTP ${e.status}`;
  const err = e as { name?: string; message?: string };
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return `sem resposta em ${Math.round(timeoutMs / 1000)}s`;
  return err?.message ?? String(e);
}
