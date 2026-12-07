/* Conferência de ativos do Novo caso (etapa 3.7 da V6_23).
 * Monta os ativos a partir dos arquivos do lote, das contas XP marcadas e das conexões de Open Finance ligadas,
 * aplica as regras da V6_23 (baixa confiança, informação de outras fontes, matriz de campos por classe,
 * conta e titular de cada ativo) e gera o modelo de tabela usado pelo Caso 360 (CasoView).
 * Arquivos de exemplo usam os ativos de demonstração da V6_23; arquivos reais enviados passam pelo leitor de PDF
 * do site (src/pdf) e só trazem o que foi lido de fato. */
import { INST } from "../data";
import { NCLI, OF_INST, OF_SVG } from "./dados";
import { ACCT_T, ASSET_BANK, CLASSES, CLS_COLOR, EXTRA, LOW, PDF_MARK, PV_CLOSE, PV_PRE, PV_TOOLS } from "./confDados";
import { baseTxt, moedaDe } from "./lote";
import type { BFile, Wiz } from "./tipos";

export interface CFile {
  id: string; name: string; ext: string; inst: string; doc: number; size: number; moeda: string;
  xpacc?: boolean; ofk?: string; manual?: boolean; url?: string; real?: boolean; md?: string;
}
type Val = number | "";
export interface CAsset {
  id: string; inst: string; file: string | null; cod: string; nome: string; classe: string;
  dtEm: string; vlEm: Val; dtCo: string; vlCo: Val; qtd: Val; preco: Val; total: Val;
  cnpj: string; ctip: string; isin: string; low: Record<string, number>;
  _enr?: Record<string, number>; locked?: boolean; acct?: string; ofk?: string; real?: boolean;
  mcls?: string; _mxd?: number; _mxs?: string[];
  orig: Record<string, unknown>;
  [k: string]: unknown;
}
export type Draft = Record<string, string | number>;
export interface Conf {
  files: CFile[]; assets: CAsset[]; sel: string; dirty: boolean; savedAt: string | null;
  draft: Draft; miss: string[]; nseq: number; onlyReal?: boolean;
  /** Ativos como foram lidos (para contar editados, incluídos e excluídos no Envio). */
  base: Record<string, unknown>[];
  /* Relatório de agregação (como na V6_23): alvo do rebalanceamento, slide atual e premissas de Markowitz */
  tgt?: { v: number[]; keep: boolean[] } | null; slide?: number; mk?: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/* ---------- formatos (iguais aos da V6_23) ---------- */
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const vazio = (v: unknown) => v === "" || v == null || (typeof v === "number" && isNaN(v));
export const fmtN = (v: unknown) => vazio(v) || isNaN(+(v as number)) ? "—" : (+(v as number)).toLocaleString("pt-BR", { minimumFractionDigits: Number.isInteger(+(v as number)) ? 0 : 2, maximumFractionDigits: 4 });
export const fmtMoney = (v: unknown) => vazio(v) || isNaN(+(v as number)) ? "" : "R$ " + (+(v as number)).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const rawMoney = (v: unknown) => vazio(v) || isNaN(+(v as number)) ? "" : (+(v as number)).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
export const brl2 = (n: number) => "R$ " + (+n || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function parseBRL(s: string): Val {
  s = String(s).replace(/R\$|\s/g, "");
  if (!s) return "";
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, "");
  const n = parseFloat(s);
  return isNaN(n) ? "" : n;
}
export const sumA = (L: CAsset[]) => L.reduce((s, a) => s + (+a.total || 0), 0);
export const pct1 = (a: number, b: number) => b ? (a / b * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%" : "0,0%";
const hsh = (t: string, m: number) => [...String(t)].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) % 1000003, 7) % m;
export const agora = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
export function instIconHtml(k: string) {
  const I = INST[k];
  if (!I) return "";
  return I.logo ? `<span class="ic logo"><img src="${I.logo}" alt=""></span>` : `<span class="ic" style="background:${I.c}">${esc(I.ab)}</span>`;
}
const instN = (k: string) => INST[k]?.n ?? "Sem instituição";
const ofName = (k: string) => OF_INST[k]?.n ?? k;

/* ---------- montagem dos ativos ---------- */
const docName = (f: { inst: string; doc: number }) => String(INST[f.inst]?.docs[f.doc]?.[0] ?? "Documento");
const semPosicao = (f: { inst: string; doc: number }) => /informe|trade|valor de referencia/.test(baseTxt(docName(f)));

function buildAssets(files: CFile[]): CAsset[] {
  const used = new Set<string>(), rows: CAsset[] = [];
  let seq = 0;
  files.forEach((f) => {
    if (used.has(f.inst) || semPosicao(f)) return;
    const bank = ASSET_BANK[f.inst] || [];
    if (!bank.length) return;
    used.add(f.inst);
    bank.forEach((a) => {
      seq++;
      const E = EXTRA[a[0]] || ["", "", ""];
      const r: CAsset = { id: "a" + seq, inst: f.inst, file: f.id, cod: a[0], nome: a[1], classe: a[2], dtEm: a[3], vlEm: a[4], dtCo: a[5], vlCo: a[6], qtd: a[7], preco: a[8], total: +(a[7] * a[8]).toFixed(2), cnpj: E[0] || "", ctip: E[1] || "", isin: E[2] || "", low: { ...(LOW[a[0]] || {}) }, orig: {} };
      r.orig = { ...r };
      rows.push(r);
    });
  });
  return rows;
}

const CLS_DE: Record<string, string> = { "Renda fixa": "Renda fixa", Fundos: "Fundos de investimento", COE: "COE", "Renda variável": "Renda variável · Ações", Derivativos: "Derivativos", "Previdência": "Previdência", Outros: "Outros" };
const isoData = (s?: string) => { const m = s?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };

/** Lê um PDF real com o leitor do site. Só entram ativos reconhecidos de fato; nada é completado com dados fictícios. */
async function lerReal(bf: BFile, f: CFile): Promise<CAsset[]> {
  if (!bf.blob || f.ext !== "pdf") return [];
  try {
    const pdfjs = await import("pdfjs-dist");
    if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    const { readStatement } = await import("../../../pdf/read");
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await bf.blob.arrayBuffer()) }).promise;
    const { extraction, text } = await readStatement(doc);
    f.md = text.pages.map((p, i) => `## Página ${i + 1}\n\n` + p.lines.map((l) => l.text).join("\n")).join("\n\n");
    return extraction.ativos.map((a, i) => {
      const r: CAsset = {
        id: "m" + bf.id + "_" + (i + 1), inst: f.inst, file: f.id, cod: a.codigo || "ATIVO-" + (i + 1), nome: a.nome, classe: CLS_DE[a.classe] || "Outros",
        dtEm: isoData(a.emissao), vlEm: "", dtCo: "", vlCo: "", qtd: a.quantidade ?? "", preco: a.preco ?? "", total: a.saldoBruto,
        cnpj: a.cnpj || "", ctip: "", isin: "", low: {}, _enr: {}, real: true, orig: {},
      };
      if (a.emissor) r.emissor = a.emissor;
      r.orig = { ...r };
      return r;
    });
  } catch {
    return [];
  }
}

function selAccts(w: Wiz) {
  const c = w.cliId ? NCLI[w.cliId] : null;
  if (!c) return [];
  const off = w.cli.acctOff || {};
  return c.accts.filter((a) => !off[a.code]);
}

/** newConf da V6_23 com as camadas: lote → contas XP (travadas) → Open Finance. */
export async function novaConf(ok: BFile[], w: Wiz): Promise<Conf> {
  const real = ok.filter((f) => f.blob);
  const usar = real.length ? real : ok;
  const files: CFile[] = usar.map((f) => ({ id: f.id, name: f.name, ext: f.ext, inst: f.inst!, doc: f.doc!, size: f.size, moeda: moedaDe(f), real: !!f.blob }));
  let assets: CAsset[];
  if (real.length) {
    assets = [];
    for (const f of files) {
      const bf = real.find((x) => x.id === f.id)!;
      if (f.ext === "pdf" && bf.blob) f.url = URL.createObjectURL(bf.blob);
      assets.push(...(await lerReal(bf, f)));
    }
  } else assets = buildAssets(files);
  const C: Conf = { files, assets, sel: "", dirty: false, savedAt: null, draft: blankDraft(), miss: [], nseq: 0, onlyReal: real.length > 0, base: [] };
  // contas XP marcadas na etapa Cliente: posições já conferidas, sem edição
  selAccts(w).forEach((ac) => {
    const fid = "xpacc-" + ac.code;
    let seq = 0;
    C.files.push({ id: fid, name: `XP-${ac.code} · ${ac.tp}`, ext: "xp", inst: "xp", doc: 0, size: 0, xpacc: true, moeda: "BRL" });
    (ACCT_T[ac.tp] || []).forEach(([cod, nome, classe, wt, preco]) => {
      const tot = Math.round(ac.val * wt * 100) / 100, qtd = Math.max(1, Math.round(tot / preco));
      const r: CAsset = { id: "xa" + ac.code + "_" + seq++, inst: "xp", file: fid, cod, nome, classe, dtEm: "", vlEm: "", dtCo: "2024-01-10", vlCo: "", qtd, preco, total: +(qtd * preco).toFixed(2), cnpj: "", ctip: "", isin: /^BRSTN/.test(cod) ? cod : "", low: {}, locked: true, acct: ac.code, orig: {} };
      r.orig = { ...r };
      C.assets.push(r);
    });
  });
  // conexões de Open Finance ligadas
  const c = w.cliId ? NCLI[w.cliId] : null;
  if (c) {
    const on = w.cli.ofOn || {};
    let seq = 0;
    c.conns.filter((x) => on[x.key] && INST[x.k] && ASSET_BANK[x.k]).forEach((x) => {
      const t = c.tits.find((y) => y.id === x.tit) || c.tits[0]!, fid = "of-" + x.key.replace("|", "-");
      if (C.files.some((f) => f.id === fid)) return;
      C.files.push({ id: fid, name: `Open Finance · ${ofName(x.k)} · ${t.tipo} ${t.doc}`, ext: "of", inst: x.k, doc: 0, size: 0, moeda: "BRL", ofk: x.key });
      const B = ASSET_BANK[x.k]!.slice(0, Math.max(1, Math.min(x.n, ASSET_BANK[x.k]!.length))), wt = B.reduce((s, r) => s + r[7] * r[8], 0) || 1;
      B.forEach(([cod, nome, classe, dtEm, vlEm, dtCo, vlCo, qtd, preco]) => {
        const q = Math.max(1, Math.round(qtd * x.val / wt));
        const r: CAsset = { id: "of" + x.key.replace("|", "") + "_" + seq++, inst: x.k, file: fid, cod, nome, classe, dtEm, vlEm, dtCo, vlCo, qtd: q, preco, total: +(q * preco).toFixed(2), cnpj: "", ctip: "", isin: /^BRSTN/.test(cod) ? cod : "", low: {}, ofk: x.key, orig: {} };
        r.orig = { ...r };
        C.assets.push(r);
      });
    });
  }
  if (!C.files.length) { C.files = [{ id: "man", name: "Inclusão manual (nenhum arquivo lido ainda)", ext: "", inst: "xp", doc: 0, size: 0, moeda: "BRL", manual: true }]; }
  C.base = C.assets.map((a) => ({ ...a.orig }));
  C.sel = (C.files.find((f) => C.assets.some((a) => a.file === f.id)) || C.files[0]!).id;
  restaurar(C, w);
  return C;
}

/* ---------- salvar neste navegador (como a V6_23) ---------- */
const confKey = (C: Conf, w: Wiz) => "catch1:ativos:" + (w.cli.nome || "sem-cliente") + ":" + C.files.map((f) => f.name).join("|");
export function salvar(C: Conf, w: Wiz): boolean {
  C.dirty = false;
  C.savedAt = agora();
  try {
    localStorage.setItem(confKey(C, w), JSON.stringify({ at: C.savedAt, assets: C.assets.map(({ orig: _o, ...r }) => r) }));
    return true;
  } catch { return false; }
}
function restaurar(C: Conf, w: Wiz) {
  try {
    const s = localStorage.getItem(confKey(C, w));
    if (!s) return;
    const d = JSON.parse(s) as { at: string; assets: CAsset[] };
    const built = C.assets;
    C.assets = d.assets.map((x) => {
      const b = built.find((y) => y.id === x.id);
      return b ? Object.assign({}, b, x, { inst: b.inst, cod: b.cod, file: b.file, orig: b.orig }) : Object.assign({ file: null, low: {} }, x, { orig: { ...x } });
    });
    C.savedAt = d.at;
  } catch { /* armazenamento indisponível: segue com os dados lidos */ }
}

/* ---------- edição ---------- */
export const blankDraft = (): Draft => ({ inst: "", cod: "", cnpj: "", ctip: "", isin: "", nome: "", classe: "", dtEm: "", vlEm: "", dtCo: "", vlCo: "", qtd: "", preco: "", total: "" });
export const MONEYK = ["vlEm", "vlCo", "preco", "total"];

/** Alteração de um campo (mesmas regras da V6_23: tira o destaque de baixa confiança e recalcula o total). */
export function editar(C: Conf, aid: string, k: string, raw: string) {
  const a = C.assets.find((x) => x.id === aid);
  if (!a) return; // na Conferência as contas XP ficam só leitura na própria tabela
  a[k] = MONEYK.includes(k) ? parseBRL(raw) : k === "qtd" ? (raw === "" ? "" : parseFloat(raw)) : raw;
  if (a.low[k]) delete a.low[k];
  if ((k === "qtd" || k === "preco") && a.qtd !== "" && a.preco !== "" && !isNaN(+a.qtd) && !isNaN(+a.preco)) a.total = +(+a.qtd * +a.preco).toFixed(2);
  if (k === "mcls" || NEWC.some(([x]) => x === k) || k === "nome" || k === "total") {
    if (a._mxs) a._mxs = a._mxs.filter((x) => x !== k);
    if (k === "mcls" && /^Global/.test(a.mcls || "")) { if (!a.onoff) a.onoff = "Offshore"; if (!a.moeda) a.moeda = "USD"; }
  }
  C.dirty = true;
}
export function editarDraft(C: Conf, k: string, raw: string) {
  const d = C.draft;
  d[k] = MONEYK.includes(k) ? parseBRL(raw) : k === "qtd" ? (raw === "" ? "" : parseFloat(raw)) : raw;
  if (C.miss.includes(k) && d[k] !== "") C.miss = C.miss.filter((x) => x !== k);
  const q = d.qtd ?? "", p = d.preco ?? "";
  if ((k === "qtd" || k === "preco") && q !== "" && p !== "" && !isNaN(+q) && !isNaN(+p)) d.total = +(+q * +p).toFixed(2);
}
const REQ: [string, string][] = [["inst", "instituição"], ["cod", "código"], ["nome", "nome"], ["classe", "classificação"], ["qtd", "quantidade"], ["preco", "valor"]];
/** Inclui a linha em rascunho. Devolve o texto do aviso. */
export function incluir(C: Conf): [string, string] {
  const d = C.draft;
  const miss = REQ.filter(([k]) => d[k] === "" || d[k] == null || (typeof d[k] === "string" && !(d[k] as string).trim()));
  if (miss.length) { C.miss = miss.map(([k]) => k); return ["Complete a linha", "Faltam: " + miss.map(([, l]) => l).join(", ") + "."]; }
  C.nseq++;
  const a = { id: "n" + C.nseq + Date.now().toString(36), file: null, low: {}, ...d } as unknown as CAsset;
  if (a.total === "") a.total = +(+a.qtd * +a.preco).toFixed(2);
  a.orig = { ...a };
  C.assets.push(a);
  C.draft = blankDraft();
  C.miss = [];
  C.dirty = true;
  return ["Ativo incluído", `${a.nome} entrou na carteira. Nova linha aberta.`];
}
/** Marca ou desmarca ativos como revisados (a caixa da primeira coluna). */
export function marcar(C: Conf, aids: string[], v: boolean) {
  C.assets.forEach((a) => { if (aids.includes(a.id) && !a.locked) a._pk = v; });
}
export function excluir(C: Conf, aid: string): string | null {
  const i = C.assets.findIndex((a) => a.id === aid);
  if (i < 0) return null;
  const a = C.assets.splice(i, 1)[0]!;
  C.dirty = true;
  return `${a.nome || a.cod} saiu da carteira.`;
}

/* ---------- regras das células ---------- */
const LOW_WHY: Record<string, string> = { qtd: "a quantidade ficou ambígua no PDF; o separador de milhar pode ter sido lido como decimal.", preco: "não foi possível reconhecer bem o preço unitário; os dígitos estão borrados na digitalização.", total: "não foi possível reconhecer bem o valor total deste ativo.", vlCo: "o valor da compra aparece cortado na margem do extrato.", vlEm: "o valor de emissão aparece cortado na margem do extrato.", dtCo: "não foi possível identificar a data da compra com segurança.", dtEm: "não foi possível identificar a data de emissão com segurança.", cnpj: "o CNPJ lido não fecha os dígitos verificadores.", nome: "o nome do ativo quebrou entre linhas e pode estar incompleto.", classe: "a classificação foi inferida; o extrato não informa o tipo do ativo.", ctip: "o código CTIP está parcialmente legível.", isin: "o código ISIN está parcialmente legível." };
const ENR_SRC: Record<string, (a: CAsset) => string> = {
  cnpj: (a) => /Fundos|Previd/.test(a.classe) ? "CVM · Cadastro de fundos (dados.cvm.gov.br)" : "Receita Federal · consulta de CNPJ do emissor (BrasilAPI)",
  ctip: () => "B3 · consulta de títulos registrados na CETIP",
  isin: (a) => /Ações|ETF|FII|imobili/i.test(a.classe) ? "B3 · lista de códigos ISIN" : "ANBIMA Data · busca por código ISIN",
};
function enrOf(a: CAsset): Record<string, number> {
  if (a.locked) return {};
  if (a._enr) return a._enr;
  const e: Record<string, number> = {}, h = hsh(a.cod, 97), lw = a.low || {};
  if (a.cnpj && !lw.cnpj && h % 3 === 0) e.cnpj = 1;
  if (a.ctip && !lw.ctip && h % 4 === 1) e.ctip = 1;
  if (a.isin && !lw.isin && h % 3 === 2) e.isin = 1;
  return (a._enr = e);
}

/* matriz de campos por classe de ativo (rodada 27 da V6_23) */
export const MXC = ["RF Pós-fixado", "RF Inflação", "RF Pré-fixado", "Multimercado", "RV Brasil", "Global RV", "Global RF", "Fundos Listados", "Alternativos"];
const BASE = ["nome", "total", "inst", "fat", "instr", "emissor", "disp", "trib", "estr", "pjadm", "dispind"];
const RFL = ["venc", "rating", "prud"], GLB = ["onoff", "moeda", "cglob"];
const SPEC: Record<string, string[]> = { "RF Pós-fixado": RFL, "RF Inflação": RFL, "RF Pré-fixado": RFL, Multimercado: [], "RV Brasil": ["seg", "dy"], "Global RV": GLB, "Global RF": GLB, "Fundos Listados": ["seg", "dy"], Alternativos: ["cglob", "seg", "dy"] };
const SPECK = ["venc", "rating", "prud", "seg", "dy", "onoff", "moeda", "cglob"];
export const NEWC: [string, string][] = [["fat", "Fatores"], ["instr", "Instrumento"], ["emissor", "Emissor"], ["disp", "Disponibilidade"], ["trib", "Tributação"], ["estr", "Estrutura"], ["pjadm", "PJ/ADM"], ["dispind", "Disp. Ind."], ["venc", "Vencimento"], ["rating", "Risco/Rating"], ["prud", "Prudencial"], ["seg", "Segmento"], ["dy", "DY"], ["onoff", "On/Off"], ["moeda", "Moeda"], ["cglob", "Carteira Global"]];
const MXLBL: Record<string, string> = Object.fromEntries(NEWC.concat([["nome", "Produto"], ["total", "Posição"], ["inst", "Instituição"], ["mcls", "Classe (matriz)"]]));
const nr = (t: unknown) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
function inferCls(a: CAsset) {
  const n = nr(a.nome + " " + (a.cod || "")), c = a.classe || "";
  if (/renda fixa|caixa/i.test(c)) { if (/ipca|ntn-?b|infla|ima-?b|igp/.test(n)) return "RF Inflação"; if (/pre-?fixad|\bltn\b|ntn-?f|\bpre\b/.test(n)) return "RF Pré-fixado"; if (/cdi|selic|\blft\b|\bdi\b|pos-?fixad|poupanca/.test(n)) return "RF Pós-fixado"; return ""; }
  if (/fundos de investimento/i.test(c)) { if (/multimercado|\bfim\b|macro|long.?short/.test(n)) return "Multimercado"; if (/acoes|\bfia\b/.test(n)) return "RV Brasil"; if (/renda fixa|firf|credito|\bdi\b|referenciado/.test(n)) return "RF Pós-fixado"; return ""; }
  if (/a[çc][õo]es|renda vari/i.test(c)) return "RV Brasil";
  if (/etf|imobili/i.test(c)) return "Fundos Listados";
  if (/offshore|internacional|exterior/i.test(c)) return /bond|treasury|t-?bill|note|fixed income|renda fixa/.test(n) ? "Global RF" : "Global RV";
  if (/coe|cripto|alternativ/i.test(c)) return "Alternativos";
  return "";
}
function derive(a: CAsset) {
  const n = nr(a.nome), o: Record<string, string> = {}, put = (k: string, v: string) => { if (v && (a[k] === "" || a[k] == null)) o[k] = v; };
  put("fat", /ipca/.test(n) ? "IPCA" : /igp-?m/.test(n) ? "IGP-M" : /selic|\blft\b/.test(n) ? "Selic" : /cdi|\bdi\b/.test(n) ? "CDI" : /pre-?fixad|\bltn\b|\bpre\b/.test(n) ? "Prefixado" : "");
  const ins = (n.match(/\b(cdb|rdb|lci|lca|lc|lf|cri|cra|debentures?|tesouro|ntn-?b|ntn-?f|ltn|lft|coe|fii|etf|bdr|fic|fim|fia|bond|stock)\b/) || [])[1];
  const INSN: Record<string, string> = { debenture: "Debênture", debentures: "Debênture", tesouro: "Título público", fic: "Fundo (FIC)", fim: "Fundo multimercado", fia: "Fundo de ações", bond: "Bond", stock: "Stock" };
  put("instr", ins ? INSN[ins] || ins.toUpperCase() : /^[A-Z]{4}(3|4|5|6)\b/.test(a.cod || "") ? "Ação" : "");
  put("emissor", /tesouro|ntn|ltn|lft/.test(n) ? "Tesouro Nacional" : (String(a.nome).match(/^(?:CDB|RDB|LCI|LCA|LC|LF)\s+([A-ZÀ-Úa-zà-ú.]+(?:\s[A-Z][a-zà-ú]+)?)/) || [])[1] || "");
  put("prud", /\b(cdb|rdb|lci|lca|lc)\b/.test(n) ? "Coberto pelo FGC" : /tesouro|ntn|ltn|lft/.test(n) ? "Soberano" : /\b(cri|cra|debentures?|lf)\b/.test(n) ? "Sem FGC" : "");
  put("trib", /\b(lci|lca|cri|cra)\b|incentivad/.test(n) ? "Isento de IR (PF)" : /\b(cdb|rdb|lc|lf|debentures?)\b|tesouro|ntn|ltn|lft/.test(n) ? "IR regressivo" : /\bfii\b|imobili/.test(n) ? "Rendimentos isentos (PF)" : /\b(fic|fim|fia|fundo|multimercado)\b/.test(n) ? "Come-cotas" : "");
  const vy = String(a.nome).match(/\b(\d{2}\/\d{4})\b/) || String(a.nome).match(/(?:·|\s)(20[2-6]\d)\b/);
  put("venc", vy ? vy[1]! : "");
  if (/^Global/.test(a.mcls || "")) { put("onoff", "Offshore"); put("moeda", "USD"); }
  if (/\bfii\b|imobili/.test(n)) put("seg", "Imobiliário");
  return o;
}
function prep(a: CAsset) {
  if (a.mcls === undefined) a.mcls = inferCls(a);
  if (!a._mxd) { a._mxd = 1; const o = derive(a); Object.assign(a, o); a._mxs = Object.keys(o); }
}
type Mx = "ok" | "miss" | "off" | "ask" | "extra" | "gap" | "";
function mxState(a: CAsset, k: string): Mx {
  const C = a.mcls;
  if (!C) return SPECK.includes(k) ? "ask" : "";
  const app = BASE.includes(k) || (SPEC[C] || []).includes(k), v = a[k], has = !(v === "" || v == null);
  if (SPECK.includes(k) && !app) { if (has) return C === "Global RF" && (k === "venc" || k === "rating") ? "gap" : "extra"; return "off"; }
  if (app && !has) return "miss";
  return "ok";
}
function mxIssues(a: CAsset) {
  prep(a);
  if (!a.mcls) return { ask: 1, miss: [] as string[], extra: [] as string[], gap: [] as string[] };
  const miss: string[] = [], extra: string[] = [], gap: string[] = [];
  BASE.concat(SPECK).forEach((k) => { const s = mxState(a, k); if (s === "miss") miss.push(k); if (s === "extra") extra.push(k); if (s === "gap") gap.push(k); });
  return { ask: 0, miss, extra, gap };
}
const TIPS: Record<string, (c?: string) => string> = { off: (c) => `Não se aplica a ${c}.`, ask: () => "Defina a classe na coluna Classe (matriz) para liberar este campo.", miss: (c) => `Obrigatório para ${c}. Preencha.`, extra: (c) => `Preenchido, mas não se aplica a ${c}. Não deve ser exigido nem enviado.`, gap: () => "Possível lacuna da matriz: Global RF não tem Vencimento nem Risco/Rating na matriz atual. O dado foi mantido." };

function mxSummary(A: CAsset[]) {
  let ask = 0, miss = 0, extra = 0, gap = 0, okN = 0;
  const det: string[] = [];
  A.forEach((a) => {
    const r = mxIssues(a);
    if (r.ask) { ask++; det.push(`<li><b>${esc(a.nome || a.cod)}</b>: classe não está clara; escolha a Classe (matriz) antes de validar.</li>`); return; }
    if (r.miss.length) miss++;
    if (r.extra.length) { extra++; det.push(`<li><b>${esc(a.nome || a.cod)}</b> (${a.mcls}): ${r.extra.map((k) => MXLBL[k]).join(", ")} preenchido(s), mas não se aplica(m).</li>`); }
    if (r.gap.length) { gap++; det.push(`<li><b>${esc(a.nome || a.cod)}</b> (Global RF): ${r.gap.map((k) => MXLBL[k]).join(" e ")} no documento; possível lacuna da matriz, dado mantido.</li>`); }
    if (!r.miss.length && !r.extra.length && !r.gap.length) okN++;
  });
  return `<details class="mxsum"><summary><b>Matriz de campos por classe</b><span class="mxp ok">${okN} completo(s)</span><span class="mxp miss">${miss} com obrigatório faltando</span><span class="mxp extra">${extra} com campo que não se aplica</span><span class="mxp gap">${gap} lacuna(s) da matriz</span><span class="mxp ask">${ask} com classe a definir</span></summary>
   <p class="sub">Todas as colunas aparecem para todos os ativos; campos fora da classe ficam desabilitados. Base comum (11): Produto, Posição, Instituição, Fatores, Instrumento, Emissor, Disponibilidade, Tributação, Estrutura, PJ/ADM e Disp. Ind. Renda fixa local soma Vencimento, Risco/Rating e Prudencial; Globais somam On/Off, Moeda e Carteira Global; RV Brasil e Fundos Listados somam Segmento e DY; Alternativos somam Carteira Global, Segmento e DY; Multimercado fica só com a base.</p>
   <div class="mxleg"><span><i class="l-miss"></i>obrigatório faltando</span><span><i class="l-off"></i>não se aplica (desabilitado)</span><span><i class="l-extra"></i>preenchido mas não se aplica</span><span><i class="l-gap"></i>possível lacuna da matriz</span><span><i class="l-sug"></i>sugerido pela regra</span></div>
   ${det.length ? `<ul class="mxdet">${det.slice(0, 12).join("")}${det.length > 12 ? `<li>… e mais ${det.length - 12}.</li>` : ""}</ul>` : ""}</details>`;
}

/* conta e titular de cada ativo */
interface Link { kind: "xp" | "of" | "pdf"; lbl: string; t: { id: string; tipo: string; doc: string; nome: string }; via: string[] }
function linkOf(a: CAsset, w: Wiz): Link | null {
  const c = w.cliId ? NCLI[w.cliId] : null;
  if (!c) return null;
  const T = c.tits, off = w.cli.acctOff || {}, tit = (id: string) => T.find((t) => t.id === id) || T[0]!;
  const xpOf = (id: string) => c.accts.filter((x) => x.tit === id).sort((x, y) => +!!off[x.code] - +!!off[y.code]).map((x) => "XP-" + x.code + (off[x.code] ? " (fora da consolidação)" : ""));
  if (a.acct) { const ac = c.accts.find((x) => x.code === a.acct); return { kind: "xp", lbl: "XP-" + a.acct, t: tit(ac ? ac.tit : "t0"), via: [] }; }
  if (a.ofk) { const cn = c.conns.find((x) => x.key === a.ofk); const t = tit(cn ? cn.tit : "t0"); return { kind: "of", lbl: "Open Finance · " + ofName(cn ? cn.k : a.inst), t, via: xpOf(t.id) }; }
  const on = w.cli.ofOn || {}, cn = c.conns.find((x) => x.k === a.inst && on[x.key]), t = tit(cn ? cn.tit : "t0");
  return { kind: "pdf", lbl: "Extrato · " + (INST[a.inst] ? INST[a.inst]!.n.split(" / ")[0] : "arquivo"), t, via: xpOf(t.id) };
}

/* ---------- modelo da tabela (mesmo formato do Caso 360) ---------- */
export interface Cell { c: string; tip: string; tit: string; v: string | null; it: string; dis: boolean; ph: string; h: string | null; ro?: boolean; m?: boolean; o?: string[]; aid?: string }
export interface Row { aid: string; cls: string; html: string | null; cells: Cell[] | null; pk?: boolean; nm?: string; sg?: boolean }
export interface ColDef { k: string; l: string; cls: string; f: { t: "sel"; o: string[] } | { t: "in"; ph: string } | null }
export interface CasoData {
  headHtml: string; kpiHtml: string; cols: ColDef[]; rows: Row[]; foot: string; confTop: string[]; afterConf: string[];
  c360: string; files: { v: string; t: string }[]; pv: Record<string, string>; legs: string; gen: string; chat: string; mds?: Record<string, string>;
}

const COLS: [string, string, "t" | "d" | "n"][] = [["inst", "Instituição", "t"], ["conta", "Conta · titular", "t"], ["cod", "Código do ativo", "t"], ["cnpj", "CNPJ", "t"], ["ctip", "CTIP", "t"], ["isin", "ISIN", "t"], ["nome", "Produto · nome do ativo", "t"], ["classe", "Classificação", "t"], ["mcls", "Classe (matriz)", "t"], ["dtEm", "Data de emissão", "d"], ["vlEm", "Valor de emissão", "n"], ["dtCo", "Data da compra", "d"], ["vlCo", "Valor da compra", "n"], ["qtd", "Quantidade", "n"], ["preco", "Valor", "n"], ["total", "Posição · valor total", "n"], ...NEWC.map(([k, l]) => [k, l, "t"] as [string, string, "t"])];
const thPh = (l: string) => ([[/Código|ISIN|CTIP/i, "Código"], [/CNPJ/i, "Número"], [/^Nome/i, "Nome ou trecho"], [/^Data/i, "dd/mm/aaaa"], [/Valor|Preço/i, "Ex.: 1.000"], [/Quantidade/i, "Ex.: 100"]] as [RegExp, string][]).find(([r]) => r.test(l))?.[1] ?? "Pesquisar";
const ALBL: Record<string, string> = { nome: "Nome", cnpj: "CNPJ", ctip: "CTIP", isin: "ISIN", dtEm: "Data de emissão", vlEm: "Valor de emissão", dtCo: "Data da compra", vlCo: "Valor da compra", qtd: "Quantidade", preco: "Valor", total: "Valor total" };
export { ALBL, MXLBL, CLASSES };

function cellsOf(a: CAsset, w: Wiz, mg = false): Cell[] {
  prep(a);
  const low = a.low || {}, enr = enrOf(a), ro = !!a.locked && !mg;
  const base = (k: string, cls: string, it: string, v: string, ph: string, m = false): Cell => {
    let c = cls, tip = "";
    if (low[k]) { c += " lowc"; tip = `Baixa confiança (${low[k]}%): ${LOW_WHY[k] || "trecho do documento com baixa nitidez."} Confira no documento original.`; }
    else if (enr[k] && a[k] && a[k] === a.orig[k] && ENR_SRC[k]) { c = "enrc " + c; tip = `Obtido de outras fontes: ${ENR_SRC[k]!(a)}. Não estava no PDF; consultado em 21/10/2026.`; }
    return { c, tip, tit: "", v, it, dis: false, ph, h: null, ro, m, aid: a.id };
  };
  const txt = (k: string, cls: string, ph = "—") => base(k, cls, "text:" + k, String(a[k] ?? ""), ph);
  const date = (k: string) => base(k, "w-dt", "date:" + k, String(a[k] || ""), "");
  const mon = (k: string) => base(k, "w-num", "text:" + k, fmtMoney(a[k]), "R$ 0,00", true);
  // instituição
  const ic = instIconHtml(a.inst), doPdf = !!a.file && !a.locked && !a.ofk && !String(a.file).startsWith("man");
  const instH = a.file
    ? `<button class="instcell" data-act="pv-file" data-id="${esc(a.file)}" title="Ver o documento de origem">${doPdf ? `<span class="icw">${ic}${PDF_MARK}</span>` : ic}<span>${esc(instN(a.inst))}</span></button>`
    : `<span class="instcell" title="Incluído manualmente">${ic}<span>${esc(instN(a.inst))}</span></span>`;
  const inst: Cell = { c: a.ofk ? "ofc stick" : "stick", tip: "", tit: "", v: null, it: "", dis: false, ph: "", h: instH };
  // conta e titular
  const L = linkOf(a, w);
  let conta: Cell = { c: "w-conta", tip: "", tit: "", v: null, it: "", dis: false, ph: "", h: "—" };
  if (L) {
    const tag = L.kind === "xp" ? `<span class="ctag xp">${L.lbl}</span>` : L.kind === "of" ? `<span class="ctag of">${OF_SVG}${esc(L.lbl)}</span>` : `<span class="ctag pdf">${esc(L.lbl)}</span>`;
    const via = L.kind !== "xp" ? (L.via.length ? `<small class="cvia" title="Ligada pelo mesmo ${L.t.tipo} às contas XP do titular">↳ vinculada a ${L.via.join(", ")}</small>` : `<small class="cvia no">sem conta XP deste titular</small>`) : "";
    conta = { ...conta, tit: L.t.id, h: `<div class="cbox">${tag}<button type="button" class="cdoc" data-act="tit-q" data-v="${esc(L.t.doc)}" title="Filtrar pelo ${L.t.tipo} ${esc(L.t.doc)} · ${esc(L.t.nome)}"><i>${L.t.tipo}</i>${esc(L.t.doc)}</button>${via}</div>` };
  }
  const nome = txt("nome", "w-nome", "");
  if (a.emissor && !nome.tip) nome.tip = `Emissor: ${a.emissor}.`;
  const clsOpts = CLASSES.includes(a.classe) ? CLASSES : [a.classe, ...CLASSES];
  const classe: Cell = { ...base("classe", "w-cls", "sel:classe", a.classe, ""), o: clsOpts, dis: ro };
  const mcls: Cell = { c: "w-mcls" + (a.mcls ? "" : " mx-askc"), tip: a.mcls ? "" : "Classe não está clara. Escolha antes de validar.", tit: "", v: a.mcls || "", it: "sel:mcls", dis: ro, ph: "", h: null, ro, o: ["", ...MXC], aid: a.id };
  const total = mon("total");
  const qtd = base("qtd", "w-num", "number:qtd", vazio(a.qtd) ? "" : String(a.qtd), "");
  [nome, total].forEach((c, i) => { const k = i ? "total" : "nome"; if (a.mcls && mxState(a, k) === "miss") { c.c = "mx-miss " + c.c; c.tip = c.tip || `Obrigatório para ${a.mcls}.`; } });
  const mx = NEWC.map(([k]): Cell => {
    const st = mxState(a, k), dis = st === "off" || st === "ask" || st === "extra" || st === "gap", v = a[k] == null ? "" : String(a[k]), sug = (a._mxs || []).includes(k) && v !== "";
    const tip = st === "ok" ? (sug ? "Sugerido pela regra a partir do nome do ativo; confira." : "") : (TIPS[st] || (() => ""))(a.mcls);
    return { c: `w-mx mx-${st}${sug ? " mx-sug" : ""}`, tip, tit: "", v, it: "text:" + k, dis, ph: st === "off" ? "não se aplica" : st === "ask" ? "defina a classe" : "—", h: null, ro, aid: a.id };
  });
  const sel: Cell = { c: "selc", tip: "", tit: "", v: null, it: "", dis: false, ph: "", h: a.locked ? `<span class="lkb" title="Posição da conta XP, já conferida e sem edição">XP-${esc(a.acct)}</span>` : "" };
  return [sel, inst, conta, { c: "", tip: "", tit: "", v: null, it: "", dis: false, ph: "", h: `<code>${esc(a.cod)}</code>` }, txt("cnpj", "w-id"), txt("ctip", "w-ct"), txt("isin", "w-id"), nome, classe, mcls, date("dtEm"), mon("vlEm"), date("dtCo"), mon("vlCo"), qtd, mon("preco"), total, ...mx];
}

/* prévia do documento (mockPage da V6_23) */
function mockPage(C: Conf, f: CFile, w: Wiz) {
  const dn = f.manual ? "Inclusão manual" : docName(f);
  let rows = C.assets.filter((a) => a.file === f.id).map((a) => a.orig as unknown as CAsset);
  if (!rows.length && !f.real && !semPosicao(f)) rows = C.assets.filter((a) => a.inst === f.inst).map((a) => a.orig as unknown as CAsset);
  const tot = sumA(rows), I = INST[f.inst]!;
  return `<div class="pdfpage ${f.ext !== "pdf" ? "sheet" : ""}"><div class="pp-h" style="border-color:${I.c}">${instIconHtml(f.inst)}<div><b>${esc(I.n)}</b><small>${esc(dn)}</small></div></div>
   <div class="pp-meta"><span>Cliente: ${esc(w.cli.nome || "Marina Duarte")}</span><span>Data-base: ${w.date.split("-").reverse().join("/")}</span></div>
   ${rows.length ? `<table class="pp-t"><thead><tr><th>Ativo</th><th>Qtd.</th><th>Preço</th><th>Valor</th></tr></thead><tbody>${rows.map((a) => `<tr data-pa="${a.id}" title="Ver este ativo na tabela"><td>${esc(a.nome)}</td><td>${fmtN(a.qtd)}</td><td>${fmtN(a.preco)}</td><td>${fmtN(a.total)}</td></tr>`).join("")}<tr class="pp-tot"><td colspan="3">Total</td><td>${fmtN(+tot.toFixed(2))}</td></tr></tbody></table>` : `<div class="pp-lines">${"<i></i>".repeat(9)}</div><p class="pp-note">${/informe/.test(baseTxt(dn)) ? "Informe de rendimentos financeiros · ano-calendário 2025." : "Sem posições a extrair neste documento."}</p>`}
   <div class="pp-f">Página 1 de 1 · ${esc(f.name)}</div></div>`;
}
function preview(C: Conf, f: CFile, w: Wiz) {
  const pg = mockPage(C, f, w);
  const inner = f.url ? `<object data="${f.url}" type="application/pdf" class="pvobj" aria-label="${esc(f.name)}">${pg}</object>` : pg;
  return PV_PRE + inner + PV_CLOSE + PV_TOOLS;
}

/* relatório gerado (genReport da V6_23) */
let d3n = 0;
export function shade(hex: string, f: number) { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f)))); return `rgb(${c.join(",")})`; }
export function donut3d(segs: [string, number, string][], title: string) {
  const id = "d3n" + ++d3n, live = segs.filter((s) => s[1] > 0), tot = live.reduce((s, x) => s + x[1], 0) || 1, R = 72, SW = 32, CC = 2 * Math.PI * R;
  const ring = (f: (c: string) => string, extra?: boolean) => { let off = 0; return live.map(([n, v, col], k) => { const L = v / tot * CC, el = `<circle ${extra ? `class="d3seg" data-seg="${k}" ` : ""}cx="105" cy="100" r="${R}" fill="none" stroke="${f(col)}" stroke-width="${SW}" stroke-dasharray="${L.toFixed(2)} ${(CC - L).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 105 100)">${extra ? `<title>${esc(n)}: ${pct1(v, tot)}</title>` : ""}</circle>`; off += L; return el; }).join(""); };
  const depth = [10, 7, 4].map((dy, i) => `<g transform="translate(0 ${dy})">${ring((c) => shade(c, 0.42 + i * 0.08))}</g>`).join("");
  return `<svg viewBox="0 0 210 220" width="210" height="220" role="img" aria-label="Gráfico ${esc(title.toLowerCase())}"><defs>
    <linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="12" x2="0" y2="188"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>
    <filter id="${id}s" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="6" stdDeviation="5" flood-color="#000" flood-opacity=".35"/></filter></defs>
    <ellipse cx="105" cy="205" rx="78" ry="9" fill="#000" opacity=".22"/>
    <g filter="url(#${id}s)">${depth}${ring((c) => c, true)}<circle cx="105" cy="100" r="${R}" fill="none" stroke="url(#${id}g)" stroke-width="${SW}" pointer-events="none"/></g>
    <circle cx="105" cy="100" r="${R - SW / 2}" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="2"/><circle cx="105" cy="100" r="${R + SW / 2}" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width="1.5"/></svg>`;
}
export function genReport(A: CAsset[], w: Wiz) {
  const tot = sumA(A), fin = sumA(A.filter((a) => !["Imóveis", "Participações"].includes(a.classe)));
  const by = (key: "classe" | "inst") => { const m: Record<string, number> = {}; A.forEach((a) => { m[a[key]] = (m[a[key]] || 0) + (+a.total || 0); }); return Object.entries(m).sort((x, y) => y[1] - x[1]); };
  const cls = by("classe"), ins = by("inst"), usd = sumA(A.filter((a) => a.classe === "Offshore" || /usd/i.test(a.nome))), max = cls.length ? cls[0]![1] || 1 : 1;
  const segI: [string, number, string][] = ins.map(([k, v]) => [instN(k), v, INST[k]?.c ?? "#9aa0ad"]), segM: [string, number, string][] = [["BRL", tot - usd, "#5fa463"], ["USD", usd, "#e2cb1a"]];
  const secs = ins.map(([k]) => {
    const L = A.filter((a) => a.inst === k), g: Record<string, CAsset[]> = {};
    L.forEach((a) => (g[a.classe] = g[a.classe] || []).push(a));
    const dd = (v: unknown) => v ? String(v).split("-").reverse().join("/") : "—", lw = (a: CAsset, f: string) => a.low && a.low[f] ? '<sup class="lw">*</sup>' : "", mv = (a: CAsset, f: string) => a[f] === "" || a[f] == null ? "—" : fmtMoney(a[f]) + lw(a, f);
    const rows = Object.entries(g).map(([c, l]) => `<tr class="cls"><td colspan="7">${esc(c)}</td></tr>` + l.map((a) => `<tr><td><b class="an">${esc(a.nome || "—")}</b><small>${esc(a.cod || "")}${a.file ? "" : " · incluído manualmente"}</small></td><td>${a.cnpj ? `<small>CNPJ ${esc(a.cnpj)}</small>` : ""}${a.isin ? `<small>ISIN ${esc(a.isin)}</small>` : ""}${a.ctip ? `<small>CTIP ${esc(a.ctip)}</small>` : ""}${!a.cnpj && !a.isin && !a.ctip ? "—" : ""}</td><td><small>${dd(a.dtEm)}</small><small>${mv(a, "vlEm")}</small></td><td><small>${dd(a.dtCo)}</small><small>${mv(a, "vlCo")}</small></td><td class="num">${fmtN(a.qtd)}${lw(a, "qtd")}</td><td class="num">${mv(a, "preco")}</td><td class="num"><b>${fmtMoney(a.total)}</b></td></tr>`).join("")).join("");
    return `<div class="inst-sec"><div class="ih">${instIconHtml(k)}<div><b>${esc(instN(k))}</b><small>${esc(INST[k]?.kind ?? "")} · ${L.length} ativo(s)</small></div></div><table class="tbl"><thead><tr><th>Ativo</th><th>Identificação</th><th>Emissão</th><th>Compra</th><th class="num">Quantidade</th><th class="num">Preço</th><th class="num">Valor (BRL)</th></tr></thead><tbody>${rows}<tr class="sum"><td colspan="6">Subtotal ${esc(instN(k))}</td><td class="num">${fmtMoney(sumA(L))}</td></tr></tbody></table></div>`;
  }).join("");
  return `<article class="paper genpaper"><div class="hd"><svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" fill="none" stroke="#5fb8b2" stroke-width="3"/><path d="M20 3a17 17 0 0 1 17 17" fill="none" stroke="#e6c400" stroke-width="3"/><path d="M14 27V15l6-4 6 4v12" fill="none" stroke="#1b2340" stroke-width="2.5"/></svg>
    <div><h2>Relatório de consolidação patrimonial</h2><div class="meta"><b>${esc(w.cli.nome || "Marina Duarte")}</b>${w.cli.doc ? " · CPF/CNPJ " + esc(w.cli.doc) : ""}${w.cli.cod ? " · código XP " + esc(w.cli.cod) : ""}</div><div class="meta">Data-base <b>${w.date.split("-").reverse().join("/")}</b> · moeda de apresentação <b>BRL</b> · câmbio USD/BRL 5,52 · consultor Gabriel Bordes · ${esc((w.cli.op || "").replace(" (B2B)", ""))}</div></div><span class="draft">Rascunho · antes da validação</span></div>
    <div class="kpis"><div><small>Patrimônio total</small><b>${fmtMoney(tot) || "R$ 0,00"}</b></div><div><small>Ativos financeiros</small><b>${fmtMoney(fin) || "R$ 0,00"}</b><span>${pct1(fin, tot)} do total</span></div><div><small>Rentabilidade no mês</small><b>1,10%</b><span>CDI 0,87%</span></div><div><small>Rentabilidade no ano</small><b>10,21%</b><span>CDI 7,21%</span></div></div>
    <div class="sec">Alocação consolidada</div>
    <div class="alloc"><div>${cls.map(([c, v]) => `<div class="al"><span>${esc(c)}</span><span><span class="bb" style="display:block;width:${Math.max(4, v / max * 100)}%;background:${CLS_COLOR[c] || "#9aa0ad"}"></span></span><span class="v">${fmtMoney(v)}</span><span class="p">${pct1(v, tot)}</span></div>`).join("")}</div>
      <div class="donut"><div class="d3wrap">${donut3d(segI, "por instituição")}<div class="d3c"><b>${segI.length}</b><small>instituições</small></div></div><div class="legend">${segI.map((b) => `<i style="background:${b[2]}"></i><span>${esc(b[0])}</span><b>${pct1(b[1], tot)}</b>`).join("")}</div></div>
      <div class="donut"><div class="d3wrap">${donut3d(segM, "por moeda")}<div class="d3c"><b>${pct1(usd, tot)}</b><small>em dólar</small></div></div><div class="legend">${segM.map((b) => `<i style="background:${b[2]}"></i><span>${b[0]}</span><b>${pct1(b[1], tot)}</b>`).join("")}</div></div></div>
    <div class="sec">Posições por instituição</div>${secs}
    ${A.some((a) => a.low && Object.keys(a.low).length) ? '<p style="margin-top:18px;font-size:11.5px;color:#c9374a">* Campo com leitura de baixa confiança, ainda não conferido.</p>' : ""}<p style="margin-top:24px;font-size:11.5px;color:#6a7080">Gerado a partir da conferência de ativos. Ativos em USD convertidos pela PTAX de venda da data-base. Rentabilidades calculadas após a validação.</p></article>`;
}

const saveTxt = (C: Conf) => C.dirty ? "● Alterações não salvas" : C.savedAt ? `Salvo às ${C.savedAt}` : "";

/** Gera o modelo do Caso 360 a partir da conferência. `__VIS__` é trocado pelo número de linhas visíveis. */
/** `mg`: tabela "incluir e excluir linhas" do Relatório de agregação (contas XP também editáveis). */
export function casoDe(C: Conf, w: Wiz, mg = false): CasoData {
  const A = C.assets;
  const instVals = [...new Set(A.map((a) => instN(a.inst)))].sort((x, y) => x.localeCompare(y, "pt-BR"));
  const cols: ColDef[] = [{ k: "", l: "", cls: "selc", f: null }, ...COLS.map(([k, l, t]): ColDef => ({ k, l, cls: (t === "n" ? "num" : "") + " ", f: k === "inst" ? { t: "sel", o: ["Todos", ...instVals] } : { t: "in", ph: thPh(l) } }))];
  const rows: Row[] = A.map((a) => ({ aid: a.id, cls: a.locked && !mg ? "locked" : "", html: null, cells: cellsOf(a, w, mg), pk: !!a._pk, nm: a.nome || a.cod || "ativo", sg: !!a._sugg }));
  // chips de instituição
  const m: Record<string, number> = {};
  A.forEach((a) => { m[a.inst] = (m[a.inst] || 0) + 1; });
  const chips = Object.keys(m).sort((a, b) => m[b]! - m[a]! || instN(a).localeCompare(instN(b))).map((k) => `<button type="button" class="ichip  " data-act="inst-chip" data-k="${k}" aria-pressed="false" title="Mostrar na tabela">${instIconHtml(k)}${esc(instN(k))} · <b>${m[k]}</b></button>`).join("");
  // titulares e contas
  const c = w.cliId ? NCLI[w.cliId] : null;
  let titq = "";
  if (c) {
    const ct = A.map((a) => rows.find((r) => r.aid === a.id)!.cells![2]!.h || "");
    const n = (v: string) => ct.filter((h) => h.includes(v)).length;
    const off = w.cli.acctOff || {};
    titq = `<div class="titq" role="group" aria-label="Filtrar por titular e conta"><span class="tql">Titular / conta</span><button type="button" class="tqc all on" data-act="tit-q" data-v="" aria-pressed="true">Todos<em>${A.length}</em></button>`
      + c.tits.map((t) => `<button type="button" class="tqc  " data-act="tit-q" data-v="${esc(t.doc)}" aria-pressed="false"><i>${t.tipo}</i>${esc(t.nome.split(/\s+/)[0])} · ${esc(t.doc)}<em>${n(t.doc)}</em></button>`).join("")
      + c.accts.filter((x) => !off[x.code]).map((x) => `<button type="button" class="tqc xpc " data-act="tit-q" data-v="XP-${x.code}" aria-pressed="false">XP-${x.code}<em>${n("XP-" + x.code)}</em></button>`).join("") + "</div>";
  }
  if (mg) {
    const h = `<div class="chead"><div><h2>Ativos extraídos · incluir e excluir linhas</h2><p class="sub" id="mgSub">__VIS__ de ${A.length} ativos</p></div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span id="saveState2" class="muted" style="font-size:12.5px;font-weight:700">${saveTxt(C)}</span><button class="btn pri" data-act="assets-save">Salvar</button></div></div>`;
    return { headHtml: "", kpiHtml: "", cols, rows, foot: "", confTop: [h, mxSummary(A), chips, ""], afterConf: [], c360: "", files: [], pv: {}, legs: "", gen: "", chat: "" };
  }
  const chead = `<div class="chead"><div><h2>Ativos extraídos</h2><p class="sub" id="atSub">__VIS__ de ${A.length} ativos</p></div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span id="saveState" class="muted" style="font-size:12.5px;font-weight:700" aria-live="polite">${saveTxt(C)}</span><button class="btn" data-act="add-asset1">+ Adicionar ativo</button><button class="btn pri" data-act="assets-save">Salvar</button></div></div>`;
  const files = C.files.map((f, i) => { const k = A.filter((a) => a.file === f.id).length; return { v: f.id, t: `${i + 1}. ${f.name} · ${instN(f.inst)}${k ? ` · ${k} ativo${k === 1 ? "" : "s"}` : ""}` }; });
  const pv: Record<string, string> = {}, mds: Record<string, string> = {};
  C.files.forEach((f) => { pv[f.id] = preview(C, f, w); if (f.md) mds[f.id] = f.md; });
  return { headHtml: "", kpiHtml: "", cols, rows, foot: "", confTop: [chead, mxSummary(A), chips, titq], afterConf: [`<section class="panel mt" id="pctSec">${pctHTML(C, w)}</section>`], c360: "", files, pv, legs: "", gen: genReport(A, w), chat: "", mds };
}

/* ---------- Visão geral da carteira (overviewHTML + pctHTML da V6_23) ---------- */
export const fmtShort = (n: number) => n >= 1e6 ? "R$ " + (n / 1e6).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " mi" : n >= 1e3 ? "R$ " + Math.round(n / 1e3).toLocaleString("pt-BR") + " mil" : fmtMoney(n) || "R$ 0,00";
const LIQ: [string, string][] = [["D+0", "#1f1f1e"], ["D+1 a D+30", "#e2c11a"], ["Acima de D+30", "#8a8a84"], ["No vencimento", "#cfd0cb"]];
export const liqOf = (a: CAsset) => {
  const n = (a.nome || "") + " " + (a.cod || ""), c = a.classe || "";
  if (/Caixa|Saldo/i.test(c + n) || /Selic/i.test(n)) return "D+0";
  if (/Imóveis|Participações|Previdência/.test(c) || /Crédito|Previd/i.test(n)) return "Acima de D+30";
  if (c === "Renda fixa" && !/Tesouro/i.test(n)) return "No vencimento";
  if (c === "COE") return "No vencimento";
  return "D+1 a D+30";
};
function pctBase(A: CAsset[]) {
  const tot = sumA(A);
  const by = (k: "classe" | "inst") => { const m: Record<string, number> = {}; A.forEach((a) => { m[a[k]] = (m[a[k]] || 0) + (+a.total || 0); }); return Object.entries(m).sort((x, y) => y[1] - x[1]); };
  const usd = sumA(A.filter((a) => a.classe === "Offshore" || /usd/i.test(a.nome || "")));
  type Seg = [string, number, string, string?];
  const cls: Seg[] = by("classe").map(([c, v]) => [c, v, CLS_COLOR[c] || "#9aa0ad"]), ins: Seg[] = by("inst").map(([k, v]) => [instN(k), v, INST[k]?.c ?? "#9aa0ad", k]);
  const moe: Seg[] = ([["Real (BRL)", tot - usd, "#2f6fd6"], ["Dólar (USD)", usd, "#e9c92b"]] as Seg[]).filter((s) => s[1] > 0);
  const box = (title: string, segs: Seg[], k: string | null, center: string, sub: string) => `<div><h3>${title}</h3><div class="pcbox"><div class="d3wrap">${donut3d(segs as [string, number, string][], title)}<div class="d3c"><b>${center}</b><small>${sub}</small></div></div><div class="pleg">${segs.map((s) => { const inner = `<i style="background:${s[2]}"></i><span class="plname">${s[3] ? instIconHtml(s[3]) : ""}<span>${esc(s[0])}</span></span><em>${fmtMoney(s[1])}</em><b>${pct1(s[1], tot)}</b>`; return k ? `<button class="plrow" data-act="pct-filter" data-k="${k}" data-v="${esc(s[0])}" title="Filtrar a tabela por ${esc(s[0])}">${inner}</button>` : `<div class="plrow">${inner}</div>`; }).join("")}</div></div></div>`;
  return `<h2>Percentual dos ativos</h2><p class="sub">Distribuição de ${fmtMoney(tot) || "R$ 0,00"} por classificação, instituição e moeda. Toque numa linha para filtrar a tabela.</p><div class="pctgrid">${box("Por classificação", cls, "classe", fmtShort(tot), `${cls.length} classes`)}${box("Por instituição", ins, "inst", String(ins.length), "instituições")}${box("Por moeda", moe, null, pct1(usd, tot), "em dólar")}</div>`;
}
export function pctHTML(C: Conf, w: Wiz) {
  const A = C.assets, tot = sumA(A) || 0;
  if (!A.length) return pctBase(A);
  const fileConfOf = (fid: string | null) => { const f = w.bulk?.files.find((x) => x.id === fid); return f && typeof f.conf === "number" ? f.conf : null; };
  const xpT = sumA(A.filter((a) => a.inst === "xp")), oth = tot - xpT;
  const insts = [...new Set(A.map((a) => a.inst).filter((k) => k && INST[k]))];
  const ext = insts.filter((k) => k !== "xp");
  const nCls = new Set(A.map((a) => a.classe)).size;
  const confs = C.files.map((f) => [f, fileConfOf(f.id)] as const).filter((x) => x[1] != null && A.some((a) => a.file === x[0].id));
  const score = confs.length ? Math.round(confs.reduce((s, x) => s + (x[1] as number), 0) / confs.length) : null;
  const lowA = A.filter((a) => Object.keys(a.low || {}).length).length;
  const ring = (v: number) => { const r = 22, c = 2 * Math.PI * r, col = v >= 90 ? "#2f9e5b" : v >= 75 ? "#d99a00" : "#d23f31"; return `<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="${r}" fill="none" stroke="var(--line2)" stroke-width="5"/><circle cx="28" cy="28" r="${r}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c * v / 100} ${c}" transform="rotate(-90 28 28)"/><text x="28" y="33" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${v}</text></svg>`; };
  const nXp = new Set(A.filter((a) => a.inst === "xp").map((a) => a.acct || "x")).size;
  const kpi = `<div class="ovk">
    <div class="ovt dark"><small>Patrimônio total</small><b class="big">${fmtMoney(tot)}</b><span>${xpT ? `XP ${fmtShort(xpT)} · Outras IFs ${fmtShort(oth)}` : `Tudo fora da XP · ${insts.length} instituição(ões)`}</span></div>
    <div class="ovt"><small>Ativos</small><b class="big">${A.length}</b><span>${nCls} classes de ativo</span></div>
    <div class="ovt"><small>IFs identificadas</small><b class="mid">${ext.length} externa${ext.length === 1 ? "" : "s"}${insts.includes("xp") ? ` + ${nXp} conta${nXp > 1 ? "s" : ""} XP` : ""}</b><span>${insts.map((k) => esc(INST[k]!.n.split(" / ")[0])).join(" · ")}</span></div>
    <div class="ovt score"><small>Score de leitura</small><div class="sc">${score != null ? ring(score) : '<b class="mid">—</b>'}<span><b class="${lowA ? "warn" : ""}">${lowA} ativo${lowA === 1 ? "" : "s"}</b> com baixa confiança de leitura<em>Média da confiança dos extratos lidos</em></span></div></div></div>`;
  const by: Record<string, CAsset[]> = {};
  A.forEach((a) => { const k = a.locked && a.acct ? "xp|" + a.acct : a.inst && INST[a.inst] ? a.inst : "_"; (by[k] = by[k] || []).push(a); });
  const cards = Object.entries(by).sort((x, y) => (+y[0].startsWith("xp|") - +x[0].startsWith("xp|")) || sumA(y[1]) - sumA(x[1])).map(([k, L]) => {
    const v = sumA(L), pc = v / (tot || 1) * 100;
    const fc = [...new Set(L.map((a) => a.file))].map(fileConfOf).filter((x): x is number => x != null);
    const sc = fc.length ? Math.round(fc.reduce((s, x) => s + x, 0) / fc.length) : null;
    const acc = k.startsWith("xp|") ? k.slice(3) : null;
    if (acc) {
      const tp = (C.files.find((f) => f.id === "xpacc-" + acc)?.name || "").split(" · ")[1] || "Conta XP";
      return `<button class="ovif acc" data-act="pct-filter" data-k="inst" data-v="XP Investimentos" title="Filtrar a tabela pelas contas XP"><div class="oh">${instIconHtml("xp")}<b>XP-${acc}</b><small class="acctp">${esc(tp)}</small></div><div class="ov">${fmtMoney(v)}</div><div class="om"><span>${L.length} ativo${L.length > 1 ? "s" : ""} · ${pct1(v, tot)}</span><em class="xpb">Posição XP</em></div><div class="obar"><i style="width:${Math.max(2, pc)}%"></i></div></button>`;
    }
    const nm = INST[k] ? INST[k]!.n : "";
    return `<button class="ovif" data-act="pct-filter" data-k="inst" data-v="${esc(nm)}" title="Filtrar a tabela por ${esc(nm)}"><div class="oh">${INST[k] ? instIconHtml(k) : ""}<b>${esc(INST[k] ? nm : "Sem instituição")}</b></div><div class="ov">${fmtMoney(v)}</div><div class="om"><span>${L.length} ativo${L.length > 1 ? "s" : ""} · ${pct1(v, tot)}</span>${k === "xp" ? '<em class="xpb">Posição XP</em>' : sc != null ? `<em class="scb ${sc >= 90 ? "ok" : sc >= 75 ? "mid" : "low"}" title="Confiança média de leitura">${sc}%</em>` : ""}</div><div class="obar"><i style="width:${Math.max(2, pc)}%"></i></div></button>`;
  }).join("");
  const lq: Record<string, number> = {};
  A.forEach((a) => { const l = liqOf(a); lq[l] = (lq[l] || 0) + (+a.total || 0); });
  const liq = `<div class="ovliq"><h3>Patrimônio por liquidez</h3><p class="sub">Prazo para o dinheiro voltar à conta, estimado pelo tipo de ativo.</p><div class="lqbar" role="img" aria-label="Distribuição por liquidez">${LIQ.map(([l, c]) => lq[l] ? `<i style="width:${lq[l]! / (tot || 1) * 100}%;background:${c}" title="${l}: ${pct1(lq[l]!, tot)}"></i>` : "").join("")}</div>
    <div class="lqrows">${LIQ.map(([l, c]) => `<div class="lqr"><span><i style="background:${c}"></i>${l}</span><b>${fmtMoney(lq[l] || 0)}</b><em>${pct1(lq[l] || 0, tot)}</em><div class="obar"><i style="width:${(lq[l] || 0) / (tot || 1) * 100}%;background:${c}"></i></div></div>`).join("")}</div>
    <p class="lqnote">${(lq["D+0"] || 0) / (tot || 1) < 0.05 ? "Menos de 5% com resgate imediato: confirme com o cliente se há reserva de emergência em outra conta." : `${pct1((lq["D+0"] || 0) + (lq["D+1 a D+30"] || 0), tot)} pode virar caixa em até 30 dias.`}</p></div>`;
  return `<h2>Visão geral da carteira</h2><p class="sub">Resumo dos ativos desta conferência. Toque numa instituição para filtrar a tabela.</p>${kpi}<div class="ovifs">${cards}</div>` + `<div class="ovsep"></div>` + pctBase(A) + `<div class="ovsep"></div>` + liq;
}
