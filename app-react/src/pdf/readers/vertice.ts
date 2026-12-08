import { type Asset, type Cell, type Declared, type InstitutionReader, type Line, type PageText, parseBR } from "../model";

/*
 * Leitor do relatório "Portfólio de Investimentos" (Banco Vértice, instituição fictícia de documento de teste).
 *
 * Como o documento é organizado (visto no PDF de teste):
 * - "RESUMO › Posição da carteira": uma linha por classe (Renda Fixa Pós CDI, Inflação, Pré...) com
 *   saldo bruto inicial | entradas | saídas | saldo bruto final | provisão IR/IOF | saldo líquido | rentabilidade,
 *   e a linha TOTAL. O período "dd/mm/aaaa até dd/mm/aaaa" dá a data de referência (a final).
 * - "DISTRIBUIÇÃO DA CARTEIRA": cada classe abre com "<Classe> | Alocação: x%" e lista os ativos com as mesmas
 *   colunas (a última é a participação). Nomes longos quebram em duas linhas, acima e abaixo dos valores.
 * - "Posição (Títulos privados)": quantidade de cada título privado (CRA, CRI, debênture).
 * O extrato não traz CNPJ, emissão, vencimento nem taxa em campo próprio: ficam como aparecem no nome.
 */

const MONEY = /^R\$\s?-?[\d.]+,\d{2}$/;
const PCT = /^-?[\d.]+,\d+%$/;
const isValue = (c: Cell) => MONEY.test(c.text) || PCT.test(c.text);
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const tight = (s: string) => norm(s).replace(/\s/g, "");
/** "Renda Fixa In fl ação" → "Renda Fixa Inflação" (ligaduras fi/fl quebradas na extração). */
const fixLig = (s: string) => s.replace(/\s?\b(fi|fl)\s(?=\p{Ll})/gu, "$1").replace(/(\p{L})\s(fi|fl)\b/gu, "$1$2");

/** Colunas de valores de uma linha (a partir da coluna de saldo bruto inicial). */
const valueCells = (l: Line) => l.cells.filter((c) => c.x >= 160);
const nameCells = (l: Line) => l.cells.filter((c) => c.x < 160);
const isValueRow = (l: Line) => {
  const v = valueCells(l);
  return v.length >= 7 && v.every(isValue);
};

/* ---------------- resumo ---------------- */
function readSummary(pages: PageText[]): Declared {
  const declared: Declared = { porMercado: [] };
  for (const p of pages) {
    const periodo = /(\d{2}\/\d{2}\/\d{4}) até (\d{2}\/\d{2}\/\d{4})/.exec(p.plain);
    if (periodo && !declared.dataReferencia) declared.dataReferencia = periodo[2];
    const ini = p.lines.findIndex((l) => /^Posição da carteira$/i.test(l.cells[0]?.text ?? ""));
    if (ini < 0) continue;
    for (const l of p.lines.slice(ini + 1)) {
      const nome = nameCells(l).map((c) => c.text).join(" ");
      if (!nome || !isValueRow(l)) continue;
      const bruto = parseBR(valueCells(l)[3]!.text) ?? 0;
      if (/^total$/i.test(nome)) {
        declared.total = bruto;
        break;
      }
      declared.porMercado.push({ mercado: nome, valor: bruto });
    }
    if (declared.total != null) break;
  }
  return declared;
}

/* ---------------- tipo do ativo, pelo começo do nome ---------------- */
const TIPOS: [RegExp, string, Asset["classe"]][] = [
  [/^CRA\b/i, "CRA", "Renda fixa"],
  [/^CRI\b/i, "CRI", "Renda fixa"],
  [/^DEB\b/i, "Debênture", "Renda fixa"],
  [/^NTN-?B/i, "NTN-B", "Renda fixa"],
  [/^NTN-?F/i, "NTN-F", "Renda fixa"],
  [/^LTN\b/i, "LTN", "Renda fixa"],
  [/^LFT\b/i, "LFT", "Renda fixa"],
  [/^CDB\b/i, "CDB", "Renda fixa"],
  [/^LF\b/i, "LF", "Renda fixa"],
  [/\bLCA\b/i, "LCA", "Renda fixa"],
  [/\bLCI\b/i, "LCI", "Renda fixa"],
  [/^POUPAN[ÇC]A/i, "Poupança", "Renda fixa"],
  [/\b(FIC|FIF|FI|FUNDO|REFERENCIADO|RENDA FIXA|RF)\b/i, "Fundo", "Fundos"],
];
function tipoDe(nome: string): { tipo: string; classe: Asset["classe"] } {
  const t = TIPOS.find(([re]) => re.test(nome));
  return t ? { tipo: t[1], classe: t[2] } : { tipo: "Não identificado", classe: "Outros" };
}

/* ---------------- posição por classe ---------------- */
function readPositions(pages: PageText[]): Asset[] {
  const assets: Asset[] = [];
  let secao: string | null = null;
  for (const p of pages) {
    // fragmentos de nome: linhas só com texto na coluna "ATIVO" (x ≈ 46), fora do cabeçalho
    const frags = p.lines.filter((l) => l.cells.length && l.cells[0]!.x > 40 && l.cells[0]!.x < 60 && nameCells(l).length === l.cells.length && !/^ATIVO$/i.test(l.cells[0]!.text));
    const usados = new Set<Line>();
    for (const l of p.lines) {
      const first = l.cells[0];
      if (!first) continue;
      // abre seção: "Renda Fixa Pós Cdi | | Alocação: 23,20%"
      const alocacao = (x: Line) => x.cells.some((c) => /^\|\s*Aloca[çc][ãa]o:/i.test(c.text));
      if (first.x < 40 && p.lines.some((o) => Math.abs(o.y - l.y) <= 2 && alocacao(o))) {
        secao = fixLig(first.text);
        continue;
      }
      // outro título na margem (Evolução da carteira, Faixas de liquidez...) fecha a seção
      if (first.x < 40) {
        secao = null;
        continue;
      }
      if (!secao || !isValueRow(l)) continue;
      const v = valueCells(l).map((c) => c.text);
      const partes = [l, ...frags.filter((f) => f !== l && !usados.has(f) && Math.abs(f.y - l.y) <= 9)].sort((a, b) => a.y - b.y);
      partes.forEach((f) => usados.add(f));
      const nome = partes.map((f) => nameCells(f).map((c) => c.text).join(" ")).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      if (!nome) continue;
      const { tipo, classe } = tipoDe(nome);
      const provisao = parseBR(v[4]);
      assets.push({
        classe,
        tipo,
        nome,
        saldoBruto: parseBR(v[3]) ?? 0,
        ir: provisao,
        saldoLiquido: parseBR(v[5]),
        secao,
        origem: { pagina: p.number, y: partes[0]!.y - 4, y2: partes.at(-1)!.y + 10 },
      });
    }
  }
  return assets;
}

/* ---------------- quantidade dos títulos privados ---------------- */
function readQuantities(pages: PageText[], assets: Asset[]) {
  let ativa = false;
  for (const p of pages) {
    for (const l of p.lines) {
      const first = l.cells[0];
      if (!first) continue;
      if (first.x < 40) {
        ativa = /^Posição \(Títulos privados\)/i.test(first.text);
        continue;
      }
      if (!ativa || /^total$/i.test(first.text)) continue;
      // ATIVO | SETOR | QUANTIDADE | RECEITA | AMORTIZAÇÕES/VENDAS | SALDO | SALDO A PU DE MERCADO
      const qtd = l.cells.find((c) => c.x > 280 && c.x < 340 && /^[\d.]+$/.test(c.text));
      const saldo = l.cells.find((c) => c.x > 440 && c.x < 500 && MONEY.test(c.text));
      if (!qtd || !saldo) continue;
      const nome = norm(first.text);
      const valor = parseBR(saldo.text);
      const alvo = assets.find((a) => a.quantidade == null && a.saldoBruto === valor && norm(a.nome).startsWith(nome.slice(0, 20)));
      if (alvo) alvo.quantidade = parseBR(qtd.text);
    }
  }
}

export const verticeReader: InstitutionReader = {
  id: "vertice",
  nome: "Portfólio de Investimentos (Banco Vértice · documento de teste)",
  read(doc) {
    const avisos: string[] = [];
    const declarado = readSummary(doc.pages);
    if (declarado.total == null) avisos.push("Resumo “Posição da carteira” não encontrado: sem total declarado para conferir.");
    const ativos = readPositions(doc.pages);
    readQuantities(doc.pages, ativos);
    if (ativos.some((a) => a.ir)) avisos.push("Neste extrato IR e IOF vêm somados (“Provisão IR/IOF”); a coluna IR mostra a soma.");
    if (ativos.length) avisos.push("Emissão, vencimento e taxa não vêm em campo próprio: ficam no nome do ativo, como impresso.");
    const semTipo = ativos.filter((a) => a.classe === "Outros");
    if (semTipo.length) avisos.push(`Tipo não identificado pelo nome: ${semTipo.map((a) => a.nome).join(", ")}.`);
    // seções declaradas sem ativos lidos (ex.: classe nova no extrato)
    for (const m of declarado.porMercado) if (!ativos.some((a) => tight(a.secao ?? "") === tight(m.mercado))) avisos.push(`Classe “${m.mercado}” declarada no resumo, mas sem ativos lidos.`);
    return { declarado, ativos, naoPosicao: [], avisos };
  },
};
