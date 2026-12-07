/* Dados do módulo "Consolidador do Futuro" — copiados da V6_23 (o próprio módulo declara: dados fictícios). */

export type SrcKey = "pdf" | "of" | "b3" | "cvm" | "google" | "cd" | "ia";
export const SRC: Record<SrcKey, { n: string; c: string; k: string }> = {
  pdf: { n: "PDF / extrato", c: "#5d6575", k: "DOC" },
  of: { n: "Open Finance", c: "#2d6cdf", k: "OF" },
  b3: { n: "B3", c: "#0a1550", k: "B3" },
  cvm: { n: "CVM", c: "#117a3e", k: "CVM" },
  google: { n: "Google", c: "#4285F4", k: "G" },
  cd: { n: "Com Dinheiro", c: "#c2621f", k: "CD" },
  ia: { n: "Leitura IA", c: "#6a44c9", k: "IA" },
};

export type FieldStatus = "ok" | "enr" | "pend";
export interface FuturoAsset {
  id: string;
  nome: string;
  inst: string;
  cls: string;
  valor: string;
  fields: [string, FieldStatus, SrcKey | null][];
  av: number;
  /** [data, texto (com destaque em <k>…</k>), é append] */
  hist: [string, string, boolean][];
}

export const ASSETS: FuturoAsset[] = [
  {
    id: "a1", nome: "CDB-DI ITAÚ CDI 100% 11/2030", inst: "Itaú", cls: "Emissão bancária", valor: "R$ 75.298,70",
    fields: [["Nome", "ok", "ia"], ["Classe", "ok", "ia"], ["Emissor", "ok", "ia"], ["Data transação", "ok", "pdf"], ["Vencimento", "ok", "pdf"], ["Valor", "ok", "pdf"], ["Indexador", "enr", "cvm"], ["Taxa", "enr", "cvm"], ["ISIN", "enr", "b3"]],
    av: 100,
    hist: [
      ["2023-11-02", "Arquivo recebido e lido pela IA (extrato Itaú).", false],
      ["2024-04-18", "Enriquecimento: ISIN e indexador preenchidos via <k>B3/CVM</k>.", true],
      ["2025-02-10", "Ajuste do consolidador: data de vencimento corrigida (2030).", true],
      ["2026-09-30", "Novo extrato: valor atualizado para R$ 75.298,70 — evento adicionado.", true],
    ],
  },
  {
    id: "a2", nome: "LCI BTG · 26E01919049", inst: "BTG Pactual", cls: "Emissão bancária", valor: "R$ 184.325,17",
    fields: [["Nome", "ok", "ia"], ["Classe", "ok", "ia"], ["Emissor", "ok", "pdf"], ["Data transação", "ok", "pdf"], ["Vencimento", "ok", "pdf"], ["Valor", "ok", "of"], ["Indexador", "enr", "b3"], ["Taxa", "pend", null], ["ISIN", "enr", "b3"]],
    av: 89,
    hist: [
      ["2023-07-21", "Arquivo recebido via Open Finance (BTG).", false],
      ["2024-09-05", "Enriquecimento: ISIN e indexador via <k>B3</k>.", true],
      ["2026-09-30", "Valor atualizado via Open Finance — evento adicionado.", true],
    ],
  },
  {
    id: "a3", nome: "KINEA PRIVATE EQUITY FIM", inst: "XP", cls: "Fundos", valor: "R$ 305.942,26",
    fields: [["Nome", "ok", "ia"], ["Classe", "ok", "ia"], ["Gestora", "ok", "pdf"], ["Data posição", "ok", "pdf"], ["Cota", "enr", "cd"], ["Valor", "ok", "pdf"], ["CNPJ", "enr", "cvm"], ["Liquidez", "enr", "google"], ["ISIN", "pend", null]],
    av: 88,
    hist: [
      ["2022-12-15", "Arquivo recebido e lido pela IA (posição XP).", false],
      ["2023-06-30", "Enriquecimento: CNPJ via <k>CVM</k> e cota via <k>Com Dinheiro</k>.", true],
      ["2024-11-20", "Ajuste do consolidador: classe reclassificada para Fundos.", true],
      ["2026-09-30", "Cota e valor atualizados — evento adicionado.", true],
    ],
  },
  {
    id: "a4", nome: "TESOURO IPCA+ 2035", inst: "BTG Pactual", cls: "Tesouro", valor: "R$ 96.412,30",
    fields: [["Nome", "ok", "ia"], ["Classe", "ok", "ia"], ["Indexador", "ok", "pdf"], ["Vencimento", "ok", "pdf"], ["Valor", "ok", "of"], ["Taxa", "enr", "b3"], ["ISIN", "ok", "b3"]],
    av: 100,
    hist: [
      ["2023-03-11", "Arquivo recebido via Open Finance (BTG).", false],
      ["2024-08-01", "Enriquecimento: taxa via <k>B3</k>.", true],
      ["2026-09-30", "Marcação a mercado atualizada — evento adicionado.", true],
    ],
  },
];

export type StageKey = "arq" | "ia" | "enr" | "adj" | "gor" | "lake";
export const STAGES: { k: StageKey; t: string; ic: string; c: string; badge: SrcKey | null }[] = [
  { k: "arq", t: "Arquivo recebido", ic: "📄", c: "#5d6575", badge: "pdf" },
  { k: "ia", t: "Leitura IA", ic: "🤖", c: "#6a44c9", badge: "ia" },
  { k: "enr", t: "Enriquecimento", ic: "✨", c: "#0f9b8e", badge: "b3" },
  { k: "adj", t: "Ajuste consolidador", ic: "✎", c: "#2d6cdf", badge: null },
  { k: "gor", t: "Envio à Gorila", ic: "🦍", c: "#1b4fae", badge: null },
  { k: "lake", t: "Data Lake", ic: "🗄️", c: "#117a3e", badge: null },
];

export function stageDetail(a: FuturoAsset, k: StageKey): [string, string, [string, string | number][]] {
  const enr = a.fields.filter((f) => f[1] === "enr");
  const D: Record<StageKey, [string, string, [string, string | number][]]> = {
    arq: ["Arquivo recebido", "Extrato/arquivo de origem registrado e versionado.", [["Origem", a.inst], ["Tipo", a.cls === "Fundos" ? "Posição (PDF)" : "Open Finance / PDF"], ["Recebido em", a.hist[0]![0]], ["Status", "Imutável"]]],
    ia: ["Leitura da IA", "Extração automática dos campos do documento.", [["Campos lidos", `${a.fields.filter((f) => f[2] === "ia" || f[2] === "pdf").length} de ${a.fields.length}`], ["Confiança", "Alta"], ["Modelo", "Extração v4"], ["Registro", "Evento gravado"]]],
    enr: ["Enriquecimento (Jarvis Studios)", "Preenchimento de lacunas por fontes externas, com origem registrada.", [["Campos enriquecidos", enr.length], ["Fontes", [...new Set(enr.map((f) => SRC[f[2]!].n))].join(", ") || "—"], ["Motor", "Jarvis Studios"], ["Rastreável", "Sim"]]],
    adj: ["Ajuste do consolidador", "Correções manuais aplicadas pelo time, com autor e antes/depois.", [["Autor", "Thiago Santos"], ["Ajustes", a.hist.filter((h) => /[Aa]juste/.test(h[1])).length], ["Antes/depois", "Preservado"], ["Reversível", "Sim"]]],
    gor: ["Envio à Gorila", "Posição conciliada e enviada; vira snapshot de referência.", [["Valor enviado", a.valor], ["Conciliação", "Valor+ativos por IF"], ["Snapshot", "Gerado"], ["Enviado em", "2026-09-30"]]],
    lake: ["Data Lake", "Persistência histórica para auditoria e indicadores.", [["Partição", `${a.inst} / ${a.cls}`], ["Versões", a.hist.length], ["Retenção", "≥ 5 anos"], ["Consumo", "Power BI / KPIs"]]],
  };
  return D[k];
}

export const FLOW = [
  { t: "Consultor extrai & valida", d: "Lê o PDF e confere com os próprios extratos × relatório de agregação — por IF, total e classe.", c: "#2d6cdf" },
  { t: "Consolidador re-confronta", d: "Pega a agregação + PDFs e confronta com o que já existe; atualiza, reedita e revalida — cada ação vira evento (autorrastreável).", c: "#0f9b8e" },
  { t: "Relatório × PDFs originais", d: "O relatório gerado é confrontado com os PDFs originais enviados pelo cliente.", c: "#6a44c9" },
  { t: "IA independente (2ª opinião)", d: "Verificação final com outra perspectiva, apontando divergências residuais.", c: "#18924d" },
];

export const CHK = [
  { doc: "BTG Pactual", ini: "BTG", c: "#0a2a66", decl: 280737.47, at: 12 },
  { doc: "Itaú", ini: "IT", c: "#ec7000", decl: 101902.57, at: 8 },
  { doc: "XP", ini: "XP", c: "#1a1a1a", decl: 305942.26, at: 5 },
  { doc: "Bradesco", ini: "BR", c: "#cc092f", decl: 48360.0, at: 4 },
];
export const CLS = [
  { n: "Emissão bancária", decl: 259623.87 },
  { n: "Fundos", decl: 305942.26 },
  { n: "Tesouro", decl: 96412.3 },
  { n: "Fundos imobiliários", decl: 8360.0 },
  { n: "Crédito privado", decl: 66603.87 },
];
export const TOTAL = CHK.reduce((s, r) => s + r.decl, 0);
export const GAP = { inst: "Itaú", cls: "Emissão bancária", val: 654.27 };

export const IFS = [
  { k: "btg", doc: "BTG Pactual", ini: "BTG", c: "#0a2a66", patr: 280737.47, qtd: 12 },
  { k: "itau", doc: "Itaú", ini: "IT", c: "#ec7000", patr: 101902.57, qtd: 8 },
  { k: "xp", doc: "XP", ini: "XP", c: "#1a1a1a", patr: 305942.26, qtd: 5 },
  { k: "brad", doc: "Bradesco", ini: "BR", c: "#cc092f", patr: 48360.0, qtd: 4 },
];
