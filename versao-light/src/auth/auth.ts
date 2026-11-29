import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Role, SessionUser } from "../domain/models.js";

/**
 * Contrato de autenticação. Hoje: usuários definidos em variáveis de ambiente.
 * Amanhã: Microsoft Entra ID, uma API de validação de usuários etc. — basta outro adaptador.
 */
export interface AuthProvider {
  readonly name: string;
  verify(username: string, password: string): Promise<SessionUser | null>;
}

interface StoredUser {
  username: string;
  role: Role;
  salt: Buffer;
  hash: Buffer;
}

const hashPw = (pw: string, salt: Buffer) => scryptSync(pw, salt, 32);

/** Usuários vindos de ADMIN_USER/ADMIN_PASSWORD e AUTH_USERS ("nome:senha:perfil,..."). */
export class EnvUsersProvider implements AuthProvider {
  readonly name = "env";
  private users = new Map<string, StoredUser>();
  private dummy = { salt: randomBytes(16), hash: randomBytes(32) };

  constructor(adminUser: string, adminPassword: string, extra?: string) {
    this.add(adminUser, adminPassword, "admin");
    for (const item of (extra ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
      const [u, p, r] = item.split(":");
      if (!u || !p) throw new Error("AUTH_USERS inválido: use nome:senha:perfil separados por vírgula.");
      if (r && r !== "admin" && r !== "user") throw new Error(`AUTH_USERS: perfil inválido "${r}" (use admin ou user).`);
      this.add(u, p, (r as Role) || "user");
    }
  }
  private add(username: string, password: string, role: Role) {
    const salt = randomBytes(16);
    this.users.set(username.toLowerCase(), { username, role, salt, hash: hashPw(password, salt) });
  }
  async verify(username: string, password: string): Promise<SessionUser | null> {
    const u = this.users.get(String(username).toLowerCase());
    // Sempre calcula um hash, mesmo para usuário inexistente, para não vazar quem existe pelo tempo de resposta.
    const ref = u ?? this.dummy;
    const ok = timingSafeEqual(hashPw(String(password), ref.salt), ref.hash);
    return u && ok ? { username: u.username, role: u.role } : null;
  }
}

/* ------------------------------------------------------------------ *
 * Sessão em cookie assinado (HMAC-SHA256). Não guarda segredo no navegador:
 * só o nome do usuário, o perfil e a validade, com assinatura do servidor.
 * ------------------------------------------------------------------ */
export class SessionCodec {
  constructor(
    private secret: string,
    private ttlMs: number,
  ) {}
  private sign(data: string) {
    return createHmac("sha256", this.secret).update(data).digest("base64url");
  }
  encode(u: SessionUser, now = Date.now()): string {
    const data = Buffer.from(JSON.stringify({ u: u.username, r: u.role, e: now + this.ttlMs })).toString("base64url");
    return `${data}.${this.sign(data)}`;
  }
  decode(token: string | undefined, now = Date.now()): SessionUser | null {
    if (!token) return null;
    const [data, sig] = token.split(".");
    if (!data || !sig) return null;
    const expected = Buffer.from(this.sign(data));
    const got = Buffer.from(sig);
    if (expected.length !== got.length || !timingSafeEqual(expected, got)) return null;
    try {
      const p = JSON.parse(Buffer.from(data, "base64url").toString()) as { u: string; r: Role; e: number };
      if (typeof p.e !== "number" || p.e < now) return null;
      if (p.r !== "admin" && p.r !== "user") return null;
      return { username: p.u, role: p.r };
    } catch {
      return null;
    }
  }
}

/** Limita tentativas de login por IP (5 erros em 15 min bloqueiam por 15 min). */
export class LoginThrottle {
  private hits = new Map<string, { n: number; first: number }>();
  constructor(
    private max = 5,
    private windowMs = 15 * 60_000,
  ) {}
  blocked(ip: string, now = Date.now()) {
    const h = this.hits.get(ip);
    if (!h) return false;
    if (now - h.first > this.windowMs) {
      this.hits.delete(ip);
      return false;
    }
    return h.n >= this.max;
  }
  fail(ip: string, now = Date.now()) {
    const h = this.hits.get(ip);
    if (!h || now - h.first > this.windowMs) this.hits.set(ip, { n: 1, first: now });
    else h.n++;
  }
  success(ip: string) {
    this.hits.delete(ip);
  }
}
