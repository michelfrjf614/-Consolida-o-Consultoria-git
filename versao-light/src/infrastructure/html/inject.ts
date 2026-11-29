/**
 * Insere o "bridge" no início da página, antes de qualquer script dela.
 * A página em si não é alterada no banco: a injeção acontece a cada resposta.
 */
export interface BootState {
  user: { username: string; role: string };
  kv: Record<string, string>;
  cases: { id: string; payload: unknown }[];
  features: { ai: boolean; aiMaxImages: number };
  version: { id: number; label: string };
}

/** JSON seguro dentro de <script>: impede que "</script>" ou "<!--" no conteúdo quebrem a página. */
export function safeJson(v: unknown): string {
  return JSON.stringify(v)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(new RegExp(String.fromCharCode(0x2028), "g"), "\\u2028")
    .replace(new RegExp(String.fromCharCode(0x2029), "g"), "\\u2029");
}

export function injectBridge(html: string, boot: BootState, bridgeSrc = "/runtime/bridge.js"): string {
  const tag = `<script>window.__APP_BOOT__=${safeJson(boot)};</script><script src="${bridgeSrc}"></script>`;
  const m = /<head(\s[^>]*)?>/i.exec(html);
  if (m) {
    const at = m.index + m[0].length;
    return html.slice(0, at) + tag + html.slice(at);
  }
  const d = /<!doctype[^>]*>/i.exec(html);
  if (d) {
    const at = d.index + d[0].length;
    return html.slice(0, at) + tag + html.slice(at);
  }
  return tag + html;
}
