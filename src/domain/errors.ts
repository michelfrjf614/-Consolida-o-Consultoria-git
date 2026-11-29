/** Erros de negócio, independentes de HTTP ou banco. A camada HTTP traduz para status. */
export class DomainError extends Error {
  constructor(
    public readonly code: "invalid" | "not_found" | "conflict" | "forbidden" | "unavailable" | "too_large" | "upstream",
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const invalid = (msg: string, details?: unknown) => new DomainError("invalid", msg, details);
export const notFound = (msg: string) => new DomainError("not_found", msg);
export const conflict = (msg: string, details?: unknown) => new DomainError("conflict", msg, details);
export const forbidden = (msg: string) => new DomainError("forbidden", msg);
export const unavailable = (msg: string, details?: unknown) => new DomainError("unavailable", msg, details);
export const tooLarge = (msg: string) => new DomainError("too_large", msg);
export const upstream = (msg: string, details?: unknown) => new DomainError("upstream", msg, details);
