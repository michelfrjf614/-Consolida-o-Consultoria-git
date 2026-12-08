import { detectInstitution } from "./detect";
import { extractText, type PdfDocLike } from "./extract";
import { type Asset, type Check, type Extraction, type InstitutionReader, type PdfText, fmtBRL, round2 } from "./model";
import { btgReader } from "./readers/btg";
import { verticeReader } from "./readers/vertice";

/** Leitores disponíveis, por instituição. Adicionar uma instituição = escrever o leitor e registrar aqui. */
export const READERS: Record<string, InstitutionReader> = { btg: btgReader, vertice: verticeReader };

const TOL = 0.05; // R$ 0,05: arredondamento de centavos

/** Conferências que o próprio extrato permite fazer (G1 a G4), sem depender de outra fonte. */
export function reconcile(ext: Omit<Extraction, "conferencias">, doc: PdfText): Check[] {
  const checks: Check[] = [];
  const soma = (a: Asset[]) => round2(a.reduce((s, x) => s + x.saldoBruto, 0));
  const ativos = soma(ext.ativos);
  const naoPos = round2(ext.naoPosicao.reduce((s, x) => s + x.valor, 0));
  if (ext.declarado.total != null) {
    const enc = round2(ativos + naoPos);
    checks.push({
      id: "G1",
      titulo: "Patrimônio total (saldo bruto)",
      esperado: fmtBRL(ext.declarado.total),
      encontrado: `ativos ${fmtBRL(ativos)} ${naoPos < 0 ? "−" : "+"} itens fora de ativos ${fmtBRL(Math.abs(naoPos))} = ${fmtBRL(enc)}`,
      ok: Math.abs(enc - ext.declarado.total) <= TOL,
    });
  }
  const chave = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "").toLowerCase();
  const porSecao = ext.ativos.some((a) => a.secao);
  // Extratos que agrupam por seção própria (ex.: "Renda Fixa Pós CDI"): confere cada seção declarada com os ativos dela.
  if (porSecao)
    for (const decl of ext.declarado.porMercado) {
      const daSecao = ext.ativos.filter((a) => a.secao && chave(a.secao) === chave(decl.mercado));
      const enc = soma(daSecao);
      checks.push({
        id: "G2",
        titulo: `Subtotal ${decl.mercado}`,
        esperado: fmtBRL(decl.valor),
        encontrado: `${daSecao.length} ativo(s) somando ${fmtBRL(enc)}`,
        ok: Math.abs(enc - decl.valor) <= TOL,
      });
    }
  const porClasse: [string, RegExp, Asset["classe"]][] = porSecao ? [] : [
    ["Renda fixa", /renda fixa/i, "Renda fixa"],
    ["Fundos de investimento", /fundos/i, "Fundos"],
    ["COE", /^coe$/i, "COE"],
  ];
  for (const [nome, re, classe] of porClasse) {
    const decl = ext.declarado.porMercado.find((m) => re.test(m.mercado));
    if (!decl) continue;
    const doTipo = ext.ativos.filter((a) => a.classe === classe);
    const enc = soma(doTipo);
    checks.push({
      id: "G2",
      titulo: `Subtotal ${nome}`,
      esperado: fmtBRL(decl.valor),
      encontrado: `${doTipo.length} ativo(s) somando ${fmtBRL(enc)}`,
      ok: Math.abs(enc - decl.valor) <= TOL,
    });
  }
  const semConta = ext.ativos.filter((a) => a.quantidade != null && a.preco != null && Math.abs(round2(a.quantidade * a.preco) - a.saldoBruto) > Math.max(1, a.saldoBruto * 0.0005));
  const comConta = ext.ativos.filter((a) => a.quantidade != null && a.preco != null).length;
  checks.push({
    id: "G3",
    titulo: "Quantidade × preço = saldo bruto",
    esperado: `${comConta} ativo(s) com quantidade e preço`,
    encontrado: semConta.length ? `não fecha em: ${semConta.map((a) => a.nome).join(", ")}` : "todos fecham",
    ok: semConta.length === 0,
  });
  const dataRef = ext.declarado.dataReferencia;
  const curta = dataRef ? dataRef.replace(/^(\d{2}\/\d{2}\/)\d{2}(\d{2})$/, "$1$2") : undefined;
  const semData = dataRef ? doc.pages.filter((p) => !p.plain.includes(dataRef) && !(curta && p.plain.includes(curta))).map((p) => p.number) : [];
  checks.push({
    id: "G4",
    titulo: "Documento completo",
    esperado: `${doc.pages.length} página(s)${dataRef ? `, data de referência ${dataRef}` : ""}`,
    encontrado: `${doc.pages.length} páginas lidas${dataRef && semData.length < doc.pages.length ? ", data de referência encontrada no documento" : ""}`,
    ok: doc.pages.length > 0,
  });
  return checks;
}

/** Fluxo completo: texto → instituição → leitor da instituição → conferência. */
export async function readStatement(pdf: PdfDocLike): Promise<{ extraction: Extraction; text: PdfText }> {
  const text = await extractText(pdf);
  const { escolhida, candidatas } = detectInstitution(text);
  const base = { instituicao: escolhida, candidatas, paginas: text.pages.length };
  if (text.scanned) {
    return {
      text,
      extraction: { ...base, leitor: null, declarado: { porMercado: [] }, ativos: [], naoPosicao: [], conferencias: [], avisos: ["O PDF quase não tem texto: parece escaneado (imagem). Precisa de OCR para ser lido."] },
    };
  }
  const reader = escolhida ? READERS[escolhida.id] : undefined;
  if (!reader) {
    return {
      text,
      extraction: {
        ...base,
        leitor: null,
        declarado: { porMercado: [] },
        ativos: [],
        naoPosicao: [],
        conferencias: [],
        avisos: [escolhida ? `Instituição identificada (${escolhida.nome}), mas o leitor dela ainda não foi construído.` : "Não foi possível identificar a instituição deste extrato."],
      },
    };
  }
  const partial = { ...base, leitor: reader.nome, ...reader.read(text) };
  return { text, extraction: { ...partial, conferencias: reconcile(partial, text) } };
}
