import { readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import { readStatement } from "../src/pdf/read";
import type { Extraction } from "../src/pdf/model";

// Gabarito: docs do extrato de referência (public/referencias/btg-posicao-consolidada-exemplo.md)
let ext: Extraction;
beforeAll(async () => {
  const data = new Uint8Array(readFileSync("public/referencias/btg-posicao-consolidada-exemplo.pdf"));
  const doc = await getDocument({ data }).promise;
  ext = (await readStatement(doc)).extraction;
}, 60000);

describe("extrato BTG de referência", () => {
  it("identifica o BTG Pactual com evidências", () => {
    expect(ext.instituicao?.id).toBe("btg");
    expect(ext.instituicao?.evidencias.length).toBeGreaterThan(2);
    // Bradesco aparece como emissor de uma LF, mas não pode ganhar
    expect(ext.candidatas[0]?.id).toBe("btg");
  });

  it("lê o sumário: data de referência e total declarado", () => {
    expect(ext.declarado.dataReferencia).toBe("31/12/2024");
    expect(ext.declarado.total).toBe(1501306.68);
    expect(ext.declarado.porMercado.find((m) => m.mercado === "Renda Fixa")?.valor).toBe(1218883.46);
  });

  it("encontra 1 fundo com CNPJ, cotas e saldos", () => {
    const f = ext.ativos.filter((a) => a.classe === "Fundos");
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ nome: "BTG CDB Plus FIRF CrPr", cnpj: "27.717.359/0001-30", quantidade: 74794.922886, preco: 3.00661616, saldoBruto: 224879.63, ir: 814.39, saldoLiquido: 224065.24 });
  });

  it("encontra os 14 títulos de renda fixa (sem duplicar lotes e garantias)", () => {
    const rf = ext.ativos.filter((a) => a.classe === "Renda fixa");
    expect(rf.map((a) => a.codigo)).toEqual([
      "CDB-CDB22258UTT", "CDB-CDB422P6L55", "CDB-CDBA242RI28", "CDCA-24G02736845", "CRA-CRA023000HWK", "CRA-CRA0220012X",
      "DEB-PLSB1A", "DEB-CPTM15", "DEB-SMTO24", "DEB-TAEB15", "LF-LF0021008U5", "LFT", "NTNB", "NTNB",
    ]);
    expect(rf.find((a) => a.codigo === "CDB-CDB422P6L55")).toMatchObject({
      tipo: "CDB", emissor: "BANCO MASTER S/A", emissao: "14/12/2022", vencimento: "14/12/2028", taxa: "16,00% a.a.",
      quantidade: 101, preco: 1353.548541, saldoBruto: 136708.4, ir: 5356.26, saldoLiquido: 131352.14,
    });
    expect(rf.find((a) => a.codigo === "LFT")).toMatchObject({ tipo: "LFT", taxa: "SELIC + 0,02%", iof: 27.21, saldoLiquido: 15782.02 });
    expect(rf.filter((a) => a.tipo === "NTN-B").map((a) => a.vencimento)).toEqual(["15/08/2050", "15/05/2055"]);
    expect(rf.find((a) => a.codigo === "CRA-CRA0220012X")?.taxa).toBe("IPCA + 6,52%");
  });

  it("encontra o COE", () => {
    const coe = ext.ativos.filter((a) => a.classe === "COE");
    expect(coe).toHaveLength(1);
    expect(coe[0]).toMatchObject({ codigo: "BTS324HDE3D", quantidade: 600, saldoBruto: 61820.16, ir: 409.53, saldoLiquido: 61410.63, vencimento: "13/04/2029" });
  });

  it("separa o que não é ativo (conta corrente, trânsito, derivativos)", () => {
    expect(ext.naoPosicao.map((n) => [n.descricao, n.valor])).toEqual([
      ["Conta corrente", 558.8],
      ["Valores em trânsito", 80.19],
      ["Derivativos (resultado de swap)", -4915.56],
    ]);
  });

  it("todas as conferências G1–G4 fecham", () => {
    for (const c of ext.conferencias) expect(c.ok, `${c.id} ${c.titulo}: ${c.encontrado}`).toBe(true);
    expect(ext.conferencias.map((c) => c.id)).toEqual(["G1", "G2", "G2", "G2", "G3", "G4"]);
  });

  it("guarda a página de origem de cada ativo (para destacar no PDF)", () => {
    expect(ext.ativos.every((a) => a.origem.pagina >= 1 && a.origem.y2 > a.origem.y)).toBe(true);
    expect(ext.ativos.find((a) => a.classe === "COE")?.origem.pagina).toBe(23);
  });
});
