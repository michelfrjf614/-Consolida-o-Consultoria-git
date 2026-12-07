/* Estado do assistente (o "W" da V6_23). Fica na memória da sessão: sair da tela e voltar mantém o rascunho. */
import { useSyncExternalStore } from "react";
import type { Bulk, Wiz } from "./tipos";

/** Casos criados pelo Novo caso nesta sessão: o Caso 360 mostra a conferência enviada. */
export const NOVOS = new Map<string, Wiz>();

export const ROTEIRO_TPL = "Roteiro:\n    Objetivo da consolidação: \n    Instituições citadas pelo cliente: \n    Offshore e moeda de apresentação: \n    Bens não financeiros: \n    Prazos e expectativas: \n    Observações: ";
export const EMAIL_AVISOS = "gabriel.bordes@nord.com.br";

export function novoWiz(): Wiz {
  return {
    step: 1, type: 1, cf: "new", cliId: null, cq: "",
    cli: { nome: "", doc: "", cod: "", op: "NORD Investimentos (B2B)", email: EMAIL_AVISOS, teams: "Sim, no meu chat", entrevista: ROTEIRO_TPL, cmail: "", tel: "", prospect: true, acctOff: {}, ofOn: {}, titF: null },
    date: "2026-08-31", nota: "", pTried: false, bad: [], maxR: 0, bulk: null, conf: null, sent: null, envObs: "", cadStep: 0,
  };
}

let W: Wiz = novoWiz();
let ver = 0;
const subs = new Set<() => void>();
const avisar = () => { ver++; subs.forEach((f) => f()); };

/** Lê o estado atual (fora do React, por exemplo dentro de temporizadores). */
export const wiz = () => W;
/** Altera o estado e redesenha a tela. */
export function mut(f: (w: Wiz) => void) { f(W); avisar(); }
export function reiniciar() { W = novoWiz(); avisar(); }
export function novoBulk(): Bulk {
  return { files: [], running: false, applied: false, seq: 0, example: false, sim: false, filter: "all", zipOpen: {}, secOpen: false, egOpen: false };
}
export const bulk = () => W.bulk || (W.bulk = novoBulk());

export function useWiz(): Wiz {
  useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => ver);
  return W;
}
