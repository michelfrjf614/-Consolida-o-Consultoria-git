import type { InstitutionMatch, PdfText } from "./model";

/*
 * Identificação da instituição por pontuação: cada sinal encontrado no documento soma pontos.
 * Vence quem somar mais, desde que passe do mínimo. Nome sozinho em rodapé não basta: o cabeçalho
 * das páginas e termos típicos do layout pesam mais.
 */
interface Signal {
  re: RegExp;
  pontos: number;
  rotulo: string;
}
interface InstitutionDef {
  id: string;
  nome: string;
  sinais: Signal[];
}

export const INSTITUICOES: InstitutionDef[] = [
  {
    id: "btg",
    nome: "BTG Pactual",
    sinais: [
      { re: /btg\s*pactual/i, pontos: 4, rotulo: "nome “BTG Pactual”" },
      { re: /\bbtg\b/i, pontos: 1, rotulo: "sigla “BTG”" },
      { re: /30\.306\.294\/0001-45/, pontos: 5, rotulo: "CNPJ do BTG Pactual" },
      { re: /Posição\s*›/i, pontos: 2, rotulo: "seções “Posição ›” (layout BTG)" },
      { re: /Saldo Bruto R\$.*Saldo Líquido R\$/is, pontos: 1, rotulo: "colunas “Saldo Bruto/Saldo Líquido R$”" },
      { re: /AAI Contratado/i, pontos: 1, rotulo: "selo “AAI Contratado”" },
    ],
  },
  {
    // Instituição fictícia de documento de teste, no layout "Portfólio de Investimentos" (resumo por classe + posição por ativo).
    id: "vertice",
    nome: "Banco Vértice (documento de teste)",
    sinais: [
      { re: /banco\s*v[ée]rtice/i, pontos: 4, rotulo: "nome “Banco Vértice”" },
      { re: /11\.222\.333\/0001-81/, pontos: 5, rotulo: "CNPJ do Banco Vértice" },
      { re: /PORTF[ÓO]LIO DE INVESTIMENTOS/, pontos: 1, rotulo: "título “Portfólio de Investimentos”" },
      { re: /\|\s*Aloca[çc][ãa]o:/i, pontos: 1, rotulo: "seções “| Alocação:” (layout Portfólio)" },
    ],
  },
  {
    id: "itau",
    nome: "Itaú",
    sinais: [
      { re: /ita[úu]\s*(unibanco|personnalit[ée]|private)?/i, pontos: 4, rotulo: "nome “Itaú”" },
      { re: /60\.701\.190\/0001-04/, pontos: 5, rotulo: "CNPJ do Itaú Unibanco" },
    ],
  },
  {
    id: "xp",
    nome: "XP Investimentos",
    sinais: [
      { re: /xp\s*investimentos/i, pontos: 4, rotulo: "nome “XP Investimentos”" },
      { re: /02\.332\.886\/0001-04/, pontos: 5, rotulo: "CNPJ da XP" },
    ],
  },
  { id: "bradesco", nome: "Bradesco", sinais: [{ re: /bradesco/i, pontos: 3, rotulo: "nome “Bradesco”" }, { re: /60\.746\.948\/0001-12/, pontos: 5, rotulo: "CNPJ do Bradesco" }] },
  { id: "santander", nome: "Santander", sinais: [{ re: /santander/i, pontos: 4, rotulo: "nome “Santander”" }] },
  { id: "safra", nome: "Safra", sinais: [{ re: /\bsafra\b/i, pontos: 4, rotulo: "nome “Safra”" }] },
  { id: "avenue", nome: "Avenue", sinais: [{ re: /avenue\s*(securities)?/i, pontos: 4, rotulo: "nome “Avenue”" }] },
  { id: "inter", nome: "Banco Inter", sinais: [{ re: /banco\s*inter\b|inter\s*dtvm/i, pontos: 4, rotulo: "nome “Banco Inter”" }] },
  { id: "nubank", nome: "Nubank", sinais: [{ re: /nubank|nu\s*invest/i, pontos: 4, rotulo: "nome “Nubank/Nu Invest”" }] },
];

const MINIMO = 4;

/**
 * Conta os sinais nas primeiras páginas e nos cabeçalhos de todas as páginas.
 * Menções de passagem (ex.: “BANCO BRADESCO” como emissor de um título dentro do extrato do BTG)
 * contam só uma vez e com o peso do sinal, por isso não superam o cabeçalho repetido da dona do extrato.
 */
export function detectInstitution(doc: PdfText): { escolhida: InstitutionMatch | null; candidatas: InstitutionMatch[] } {
  const primeiras = doc.pages.slice(0, 3).map((p) => p.plain).join("\n");
  const cabecalhos = doc.pages.map((p) => p.lines.filter((l) => l.y < 90).map((l) => l.text).join(" ")).join("\n");
  const candidatas = INSTITUICOES.map((inst) => {
    let pontos = 0;
    const evidencias: string[] = [];
    for (const s of inst.sinais) {
      if (s.re.test(primeiras)) {
        pontos += s.pontos;
        evidencias.push(s.rotulo);
      }
    }
    // cabeçalho repetido em várias páginas: sinal forte de que é o dono do documento
    const nomeRe = inst.sinais[0]!.re;
    const paginasComCabecalho = cabecalhos.split("\n").filter((h) => nomeRe.test(h)).length;
    if (paginasComCabecalho >= Math.max(2, doc.pages.length / 2)) {
      pontos += 4;
      evidencias.push(`cabeçalho em ${paginasComCabecalho} de ${doc.pages.length} páginas`);
    }
    return { id: inst.id, nome: inst.nome, pontos, evidencias };
  })
    .filter((c) => c.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos);
  const top = candidatas[0];
  return { escolhida: top && top.pontos >= MINIMO ? top : null, candidatas };
}
