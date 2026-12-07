/* Motor do Envio em lote (etapa 2 do Novo caso), portado da V6_23:
 * expand (descompacta .zip), analyze (lê o arquivo, identifica instituição e documento, aponta erros e alertas),
 * fixInst (corrige a instituição quando o texto só cita outra como nome de ativo) e a simulação do botão Simular.
 * Diferença documentada: a V6 também mandava o arquivo para OCR/Markdown por um agente no servidor;
 * o site estático não tem servidor, então a leitura fica no navegador (texto do PDF, planilha e CSV). */
import { INST } from "../data";
import { DOC_SYN, ERR_GUIDE, EXEMPLO, KEY_FN, KEY_TXT, KX } from "./dados";
import { bulk, mut, novoBulk, wiz } from "./estado";
import type { BFile, Bulk } from "./tipos";

export const BULK_ACCEPT = ["pdf", "xls", "xlsx", "csv", "txt"];
export const IMG_EXT = ["jpg", "jpeg", "png", "heic", "webp", "gif", "bmp"];
export const ARCH_OTHER = ["rar", "7z", "tar", "gz", "tgz"];
export const MOEDAS = ["BRL", "USD", "EUR", "GBP", "CHF"];
export { ERR_GUIDE };

export const extOf = (n: string) => { const p = n.toLowerCase().split("."); return p.length > 1 ? p.pop()! : ""; };
export const fmtSize = (n: number) => n < 1024 ? n + " B" : n < 1048576 ? Math.round(n / 1024) + " KB" : (n / 1048576).toFixed(1).replace(".", ",") + " MB";
export const baseTxt = (s: string) => [...s].map((ch) => ch.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase() || ch).join("");
export const moedaDe = (f: BFile) => f.moeda || (["avenue", "ibkr", "jpm"].includes(f.inst || "") ? "USD" : "BRL");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toks = (name: string) => baseTxt(name).split(/[^a-z0-9]+/).filter(Boolean);

type Toast = (t: string, s?: string) => void;
let toastFn: Toast = () => {};
/** A tela registra aqui a função de aviso (toast) do Consultor. */
export const setToast = (f: Toast) => { toastFn = f; };

function addEntry(b: Bulk, o: Partial<BFile> & Pick<BFile, "name" | "ext" | "size" | "status" | "msg">): BFile {
  b.seq++;
  const f: BFile = { id: "f" + b.seq, n: b.seq, from: null, inst: null, doc: null, conf: null, read: false, born: Date.now(), ...o };
  b.files.push(f);
  return f;
}
const tick = () => mut(() => {});

export function fileMonth(fn: string): string | null {
  let m = fn.match(/(20\d{2})[-_. ]?(0[1-9]|1[0-2])(?![0-9])/);
  if (m) return m[1] + "-" + m[2];
  m = fn.match(/(?:^|[^0-9])(0[1-9]|1[0-2])[-_. ](20\d{2})/);
  if (m) return m[2] + "-" + m[1];
  return null;
}

export function guessDoc(inst: string, tk: string[], tx: string): { i: number; inferred: boolean } {
  const docs = INST[inst]!.docs;
  let best = -1, bs = 0;
  docs.forEach((d, i) => {
    const dn = baseTxt(String(d[0]));
    let s = 0;
    for (const g in DOC_SYN) {
      const syn = DOC_SYN[g]!;
      if (dn.includes(g) || syn.some((w) => dn.includes(w))) {
        if (syn.some((w) => tk.includes(w))) s += 2;
        else if (syn.some((w) => tx.includes(w))) s += 1;
      }
    }
    if (s > bs) { bs = s; best = i; }
  });
  if (best < 0) { best = docs.findIndex((d) => d[1]); if (best < 0) best = 0; return { i: best, inferred: true }; }
  return { i: best, inferred: false };
}

export function docChecks(text: string): { isStmt: boolean; n: number; dbase: string | null } {
  const t = String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const isStmt = /extrato|posicao|posicao consolidada|carteira|saldo|investimento|aplica|rentabilidade|custodia|patrimonio|statement|portfolio|holdings|account summary|brokerage/.test(t);
  const KW = /\b(cdb|rdb|lci|lca|lc|lf|cri|cra|debentures?|tesouro|ntn-?[bf]?|lft|ltn|fundo|fic|fim|fia|fii|acoes|acao|etf|bdr|coe|previdencia|pgbl|vgbl|poupanca|bond|treasury|equity|stock|shares)\b/g;
  const isin = (String(text).match(/\bBR[A-Z0-9]{9}\d\b/g) || []).length, tickN = (String(text).match(/\b[A-Z]{4}(?:3|4|5|6|11|3[1-5])\b/g) || []).length;
  const lines = String(text).split(/\n|(?=\s(?:CDB|LCI|LCA|Tesouro|TESOURO|Fundo|FUNDO|CRI|CRA|DEB)\b)/);
  let n = 0;
  lines.forEach((l) => { const L = l.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(); if ((L.match(KW) || []).length && /\d{1,3}(?:\.\d{3})*,\d{2}/.test(l)) n++; });
  n = Math.max(n, isin, Math.min(tickN, 60));
  const dm = String(text).match(/(?:data[- ]?base|posi[cç][aã]o em|refer[eê]ncia|em)\s*:?\s*(\d{2})\/(\d{2})\/(20\d{2})/i);
  return { isStmt, n, dbase: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : null };
}

/* ---- fixInst: a instituição citada só como nome de ativo (ex.: "CDB BTG") não conta ---- */
const ASSETCTX = /^[\s.:-]{0,3}(pn|on|unit|units|s\.?a\.?\s*(pn|on)?|preferencial|ordinaria|fi\b|fic|fia|fim|fii|fidc|fundo|cdb|lci|lca|lf|deb|prev|multimercado|renda fixa|referenciado|acoes|[a-z]{4}\d)/;
const ASSETPRE = /(cdb|lci|lca|lf|fundo|fic|fi|acoes|acao|debenture|cri|cra|coe)\s+$/;
function hits(tx: string, w: string) {
  let n = 0, i = -1;
  while ((i = tx.indexOf(w, i + 1)) >= 0) {
    const after = tx.slice(i + w.length, i + w.length + 16), before = tx.slice(Math.max(0, i - 12), i);
    if (ASSETCTX.test(after) || ASSETPRE.test(before)) continue;
    n++;
  }
  return n;
}
export function fixInst(x: BFile) {
  if (!x.read || !x.txs) return;
  const tx = x.txs, head = tx.slice(0, 2500), S: Record<string, number> = {};
  Object.keys(KEY_TXT).forEach((k) => {
    const W2 = KEY_TXT[k]!.concat(KX[k] || []);
    let sc = 0;
    W2.forEach((w) => { sc += hits(tx, w) + 2 * hits(head, w); });
    if ((KEY_FN[k] || []).some((w) => (x.toks || []).includes(w))) sc += 6;
    S[k] = sc;
  });
  const best = Object.keys(S).sort((a, b) => S[b]! - S[a]!)[0];
  if (!best || !S[best] || best === x.inst || S[best]! <= (S[x.inst || ""] || 0)) return;
  const old = x.inst, oldDoc = old && x.doc != null ? INST[old]?.docs[x.doc]?.[0] : undefined;
  x.inst = best;
  x.doc = guessDoc(best, x.toks || [], x.txs).i;
  if (old && INST[old]) x.msg = String(x.msg).split(INST[old].n).join(INST[best]!.n);
  // a V6 trocava só o nome da instituição; trocamos também o documento citado na mensagem
  const newDoc = INST[best]!.docs[x.doc]?.[0];
  if (oldDoc && newDoc) x.msg = x.msg.split(String(oldDoc).toLowerCase()).join(String(newDoc).toLowerCase());
}

/* ---- leitura do conteúdo (bibliotecas carregadas só quando precisa) ---- */
async function loadZip() { return (await import("jszip")).default; }
async function pdfText(buf: ArrayBuffer): Promise<{ text: string; pages: number }> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
  let out = "";
  const n = Math.min(doc.numPages, 20);
  for (let i = 1; i <= n; i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    out += c.items.map((it) => ("str" in it ? it.str : "")).join(" ") + "\n";
  }
  return { text: out, pages: doc.numPages };
}

async function expand(b: Bulk, f: File, from: string | null, depth: number): Promise<void> {
  const ext = extOf(f.name);
  if (ext === "zip") {
    const z = addEntry(b, { name: f.name, from, ext, size: f.size, status: "unzip", msg: "Descompactando o arquivo…" });
    b.zipOpen[f.name] = true;
    tick(); await sleep(500);
    try {
      const JSZip = await loadZip();
      const zz = await JSZip.loadAsync(f);
      const ents = Object.values(zz.files).filter((e) => !e.dir && !/(^|\/)__MACOSX\//.test(e.name) && !/(^|\/)\.[^/]*$/.test(e.name));
      if (!ents.length) { Object.assign(z, { status: "err", msg: "Arquivo compactado vazio." }); tick(); return; }
      Object.assign(z, { status: "zipdone", msg: `${ents.length} arquivo(s) extraído(s). Cada um entra na fila abaixo.` });
      const path = (from ? from + " › " : "") + f.name;
      for (const e of ents) {
        const blob = await e.async("blob");
        const nf = new File([blob], e.name.split("/").pop()!);
        if (depth < 3) await expand(b, nf, path, depth + 1);
      }
    } catch (err) {
      const pw = /encrypt|password/i.test(String((err as Error)?.message));
      Object.assign(z, { status: "err", msg: pw ? "Arquivo compactado protegido por senha. Envie sem senha." : "Arquivo compactado corrompido ou inválido." });
    }
    tick();
    return;
  }
  addEntry(b, { name: f.name, from, ext, size: f.size, blob: f, status: "queued", msg: "Na fila do agente." });
  tick(); await sleep(90);
}

export async function analyze(b: Bulk, x: BFile): Promise<void> {
  const set = (st: BFile["status"], msg: string, extra?: Partial<BFile>) => { Object.assign(x, { status: st, msg }, extra || {}); };
  if (IMG_EXT.includes(x.ext)) return set("err", "Imagem ou print de tela. Envie o PDF original gerado pela instituição.");
  if (ARCH_OTHER.includes(x.ext)) return set("err", `Formato .${x.ext} não suportado. Compacte em .zip.`);
  if (!BULK_ACCEPT.includes(x.ext)) return set("err", `Formato ${x.ext ? "." + x.ext : "sem extensão"} não aceito. Use PDF, XLS, XLSX, CSV ou ZIP.`);
  if (!x.size) return set("err", "Arquivo vazio (0 KB).");
  if (b.files.some((o) => o.n < x.n && o.name === x.name && o.size === x.size)) return set("err", "Arquivo duplicado: já está neste lote.");
  let text = "";
  let pdfTxt: boolean | undefined;
  try {
    const buf = await x.blob!.arrayBuffer();
    const lat = (a: number, e: number) => new TextDecoder("iso-8859-1").decode(new Uint8Array(buf, a, Math.max(0, Math.min(buf.byteLength, e) - a)));
    if (x.ext === "pdf") {
      if (!lat(0, 1024).startsWith("%PDF")) return set("err", "O conteúdo não é PDF, apesar da extensão. Exporte novamente.");
      text = lat(0, 600000);
      if (/\/Encrypt\b/.test(text)) return set("err", "PDF protegido por senha. Exporte novamente sem senha.");
      x.msg = "Lendo o texto do PDF…"; tick();
      try {
        const r = await pdfText(buf);
        x.pages = r.pages; pdfTxt = true;
        if (!r.text.replace(/\s+/g, "").length) x.scanned = true;
        text = r.text + " " + text.slice(0, 20000);
      } catch (e) {
        if ((e as Error)?.name === "PasswordException") return set("err", "PDF protegido por senha. Exporte novamente sem senha.");
        pdfTxt = false;
      }
    } else if (x.ext === "xlsx") {
      try {
        const JSZip = await loadZip();
        const z = await JSZip.loadAsync(buf);
        if (!z.file("xl/workbook.xml")) return set("err", "Planilha inválida ou protegida por senha.");
        const ss = z.file("xl/sharedStrings.xml");
        text = ss ? await ss.async("string") : "";
      } catch { return set("err", "Planilha corrompida ou protegida por senha."); }
    } else if (x.ext === "xls") {
      text = lat(0, 600000);
    } else {
      text = new TextDecoder("utf-8").decode(buf.slice(0, 600000));
      if (!text.trim()) return set("err", "Arquivo sem conteúdo.");
      if (x.ext === "csv" && text.trim().split(/\r?\n/).length < 2) return set("err", "CSV sem linhas de dados.");
    }
  } catch { return set("err", "Não foi possível ler o arquivo."); }
  x.read = true;
  const fn = baseTxt(x.name), tx = baseTxt(text);
  x.toks = toks(x.name); x.txs = tx.slice(0, 20000);
  let inst: string | null = null, src = "";
  for (const k in KEY_TXT) if (KEY_TXT[k]!.some((w) => tx.includes(w))) { inst = k; src = "conteúdo"; break; }
  if (!inst) for (const k in KEY_FN) if (KEY_FN[k]!.some((w) => x.toks!.includes(w))) { inst = k; src = "nome do arquivo"; break; }
  const ck = docChecks(text + "  " + x.name.replace(/[_.-]/g, " "));
  x.nAssets = ck.n;
  if (!inst) {
    return set("err", (ck.isStmt ? "Instituição não identificada no nome nem no conteúdo. Escolha na coluna Instituição." : "Não parece um extrato financeiro e a instituição não foi identificada.") + (ck.n ? ` ${ck.n} ativo(s) encontrado(s).` : "") + (x.scanned ? " PDF sem texto (escaneado)." : ""), { inst: null, doc: null, conf: null });
  }
  const g = guessDoc(inst, x.toks, x.txs);
  x.inst = inst; x.doc = g.i;
  x.conf = src === "conteúdo" ? 96 + Math.floor(Math.random() * 3) : 85 + Math.floor(Math.random() * 7);
  const W = wiz();
  const warns: string[] = [], fm = fileMonth(fn), wm = W.date.slice(0, 7);
  if (fm && fm !== wm) warns.push(`Data-base ${fm.slice(5)}/${fm.slice(0, 4)} diferente da do pedido (${wm.slice(5)}/${wm.slice(0, 4)}).`);
  if (/print|screenshot|captura|whatsapp|foto/.test(fn)) warns.push("O nome sugere print de tela; pode voltar por legibilidade.");
  if (x.toks.some((t) => ["trade", "confirmation", "confirmations"].includes(t))) warns.push("Trade Confirmation não substitui o Statement.");
  if (g.inferred) warns.push("Tipo de documento inferido; confira a coluna Documento.");
  if (x.size > 25 * 1048576) warns.push("Arquivo acima de 25 MB; a leitura pode demorar.");
  if (x.scanned) warns.push("PDF sem texto (escaneado ou imagem): a leitura depende de OCR e pode falhar.");
  if (!ck.isStmt) warns.push("Não parece um extrato financeiro: não há termos de posição, saldo ou carteira.");
  if (!ck.n && (pdfTxt !== false || x.ext !== "pdf")) warns.push("Nenhum ativo encontrado no documento.");
  if (ck.dbase && ck.dbase.slice(0, 7) !== W.date.slice(0, 7) && !warns.some((w) => /Data-base/.test(w))) warns.push(`Data-base ${ck.dbase.slice(8, 10)}/${ck.dbase.slice(5, 7)}/${ck.dbase.slice(0, 4)} no conteúdo, diferente da do pedido.`);
  const na = x.nAssets ? ` · ${x.nAssets} ativo(s) encontrado(s)` : "";
  const I = INST[inst]!;
  if (warns.length) set("warn", `${I.n}${na}, mas: ${warns.join(" ")}`);
  else set("ok", `${I.n} identificado pelo ${src}: ${String(I.docs[g.i]![0]).toLowerCase()}${na}.`);
}

/** Recebe arquivos do computador (ou o PDF de exemplo do BTG) e roda o agente de triagem. */
export async function bulkAdd(list: File[]) {
  if (!list.length) return;
  if (wiz().bulk?.example || wiz().bulk?.sim) cancelSim(true);
  const b = bulk();
  b.applied = false;
  for (const f of list) await expand(b, f, null, 0);
  tick();
  if (b.running) return;
  b.running = true;
  let x: BFile | undefined;
  while ((x = b.files.find((f) => f.status === "queued"))) {
    if (wiz().bulk !== b) return; // lote limpo no meio da análise
    x.status = "reading"; x.msg = "Lendo o conteúdo do arquivo…"; tick(); await sleep(260);
    x.msg = "Identificando a instituição…"; tick(); await sleep(240);
    x.msg = "Classificando o documento e conferindo a data-base…"; tick(); await sleep(220);
    try { await analyze(b, x); } catch { Object.assign(x, { status: "err", msg: "Não foi possível ler o arquivo." }); }
    try { fixInst(x); } catch { /* mantém a instituição achada */ }
    x.born = Date.now(); tick();
  }
  b.running = false;
  tick();
  const W = wiz();
  if (W.step !== 3.5) {
    const c = (s: string) => b.files.filter((f) => f.status === s).length;
    toastFn("Envio em lote analisado", `${c("ok") + c("warn")} arquivo(s) prontos, ${c("err")} com erro.`);
  }
}

/* ---- lote de exemplo e simulação (botão Simular) ---- */
export function exampleLot(): Bulk {
  const b: Bulk = { ...novoBulk(), example: true };
  EXEMPLO.forEach((r) => {
    b.seq++;
    b.files.push({ id: "f" + b.seq, n: b.seq, name: r[0], from: r[1], ext: r[2], size: r[3], status: r[4] as BFile["status"], inst: r[5], doc: r[6], conf: r[7], msg: r[8], read: !!r[9], toks: toks(r[0]), txs: "", born: 0 });
  });
  return b;
}

let simT: ReturnType<typeof setTimeout>[] = [];
export function cancelSim(drop: boolean) {
  simT.forEach(clearTimeout); simT = [];
  if (drop) mut((w) => { w.bulk = null; });
}

export function bulkSim() {
  const cur = bulk();
  if (cur.running || cur.sim) return;
  cancelSim(false);
  const ex = exampleLot(), fin: Record<string, BFile> = {};
  ex.files.forEach((f) => { fin[f.id] = { ...f }; });
  const nb: Bulk = { ...novoBulk(), running: true, seq: ex.seq, sim: true };
  mut((w) => { w.bulk = nb; });
  const alive = () => wiz().bulk === nb;
  let t = 200, zipAdded = false;
  const STEP = 420, READ = 380, DONE = 1500;
  ex.files.forEach((f, i) => {
    if (f.from && !zipAdded) {
      zipAdded = true;
      const zname = f.from;
      simT.push(setTimeout(() => { if (!alive()) return; mut(() => { nb.files.push({ id: "zip0", n: 0, name: zname, from: null, ext: "zip", size: 0, status: "unzip", msg: "Descompactando o arquivo…", inst: null, doc: null, conf: null, read: false, born: Date.now(), sim: 1 }); nb.zipOpen[zname] = true; }); }, t));
      t += STEP;
    }
    const at = t;
    simT.push(setTimeout(() => { if (!alive()) return; mut(() => { nb.files.push({ ...fin[f.id]!, status: "queued", msg: "Na fila do agente.", inst: null, doc: null, conf: null, read: false, born: Date.now() }); }); }, at));
    simT.push(setTimeout(() => { if (!alive()) return; const x = nb.files.find((y) => y.id === f.id); if (x) mut(() => { x.status = "reading"; x.msg = "Lendo o conteúdo e identificando a instituição…"; }); }, at + READ));
    simT.push(setTimeout(() => { if (!alive()) return; const x = nb.files.find((y) => y.id === f.id); if (x) mut(() => { Object.assign(x, fin[f.id], { born: Date.now() }); }); }, at + DONE + (i % 3) * 180));
    t += STEP;
  });
  simT.push(setTimeout(() => {
    if (!alive()) return;
    mut(() => {
      const z = nb.files.find((x) => x.status === "unzip");
      if (z) { z.status = "zipdone"; z.msg = "Descompactado."; }
      nb.running = false; nb.sim = false; nb.example = true;
    });
    const c = (s: string) => nb.files.filter((f) => f.status === s).length;
    toastFn("Processamento de arquivos em lote concluído", `${c("ok")} identificados, ${c("warn")} com alerta e ${c("err")} com erro.`);
  }, t + DONE + 600));
}

export function bulkClear() {
  cancelSim(false);
  mut((w) => { w.bulk = null; });
}

/* ---- erros e alertas: lista gerada a partir dos arquivos enviados ---- */
const ISS: [RegExp, string, string][] = [[/duplicad/i, "Arquivo duplicado", "Remova a cópia; ele já está no lote."], [/senha/i, "Protegido por senha", "Peça ao cliente o arquivo sem senha."], [/imagem ou print|foto/i, "Imagem ou print", "Envie o PDF original gerado pela instituição."], [/não é PDF/i, "Conteúdo não é PDF", "Exporte o arquivo novamente."], [/formato|não aceito|não suportado/i, "Formato não aceito", "Use PDF, XLS, XLSX, CSV ou ZIP."], [/vazio|sem conteúdo|sem linhas/i, "Arquivo vazio", "Envie o arquivo completo."], [/compactado/i, "Problema no .zip", "Recompacte sem senha."], [/instituição não identificada|não parece um extrato financeiro e a instituição/i, "Instituição não identificada", "Escolha a instituição na coluna Instituição."], [/data-base/i, "Data-base diferente", "Confira o mês do extrato com o do pedido."], [/escaneado|ocr/i, "PDF sem texto (escaneado)", "Envie o PDF original com texto selecionável."], [/nenhum ativo/i, "Nenhum ativo encontrado", "Confira se o arquivo traz a tabela de posições."], [/baixa confiança/i, "Leitura de baixa confiança", "Confira esses campos na Conferência de ativos."], [/difere do total/i, "Total divergente", "Compare a soma dos ativos com o total do extrato."], [/sem cnpj, isin nem cetip/i, "Ativo sem identificador", "Complete CNPJ, ISIN ou CETIP na conferência."], [/trade confirmation/i, "Documento de negociação", "Envie também o extrato de posição (Statement)."], [/tipo de documento inferido/i, "Tipo de documento inferido", "Confira a coluna Documento."], [/não parece um extrato/i, "Não parece extrato", "Confira se é o documento certo."], [/25 mb/i, "Arquivo grande", "A leitura pode demorar."], [/print de tela/i, "Nome sugere print", "Confira se o arquivo está legível."], [/agente indisponível|busca assistida/i, "Agente indisponível", "A leitura seguiu por regras; confira os valores."], [/planilha/i, "Planilha", "A tabela usa a leitura padrão."]];
export function issuesOf(f: BFile): string[] {
  const m = String(f.msg || "");
  if (f.status === "err") return [m];
  let w = m.includes(", mas: ") ? m.split(", mas: ").slice(1).join(", mas: ") : "";
  w = w.split(" · OCR / Markdown")[0]!;
  const tail = m.includes("enriquecido(s). ") ? m.split("enriquecido(s). ")[1]! : "";
  return (w + " " + tail).split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕ0-9])/).map((t) => t.trim()).filter(Boolean);
}
export const clsIss = (t: string): [string, string] => { const r = ISS.find(([rx]) => rx.test(t)); return r ? [r[1], r[2]] : ["Outro", "Confira o arquivo."]; };
