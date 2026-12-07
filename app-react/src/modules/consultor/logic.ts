/* Regras de exibição do Consultor, transcritas da V6_23 (mesmas fórmulas e textos). */
import { CASES, ESTEIRAS, INST, ST, type Caso } from "./data";

export const norm = (s: string) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const fmtMoney = (v: number) => "R$ " + v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const brlMi = (v: number) => "R$ " + (v / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " mi";
export const pctInt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 0 }) + "%";

/** Dias até a conclusão (a V6 deriva do código do caso). */
export const caseDays = (c: Caso) => 3 + ([...c.id].reduce((s, ch) => s + ch.charCodeAt(0), 0) % 30) / 10;

export const pending = (list: Caso[] = CASES) => list.filter((c) => c.st === "aguard");
export const openCases = (list: Caso[] = CASES) => list.filter((c) => c.st !== "done");

export function prazoColor(c: Caso) {
  if (c.prazo > 100 && c.st !== "done") return "#ef7f93";
  if (c.prazo >= 80) return "#e6cf1d";
  return "#7be4a5";
}

/** Filtros de Meus casos (passK da V6). */
export function passK(c: Caso, k: string) {
  return (
    k === "all" ||
    (k === "me" && c.st === "aguard") ||
    (k === "risk" && c.prazo >= 80 && c.st !== "done") ||
    (k === "qa" && c.st === "qa") ||
    (k === "done" && c.st === "done") ||
    (["aguard", "diag", "cons"].includes(k) && c.st === k)
  );
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const mesLbl = (m: string) => {
  const [y, mo] = m.split("-");
  const t = MESES[Number(mo) - 1] ?? "";
  return t.charAt(0).toUpperCase() + t.slice(1) + " de " + y;
};
/** Últimos 12 meses a partir de outubro de 2026, como na V6. */
export const MES_OPCOES = Array.from({ length: 12 }, (_, i) => {
  const d = new Date(2026, 9 - i, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
});
export const MES_PADRAO = "2026-10";

export const instNome = (k: string) => (INST[k]?.n ?? k).split(" / ")[0];

/* ---------- assistente (answer da V6) ---------- */
const caseLine = (c: Caso) =>
  `<li><b>${esc(c.cli)}</b> (${c.id}, ${esc(c.op)}): ${ST[c.st][0].toLowerCase()} · ${c.prazo}% do prazo · ${esc(c.upd)}</li>`;
export const esc = (s: string) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

/** Resposta do assistente. Retorna HTML (como a V6) e, quando for o caso, uma navegação. */
export function answer(q: string): { html: string; go?: string } {
  const t = norm(q);
  if (t.includes("relatorio")) return { html: "Abrindo o relatório consolidado da Marina Duarte (versão 1, liberada após validação).", go: "relatorio" };
  if (t.includes("precisa") || t.includes("pendente") || t.includes("mim")) {
    const p = pending();
    return { html: p.length ? `Há ${p.length} caso(s) aguardando você. O prazo da operação fica pausado até o reenvio:<ul>${p.map(caseLine).join("")}</ul>` : "Nenhum caso aguardando você agora." };
  }
  if (t.includes("risco") || t.includes("atras") || t.includes("estour")) {
    const r = CASES.filter((c) => c.prazo >= 80 && c.st !== "done");
    return { html: `${r.length} caso(s) com 80% ou mais do prazo consumido:<ul>${r.map(caseLine).join("")}</ul>` };
  }
  if (t.includes("etapa") || t.includes("quantos")) {
    const o = openCases();
    return { html: `Casos em aberto por etapa:<ul>${ESTEIRAS.map((e, i) => `<li>${e.k} · ${e.n}: ${o.filter((c) => c.e === i).length}</li>`).join("")}</ul>Na base: 124 clientes plugados (93 B2B e 31 B2C).` };
  }
  if (t.includes("opin") || t.includes("open")) {
    return {
      html: `Com OPIN ativo hoje:<ul><li><b>Marina Duarte</b>: Itaú Private e BTG Pactual (válido até 12/2026)</li></ul>Bradesco, Santander, BB e Nubank aceitam consentimento: dá para pedir na etapa Documentos.`,
    };
  }
  const c = CASES.find(
    (c) => t.includes(norm(c.cli)) || t.includes(c.id.toLowerCase()) || c.cli.toLowerCase().split(" ").some((w) => w.length > 4 && t.includes(norm(w))),
  );
  if (c) {
    const E = ESTEIRAS[c.e]!;
    return {
      html: `<b>${esc(c.cli)}</b> · ${c.id}<ul><li>Esteira ${E.k} · ${E.n}</li><li>Status: ${ST[c.st][0]} · ${c.prazo}% do prazo</li><li>Owner: ${c.owner} · ${c.inst}</li><li>Última atualização: ${esc(c.upd)}</li></ul><button class="linkbtn" data-act="open-case" data-id="${c.id}">Abrir no Caso 360</button>`,
    };
  }
  return { html: "Ainda não sei responder isso. Pergunte sobre um cliente pelo nome, casos em risco, o que precisa de você ou clientes por etapa." };
}
