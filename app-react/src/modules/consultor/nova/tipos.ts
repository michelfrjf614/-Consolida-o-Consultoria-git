/* Tipos do assistente Novo caso (mesmo modelo do objeto W da V6_23). */
import type { Conf } from "./conf";
export interface Titular { id: string; tipo: "CPF" | "CNPJ"; nome: string; doc: string; rel: string }
export interface Conta { code: string; tp: string; val: number; n: number; tit: string; ctr: string; off: boolean }
export interface Conexao { key: string; k: string; tit: string; val: number; n: number }
export interface NClient { cx: boolean; multi: boolean; kind: string; tits: Titular[]; accts: Conta[]; conns: Conexao[] }

export interface Sent { id: string; at: string; n: number; add: number; rem: number; inst: number; owner: string }
export type Filtro = "new" | "cx" | "pro" | "all";
export type FStatus = "queued" | "reading" | "ok" | "warn" | "err" | "unzip" | "zipdone";

export interface BFile {
  id: string; n: number; name: string; from: string | null; ext: string; size: number; status: FStatus;
  inst: string | null; doc: number | null; conf: number | null | "manual"; msg: string; read: boolean;
  born: number; moeda?: string; blob?: Blob; toks?: string[]; txs?: string; pages?: number; nAssets?: number; scanned?: boolean; sim?: number;
}
export interface Bulk {
  files: BFile[]; running: boolean; applied: boolean; seq: number; example: boolean; sim: boolean;
  filter: "all" | "ok" | "warn" | "err"; zipOpen: Record<string, boolean>; secOpen: boolean; egOpen: boolean;
}
export interface Cli {
  nome: string; doc: string; cod: string; op: string; email: string; teams: string; entrevista: string; cmail: string; tel: string;
  prospect: boolean; acctOff: Record<string, boolean>; ofOn: Record<string, boolean>; titF: string | null; defFor?: string;
}
export interface Wiz {
  step: number; type: number; cf: Filtro; cliId: string | null; cq: string; cli: Cli; date: string; nota: string;
  pTried: boolean; bad: string[]; maxR: number; bulk: Bulk | null; conf: Conf | null; sent: Sent | null; envObs: string; cadStep: number;
}
