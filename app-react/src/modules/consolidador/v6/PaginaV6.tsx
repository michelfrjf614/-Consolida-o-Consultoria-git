/* Consolidador e Insights da V6_23: a página original roda num quadro (iframe srcdoc), exatamente como a V6
 * a abria dentro do Product Setup. Este componente faz o papel da "página unificada" da V6:
 *  - liga as abas do app às telas da página (hash interno, ou clique no menu para Atividades e Teste);
 *  - entrega o extrato BTG de exemplo quando a página pede (REFDOC: ref-get / ref-open);
 *  - entrega o código da própria página e o do Consultor da V6 quando um sub-documento pede (need-cons-src / need-ct-src);
 *  - mantém o Consultor da V6 num quadro oculto (#pane-consultor), de onde o Detalhe e os Insights leem o Caso 360,
 *    a Visão gerencial e os OKRs (window.__ensure("consultor"), como na V6). */
import { useEffect, useRef, useState } from "react";

const PDF = "/referencias/btg-posicao-consolidada-exemplo.pdf";
const MD = "/referencias/btg-posicao-consolidada-exemplo.md";
const NOME_PDF = "btg-posicao-consolidada-exemplo.pdf";

export interface TelaV6 {
  id: string; nome: string; hash?: string; re?: RegExp; clique?: string; modo?: string;
  /** Elemento que a tela precisa; se a página o perdeu, ela é recarregada direto nesta tela. */
  precisa?: string;
}

/** Telas do Consolidador da V6 (mesmos nomes do menu da página). */
export const TELAS_CONSOLIDADOR: TelaV6[] = [
  { id: "documentacao", nome: "Document Manager", hash: "#/doc", re: /^#\/doc/ },
  { id: "fila", nome: "Fila de Consolidação", hash: "#/fila" },
  { id: "detalhe", nome: "Detalhe da consolidação", hash: "#/detalhe/CS-24081", re: /^#\/detalhe(\/|$)/ },
  { id: "revisao", nome: "Revisão lado a lado", hash: "#/revisao" },
  { id: "classificacao", nome: "Classificação - Regra", hash: "#/regras-class" },
  { id: "match", nome: "Score - Regra", hash: "#/regras-score2" },
  { id: "equalizer", nome: "Equalizer", hash: "#/equalizer" },
  { id: "teste-classificacao", nome: "Teste de classificação", clique: ".ps-nav a[data-class]", modo: "class-mode", precisa: "#classView #classFrame" },
  { id: "atividades", nome: "Atividades", clique: ".ps-nav a[data-atv]", modo: "atv-mode" },
];

/** Insights da V6: a mesma página, em #/insights. */
export const TELAS_INSIGHTS: TelaV6[] = [
  { id: "visao", nome: "Visão Geral", hash: "#/insights", re: /^#\/insights(\/visao)?$/ },
  { id: "gestao", nome: "Insights Gestão", hash: "#/insights/gestao" },
  { id: "okr", nome: "OKR", hash: "#/insights/okr" },
  { id: "ia", nome: "Qualidade da IA", hash: "#/insights/ia" },
];

let fonte: Promise<string> | null = null;
export const fonteConsolidador = () => (fonte ??= import("./consolidadorV6").then((m) => m.html));
let fonteCt: Promise<string> | null = null;
const fonteConsultor = () => (fonteCt ??= import("./consultorV6").then((m) => m.html));

/** Consultor da V6 num quadro oculto, criado uma vez (a V6 mantinha as três páginas abertas lado a lado). */
function garantirConsultor() {
  if (document.getElementById("pane-consultor")) return;
  const pane = document.createElement("div");
  pane.id = "pane-consultor";
  pane.setAttribute("aria-hidden", "true");
  pane.style.cssText = "position:fixed;left:-10000px;top:0;width:1280px;height:900px;visibility:hidden;pointer-events:none";
  const fr = document.createElement("iframe");
  fr.title = "Consultor (V6)";
  fr.tabIndex = -1;
  fr.style.cssText = "width:100%;height:100%;border:0";
  pane.appendChild(fr);
  document.body.appendChild(pane);
  fonteConsultor().then((h) => { fr.srcdoc = h; });
}

function b64(buf: ArrayBuffer) {
  const u = new Uint8Array(buf); let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Respostas às mensagens que, na V6, a página unificada respondia. Instalado uma vez. */
let instalado = false;
export function instalarProtocolo() {
  if (instalado) return;
  instalado = true;
  (window as unknown as { __ensure: (k: string) => void }).__ensure = (k) => { if (k === "consultor") garantirConsultor(); };
  window.addEventListener("message", async (e) => {
    const d = e.data as { type?: string; id?: string; view?: string; page?: number } | null;
    const src = e.source as Window | null;
    if (!d || !d.type || !src) return;
    if (d.type === "ref-get") {
      const r = await fetch(PDF);
      src.postMessage({ type: "ref-data", id: d.id, name: NOME_PDF, b64: b64(await r.arrayBuffer()) }, "*");
    } else if (d.type === "ref-open") {
      window.open(d.view === "md" ? MD : `${PDF}#page=${d.page || 1}`, "_blank", "noopener");
    } else if (d.type === "need-cons-src") {
      src.postMessage({ type: "cons-src", html: await fonteConsolidador() }, "*");
    } else if (d.type === "need-ct-src") {
      src.postMessage({ type: "ct-src", html: await fonteConsultor() }, "*");
    }
  });
}

/** Descobre a tela atual a partir do hash e das classes do corpo da página. */
function telaAtual(w: Window, telas: TelaV6[]): string | null {
  const cls = w.document.body?.classList;
  const porModo = telas.find((t) => t.modo && cls?.contains(t.modo));
  if (porModo) return porModo.id;
  const h = w.location.hash.replace(/\/$/, "");
  const t = telas.find((x) => x.hash === h) ?? telas.find((x) => x.re?.test(h));
  return t?.id ?? null;
}

export function PaginaV6({ telas, tela, onTela, titulo }: {
  telas: TelaV6[]; tela: string; titulo: string;
  /** Chamado quando a navegação dentro da página muda de tela. */
  onTela: (id: string) => void;
}) {
  const fr = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [pronta, setPronta] = useState(false);
  const [geracao, setGeracao] = useState(0);
  const telaRef = useRef(tela);
  telaRef.current = tela;
  const onTelaRef = useRef(onTela);
  onTelaRef.current = onTela;
  const inicial = useRef<TelaV6>(telas.find((t) => t.id === tela) ?? telas[0]!);

  useEffect(() => { instalarProtocolo(); fonteConsolidador().then(setHtml); }, []);

  // a página abre direto na tela pedida (o hash é definido antes dos scripts dela rodarem)
  const srcdoc = html && geracao >= 0 && html.replace("<head>", `<head><script>location.hash=${JSON.stringify(inicial.current.hash ?? "#/fila")}</script>`);

  // tela escolhida nas abas do app → página
  useEffect(() => {
    const w = fr.current?.contentWindow;
    if (!pronta || !w) return;
    if (telaAtual(w, telas) === tela) return;
    const t = telas.find((x) => x.id === tela);
    if (!t) return;
    if (t.precisa && !w.document.querySelector(t.precisa)) {
      // na V6, abrir "Classificação - Regra" leva o Teste de classificação para dentro dela e "Score - Regra" o descarta;
      // aqui a página é reaberta direto na tela pedida
      inicial.current = t; setPronta(false); setGeracao((g) => g + 1);
      return;
    }
    if (t.clique) {
      const go = (n: number) => { const a = w.document.querySelector<HTMLElement>(t.clique!); if (a) a.click(); else if (n < 40) setTimeout(() => go(n + 1), 100); };
      go(0);
    } else if (t.hash) {
      const leave = w.document.querySelector<HTMLElement>(".ps-nav a:not([data-atv]):not([data-class])");
      if (w.document.body.classList.contains("atv-mode") || w.document.body.classList.contains("class-mode")) leave?.click();
      w.location.hash = t.hash;
    }
  }, [tela, pronta, telas]);

  const aoCarregar = () => {
    const w = fr.current?.contentWindow;
    if (!w) return;
    const sync = () => { const id = telaAtual(w, telas); if (id && id !== telaRef.current) onTelaRef.current(id); };
    w.addEventListener("hashchange", sync);
    new (w as unknown as typeof globalThis).MutationObserver(sync).observe(w.document.body, { attributes: true, attributeFilter: ["class"] });
    setPronta(true);
    const t = inicial.current;
    if (t.clique && telaRef.current === t.id) {
      const go = (n: number) => { const a = w.document.querySelector<HTMLElement>(t.clique!); if (a) a.click(); else if (n < 60) setTimeout(() => go(n + 1), 100); };
      go(0);
    }
  };

  return (
    <div className="v6wrap">
      {!srcdoc && <p className="mmut v6load">Carregando o {titulo} da V6…</p>}
      {srcdoc && <iframe key={geracao} ref={fr} className="v6frame" title={titulo} srcDoc={srcdoc} onLoad={aoCarregar} />}
    </div>
  );
}
