import { type Asset, type AssetClass, type Cell, type Declared, type InstitutionReader, type Line, type NonPosition, type PageText, parseBR } from "../model";

/*
 * Leitor do extrato "Posição Consolidada" do BTG Pactual.
 *
 * Como o documento é organizado (visto no extrato de referência):
 * - p. 1 "Sumário": saldo bruto e líquido por mercado em duas datas; a mais recente é a data de referência.
 * - "Fundo de Investimento › Posição › Portfólio de fundos": uma linha por fundo; o CNPJ vem em
 *   "Detalhamento › <fundo> – <CNPJ>".
 * - "Renda fixa" e "COE": cartões com uma linha de rótulos (Ativo:, Emissão:, Vencimento:...) e a linha de
 *   valores logo abaixo, nas mesmas colunas. Só contam os cartões sob "Posição › <tipo>"; os de
 *   "Detalhamento" e "Movimentação" repetem o mesmo título (lotes, garantias) e não são posição nova.
 * - Conta corrente, valores em trânsito e derivativos (swap) vêm do sumário como itens que não são ativo.
 */

const pageTitle = (p: PageText) => p.lines.find((l) => l.y < 75 && l.cells[0] && l.cells[0].x < 60)?.cells[0]!.text ?? "";
const isNum = (s: string) => /^-?[\d.]+,\d+$/.test(s) || s === "-" || s === "–";
const isDate = (s: string) => /^\d{2}\/\d{2}\/\d{2,4}$/.test(s);
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const toYear4 = (d: string) => (/^\d{2}\/\d{2}\/\d{2}$/.test(d) ? `${d.slice(0, 6)}20${d.slice(6)}` : d);
const dateKey = (d: string) => toYear4(d).split("/").reverse().join("");

/* ---------------- sumário ---------------- */
function readSummary(pages: PageText[]): { declared: Declared; nonPositions: NonPosition[]; marketValues: Map<string, number> } {
  const declared: Declared = { porMercado: [] };
  const nonPositions: NonPosition[] = [];
  const marketValues = new Map<string, number>();
  const page = pages.find((p) => norm(pageTitle(p)) === "sumario");
  if (!page) return { declared, nonPositions, marketValues };

  const dateLine = page.lines.find((l) => l.cells.length >= 2 && l.cells.every((c) => isDate(c.text)));
  const dates = dateLine?.cells.map((c) => c.text) ?? [];
  // coluna do saldo bruto na data mais recente
  let refIdx = 0;
  dates.forEach((d, i) => {
    if (dateKey(d) > dateKey(dates[refIdx]!)) refIdx = i;
    else if (dateKey(d) === dateKey(dates[refIdx]!) && i < refIdx) refIdx = i;
  });
  if (dates.length) declared.dataReferencia = toYear4(dates[refIdx]!);

  for (const l of page.lines) {
    const [first, ...rest] = l.cells;
    if (!first || isNum(first.text) || rest.length < 2 || !rest.every((c) => isNum(c.text))) continue;
    const v = parseBR(rest[refIdx]?.text) ?? 0;
    const name = first.text;
    if (/^total$/i.test(name)) {
      declared.total = v;
      continue;
    }
    declared.porMercado.push({ mercado: name, valor: v });
    marketValues.set(norm(name), v);
    if (/conta corrente/i.test(name) && v) nonPositions.push({ descricao: "Conta corrente", valor: v, tratamento: "Saldo em caixa (não é ativo)" });
    if (/em tr[âa]nsito/i.test(name) && v) nonPositions.push({ descricao: "Valores em trânsito", valor: v, tratamento: "Provento/liquidação a receber (não é posição)" });
    if (/derivativos/i.test(name) && v) nonPositions.push({ descricao: "Derivativos (resultado de swap)", valor: v, tratamento: "Resultado líquido dos contratos; entra no patrimônio" });
  }
  return { declared, nonPositions, marketValues };
}

/* ---------------- fundos ---------------- */
function readFunds(pages: PageText[]): Asset[] {
  const cnpjs = new Map<string, string>();
  for (const p of pages)
    for (const l of p.lines) {
      const m = /Detalhamento\s*\|?\s*›\s*\|?\s*(.+?)\s*[–-]\s*(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/.exec(l.text);
      if (m) cnpjs.set(norm(m[1]!.replace(/\s*\|\s*/g, " ")), m[2]!);
    }
  const funds: Asset[] = [];
  for (const p of pages) {
    if (!/fundo de investimento/i.test(pageTitle(p))) continue;
    if (!p.lines.some((l) => /Posição.*Portfólio de fundos/i.test(l.text))) continue;
    let name: Line | undefined;
    for (const l of p.lines) {
      const c = l.cells;
      if (c.length === 1 && !isNum(c[0]!.text) && !isDate(c[0]!.text) && !/Posição|Distribui/i.test(c[0]!.text)) {
        name = l;
        continue;
      }
      // data | saldo inicial | cotas | cotação | bruto | IR | IOF | líquido | variação
      if (name && c.length >= 8 && isDate(c[0]!.text) && c.slice(1).every((x) => isNum(x.text))) {
        const v = c.map((x) => x.text);
        const nome = name.cells[0]!.text;
        funds.push({
          classe: "Fundos",
          tipo: "Fundo",
          nome,
          cnpj: cnpjs.get(norm(nome)),
          quantidade: parseBR(v[2]),
          preco: parseBR(v[3]),
          saldoBruto: parseBR(v[4]) ?? 0,
          ir: parseBR(v[5]),
          iof: parseBR(v[6]),
          saldoLiquido: parseBR(v[7]),
          origem: { pagina: p.number, y: name.y - 4, y2: l.y + 10 },
        });
        name = undefined;
      }
    }
  }
  return funds;
}

/* ---------------- cartões (renda fixa e COE) ---------------- */
const FIELD: [RegExp, keyof Asset | "liquidez" | "aquisicao" | "custo"][] = [
  [/^emissor:/i, "emissor"],
  [/^ativo:/i, "codigo"],
  [/^descri[çc][ãa]o:/i, "nome"],
  [/^c[óo]digo cetip:/i, "codigo"],
  [/^(data )?emiss[ãa]o:/i, "emissao"],
  [/^vencimento:/i, "vencimento"],
  [/^taxa/i, "taxa"],
  [/^quantidade:/i, "quantidade"],
  [/^pre[çc]o r\$:/i, "preco"],
  [/^saldo bruto r\$:/i, "saldoBruto"],
  [/^ir r\$:/i, "ir"],
  [/^iof r\$:/i, "iof"],
  [/^saldo l[íi]quido r\$:/i, "saldoLiquido"],
  [/^liquidez:/i, "liquidez"],
  [/^data aquisi[çc][ãa]o:/i, "aquisicao"],
  [/^valor de custo/i, "custo"],
];
const NUMERIC = new Set(["quantidade", "preco", "saldoBruto", "ir", "iof", "saldoLiquido"]);
const TIPO: Record<string, string> = { NTNB: "NTN-B", NTNF: "NTN-F", LTN: "LTN", LFT: "LFT", DEBENTURE: "Debênture", DEBENTURES: "Debênture" };

const isLabelCell = (c: Cell) => /:$/.test(c.text);

/** Junta rótulos em duas linhas ("Dias de carência" / "para liquidez:") pela coluna. */
function labelBlock(lines: Line[], i: number): { labels: Cell[]; next: number } | null {
  const l = lines[i]!;
  const nxt = lines[i + 1];
  if (l.cells.every(isLabelCell)) return { labels: l.cells, next: i + 1 };
  if (nxt && nxt.y - l.y <= 9 && nxt.cells.some(isLabelCell) && l.cells.every((c) => !isNum(c.text) && !isDate(c.text))) {
    const labels = l.cells.map((c) => {
      const under = nxt.cells.find((n) => Math.abs(n.x - c.x) < 12);
      return { ...c, text: under ? `${c.text} ${under.text}` : c.text };
    });
    for (const n of nxt.cells) if (!labels.some((c) => Math.abs(n.x - c.x) < 12)) labels.push(n);
    return { labels: labels.sort((a, b) => a.x - b.x), next: i + 2 };
  }
  return null;
}

function readCards(pages: PageText[], marketTitle: RegExp, classe: AssetClass): Asset[] {
  const assets: Asset[] = [];
  let section: "posicao" | "outro" = "outro";
  let tipo = "";
  let card: Record<string, string> | null = null;
  let start = { pagina: 0, y: 0 };
  let lastY = 0;

  const close = () => {
    if (card && card.saldoBruto && (card.codigo || card.nome)) {
      const nome = card.nome && card.codigo && card.nome !== card.codigo ? card.nome : card.codigo ?? card.nome!;
      assets.push({
        classe,
        tipo: TIPO[norm(tipo).toUpperCase().replace(/[^A-Z]/g, "")] ?? tipo,
        nome,
        codigo: card.codigo,
        emissor: card.emissor,
        emissao: card.emissao ? toYear4(card.emissao) : undefined,
        vencimento: card.vencimento ? toYear4(card.vencimento) : undefined,
        taxa: card.taxa,
        quantidade: parseBR(card.quantidade),
        preco: parseBR(card.preco),
        saldoBruto: parseBR(card.saldoBruto) ?? 0,
        ir: parseBR(card.ir),
        iof: parseBR(card.iof),
        saldoLiquido: parseBR(card.saldoLiquido),
        origem: { pagina: start.pagina, y: start.y - 4, y2: lastY + 10 },
      });
    }
    card = null;
  };

  for (const p of pages) {
    if (!marketTitle.test(pageTitle(p))) {
      close();
      section = "outro";
      continue;
    }
    const lines = p.lines;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]!;
      const sec = /^(Posição|Detalhamento|Movimenta|Ativos? em garantia|Resumo)/i.exec(l.cells[0]?.text ?? "");
      if (sec && l.cells.length >= 2 && l.y > 80) {
        close();
        section = /^posi/i.test(sec[1]!) ? "posicao" : "outro";
        // "Posição | › | CDB"  ou  "Posição | › | BANCO BTG PACTUAL S A" (COE: o título é o emissor)
        tipo = classe === "COE" ? "COE" : (l.cells.at(-1)?.text ?? "");
        continue;
      }
      if (section !== "posicao") continue;
      if (/^Total/i.test(l.cells[0]?.text ?? "")) {
        close();
        // pula a linha de valores do total
        if (lines[i + 1] && lines[i + 1]!.cells.every((c) => isNum(c.text))) i++;
        continue;
      }
      const blk = labelBlock(lines, i);
      if (!blk) continue;
      const values = lines[blk.next];
      if (!values) continue;
      const startsCard = blk.labels.some((c) => /^(emissor|descri)/i.test(c.text));
      if (startsCard) {
        close();
        card = {};
        start = { pagina: p.number, y: l.y };
      }
      if (!card) continue;
      for (const lab of blk.labels) {
        const f = FIELD.find(([re]) => re.test(lab.text))?.[1];
        if (!f) continue;
        // valor: célula da linha de baixo na mesma coluna (emissor/descrição ocupam a linha toda)
        const v = /^(emissor|descri)/i.test(lab.text) ? values.cells.map((c) => c.text).join(" ") : values.cells.find((c) => Math.abs(c.x - lab.x) < 15)?.text;
        if (v == null) continue;
        if (NUMERIC.has(f) && parseBR(v) == null && v !== "-") continue;
        if (f === "codigo" && card.codigo) continue; // "Ativo:" tem prioridade sobre "Código Cetip:"
        card[f] = v;
      }
      lastY = values.y;
      i = blk.next;
    }
  }
  close();
  return assets;
}

export const btgReader: InstitutionReader = {
  id: "btg",
  nome: "BTG Pactual · Posição Consolidada",
  read(doc) {
    const avisos: string[] = [];
    const { declared, nonPositions } = readSummary(doc.pages);
    if (!declared.total) avisos.push("Sumário não encontrado: sem total declarado para conferir.");
    const ativos = [
      ...readFunds(doc.pages),
      ...readCards(doc.pages, /^renda fixa$/i, "Renda fixa"),
      ...readCards(doc.pages, /^coe$/i, "COE"),
    ];
    const rv = declared.porMercado.find((m) => /renda vari/i.test(m.mercado));
    if (rv && !rv.valor) avisos.push("Renda variável zerada na data de referência: as páginas de ações trazem só movimentação.");
    return { declarado: declared, ativos, naoPosicao: nonPositions, avisos };
  },
};
