import type { Cell, Line, PageText, PdfText } from "./model";

/** O mínimo do pdf.js que usamos (permite rodar no navegador e nos testes em Node). */
export interface PdfDocLike {
  numPages: number;
  getPage(n: number): Promise<{
    getViewport(o: { scale: number }): { width: number; height: number };
    getTextContent(): Promise<{ items: unknown[] }>;
  }>;
}

interface Word {
  x: number;
  x2: number;
  y: number;
  size: number;
  text: string;
}

const median = (a: number[]) => {
  const s = [...a].sort((p, q) => p - q);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
};

/**
 * Lê o texto do PDF com posição e monta linhas e células:
 * - palavras na mesma altura (±2,5 pt) formam uma linha;
 * - palavras vizinhas (espaço < 5 pt) formam uma célula ("BANCO MASTER S/A");
 * - números de nota de rodapé (fonte bem menor que a da linha) são descartados.
 */
export async function extractText(doc: PdfDocLike): Promise<PdfText> {
  const pages: PageText[] = [];
  let chars = 0;
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const words: Word[] = [];
    for (const raw of content.items) {
      const it = raw as { str?: string; transform?: number[]; width?: number };
      if (!it.str || !it.str.trim() || !it.transform) continue;
      const size = Math.abs(it.transform[3] ?? it.transform[0] ?? 0);
      const x = it.transform[4] ?? 0;
      words.push({ x, x2: x + (it.width ?? 0), y: vp.height - (it.transform[5] ?? 0), size, text: it.str.trim() });
      chars += it.str.trim().length;
    }
    // linhas por altura
    words.sort((a, b) => a.y - b.y || a.x - b.x);
    const groups: Word[][] = [];
    for (const w of words) {
      const g = groups.find((gr) => Math.abs(gr[0]!.y - w.y) <= 2.5 && Math.abs(gr[0]!.size - w.size) < 3);
      if (g) g.push(w);
      else groups.push([w]);
    }
    const lines: Line[] = groups
      .map((g) => {
        const med = median(g.map((w) => w.size));
        const kept = g.filter((w) => !(/^\d{1,2}$/.test(w.text) && w.size < med * 0.85)).sort((a, b) => a.x - b.x);
        const cells: Cell[] = [];
        for (const w of kept) {
          const last = cells.at(-1);
          if (last && w.x - last.x2 < 5) {
            last.text += " " + w.text;
            last.x2 = w.x2;
          } else cells.push({ x: w.x, x2: w.x2, y: w.y, text: w.text, size: w.size });
        }
        return { y: Math.min(...g.map((w) => w.y)), cells, text: cells.map((c) => c.text).join(" | ") };
      })
      .filter((l) => l.cells.length)
      .sort((a, b) => a.y - b.y);
    pages.push({ number: n, width: vp.width, height: vp.height, lines, plain: lines.map((l) => l.cells.map((c) => c.text).join(" ")).join("\n") });
  }
  return { pages, scanned: chars < doc.numPages * 40 };
}
