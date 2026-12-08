/*
 * Modelo único de leitura de extrato. Todo leitor de instituição (BTG, Itaú, XP...) devolve este formato,
 * e a tela só conhece este formato.
 */

/** Um pedaço de texto já montado (palavras vizinhas juntadas), com posição na página (em pontos, origem no topo). */
export interface Cell {
  x: number;
  x2: number;
  y: number;
  text: string;
  size: number;
}
export interface Line {
  y: number;
  cells: Cell[];
  /** Texto da linha inteira, células separadas por " | ". */
  text: string;
}
export interface PageText {
  number: number;
  width: number;
  height: number;
  lines: Line[];
  /** Texto corrido da página (para identificar instituição e conferir datas). */
  plain: string;
}
export interface PdfText {
  pages: PageText[];
  /** true quando quase não há texto: provavelmente PDF escaneado (imagem), precisa de OCR. */
  scanned: boolean;
}

export type AssetClass = "Renda fixa" | "Fundos" | "COE" | "Renda variável" | "Derivativos" | "Previdência" | "Outros";

export interface Asset {
  classe: AssetClass;
  /** Tipo do produto como aparece no extrato: CDB, CRA, Debênture, NTN-B, Fundo... */
  tipo: string;
  nome: string;
  codigo?: string;
  emissor?: string;
  cnpj?: string;
  emissao?: string;
  vencimento?: string;
  taxa?: string;
  quantidade?: number;
  preco?: number;
  saldoBruto: number;
  ir?: number;
  iof?: number;
  saldoLiquido?: number;
  /** Seção/classe do extrato onde o ativo está (ex.: "Renda Fixa Pós CDI"), quando o extrato agrupa assim. */
  secao?: string;
  /** Onde o ativo está no PDF, para a tela destacar. */
  origem: { pagina: number; y: number; y2: number };
}

/** Valores que o próprio extrato declara (para conferir a leitura). */
export interface Declared {
  dataReferencia?: string;
  total?: number;
  /** Por mercado/classe, como no sumário do extrato. */
  porMercado: { mercado: string; valor: number }[];
}

/** Itens que aparecem no extrato mas não são posição de ativo (saldo em conta, valores em trânsito). */
export interface NonPosition {
  descricao: string;
  valor: number;
  tratamento: string;
}

export interface Check {
  id: string;
  titulo: string;
  esperado: string;
  encontrado: string;
  ok: boolean;
}

export interface InstitutionMatch {
  id: string;
  nome: string;
  pontos: number;
  evidencias: string[];
}

export interface Extraction {
  instituicao: InstitutionMatch | null;
  candidatas: InstitutionMatch[];
  leitor: string | null;
  paginas: number;
  declarado: Declared;
  ativos: Asset[];
  naoPosicao: NonPosition[];
  conferencias: Check[];
  avisos: string[];
}

/** Um leitor específico de instituição. Adicionar instituição = escrever um destes e registrar. */
export interface InstitutionReader {
  id: string;
  nome: string;
  read(doc: PdfText): Omit<Extraction, "instituicao" | "candidatas" | "leitor" | "conferencias" | "paginas">;
}

/* ---------- números e datas no padrão brasileiro ---------- */
export function parseBR(s: string | undefined): number | undefined {
  if (s == null) return undefined;
  const t = s.replace(/R\$\s?/g, "").trim();
  if (t === "-" || t === "–" || t === "") return undefined;
  if (!/^-?[\d.]+(,\d+)?$/.test(t)) return undefined;
  return Number(t.replace(/\./g, "").replace(",", "."));
}
export const fmtBRL = (n: number | undefined) =>
  n == null ? "–" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const fmtNum = (n: number | undefined, max = 6) => (n == null ? "–" : n.toLocaleString("pt-BR", { maximumFractionDigits: max }));
export const round2 = (n: number) => Math.round(n * 100) / 100;
