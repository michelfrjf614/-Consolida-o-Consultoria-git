import { existsSync, readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { detectInstitution } from "../src/pdf/detect";
import type { Cell, Line, PageText, PdfText } from "../src/pdf/model";
import { readStatement, reconcile } from "../src/pdf/read";
import { verticeReader } from "../src/pdf/readers/vertice";

/*
 * Layout "Portfólio de Investimentos" (Banco Vértice, instituição fictícia).
 * O PDF de teste recebido NÃO fica no Git: aqui as páginas são montadas à mão, com nomes e valores inventados,
 * nas mesmas posições do layout. O teste com o PDF de verdade só roda se EXTRATO_VERTICE apontar para ele.
 */
type Row = [number, [number, string][]];
const page = (number: number, rows: Row[]): PageText => {
  const lines: Line[] = rows.map(([y, cs]) => {
    const cells: Cell[] = cs.map(([x, text]) => ({ x, x2: x + text.length * 4, y, text, size: 8 }));
    return { y, cells, text: cells.map((c) => c.text).join(" | ") };
  });
  return { number, width: 595, height: 842, lines, plain: lines.map((l) => l.cells.map((c) => c.text).join(" ")).join("\n") };
};
const vals = (...v: string[]): [number, string][] => v.map((t, i) => [175 + i * 58, t]);

const doc: PdfText = {
  scanned: false,
  pages: [
    page(1, [[237, [[57, "PORTFÓLIO DE INVESTIMENTOS"]]], [796, [[79, "Banco Vértice S.A."]]]]),
    page(2, [
      [106, [[444, "Período"], [475, "01/03/2025 até 31/03/2025"]]],
      [412, [[37, "Posição da carteira"]]],
      [467, [[46, "RENDA FIXA PÓS CDI"], ...vals("R$ 990,00", "R$ 0,00", "R$ 0,00", "R$ 1.000,00", "R$ 10,00", "R$ 990,00", "1,00%")]],
      [488, [[46, "RENDA FIXA INFLAÇÃO"], ...vals("R$ 1.990,00", "R$ 0,00", "R$ 0,00", "R$ 2.000,50", "R$ 0,00", "R$ 2.000,50", "0,50%")]],
      [535, [[91, "TOTAL"], ...vals("R$ 2.980,00", "R$ 0,00", "R$ 0,00", "R$ 3.000,50", "R$ 10,00", "R$ 2.990,50", "0,70%")]],
    ]),
    page(3, [
      [321, [[37, "Renda Fixa Pós Cdi"]]],
      [321, [[135, "| Alocação: 33,33%"]]],
      [352, [[92, "ATIVO"], [231, "ENTRADAS"]]],
      [376, [[46, "FUNDO EXEMPLO RENDA FIXA"]]],
      [380, vals("R$ 590,00", "R$ 0,00", "R$ 0,00", "R$ 600,00", "R$ 10,00", "R$ 590,00", "20,00%")],
      [383, [[46, "FIC"]]],
      [404, [[46, "CRA EXEMPLO 01/01/2030 DI"], ...vals("R$ 400,00", "R$ 0,00", "R$ 0,00", "R$ 400,00", "R$ 0,00", "R$ 400,00", "13,33%")]],
      [592, [[37, "Renda Fixa In fl ação"]]],
      [592, [[139, "| Alocação: 66,67%"]]],
      [598, [[72, "DOCUMENTO DE TESTE"]]],
      [649, [[46, "NTNB PRINC-000000"], ...vals("R$ 1.990,00", "R$ 0,00", "R$ 0,00", "R$ 2.000,50", "R$ 0,00", "R$ 2.000,50", "66,67%")]],
    ]),
    page(4, [
      [371, [[37, "Evolução da carteira"]]],
      [426, [[46, "OUTRA TABELA"], ...vals("R$ 1,00", "R$ 1,00", "R$ 1,00", "R$ 1,00", "R$ 1,00", "R$ 1,00", "1,00%")]],
      [587, [[37, "Posição (Títulos privados)"]]],
      [627, [[46, "CRA EXEMPLO 01/01/2030 DI"], [212, "SETOR"], [309, "20"], [356, "R$ 0,00"], [414, "R$ 0,00"], [462, "R$ 400,00"], [519, "R$ 390,00"]]],
    ]),
  ],
};

describe("leitor Portfólio de Investimentos (Banco Vértice, fictício)", () => {
  it("identifica a instituição pelo nome e pelo título do relatório", () => {
    expect(detectInstitution(doc).escolhida?.id).toBe("vertice");
  });

  const r = verticeReader.read(doc);
  it("lê o resumo: período, total e classes", () => {
    expect(r.declarado.dataReferencia).toBe("31/03/2025");
    expect(r.declarado.total).toBe(3000.5);
    expect(r.declarado.porMercado.map((m) => m.mercado)).toEqual(["RENDA FIXA PÓS CDI", "RENDA FIXA INFLAÇÃO"]);
  });

  it("lê os ativos por seção, juntando nomes quebrados em duas linhas", () => {
    expect(r.ativos.map((a) => [a.tipo, a.nome, a.secao, a.saldoBruto])).toEqual([
      ["Fundo", "FUNDO EXEMPLO RENDA FIXA FIC", "Renda Fixa Pós Cdi", 600],
      ["CRA", "CRA EXEMPLO 01/01/2030 DI", "Renda Fixa Pós Cdi", 400],
      ["NTN-B", "NTNB PRINC-000000", "Renda Fixa Inflação", 2000.5],
    ]);
    expect(r.ativos[0]).toMatchObject({ classe: "Fundos", ir: 10, saldoLiquido: 590 });
    expect(r.ativos[1]!.quantidade).toBe(20);
  });

  it("confere total e cada classe declarada (G1, G2)", () => {
    const checks = reconcile({ ...r, instituicao: null, candidatas: [], leitor: "x", paginas: 4 }, doc);
    expect(checks.filter((c) => c.id === "G1" || c.id === "G2").map((c) => [c.titulo, c.ok])).toEqual([
      ["Patrimônio total (saldo bruto)", true],
      ["Subtotal RENDA FIXA PÓS CDI", true],
      ["Subtotal RENDA FIXA INFLAÇÃO", true],
    ]);
  });
});

// PDF de teste real, fora do Git: EXTRATO_VERTICE=/caminho/arquivo.pdf npx vitest run test/vertice.test.ts
const local = process.env.EXTRATO_VERTICE;
describe.skipIf(!local || !existsSync(local))("PDF de teste local (fora do Git)", () => {
  it("lê e todas as conferências fecham", async () => {
    const pdf = await getDocument({ data: new Uint8Array(readFileSync(local!)) }).promise;
    const { extraction: e } = await readStatement(pdf);
    expect(e.instituicao?.id).toBe("vertice");
    expect(e.ativos.length).toBeGreaterThan(0);
    expect(e.conferencias.filter((c) => !c.ok)).toEqual([]);
  }, 60000);
});
