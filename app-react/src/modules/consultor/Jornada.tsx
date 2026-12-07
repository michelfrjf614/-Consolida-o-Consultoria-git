/* Caso 360 · Fluxograma da jornada e linha do tempo (emb23 da V6_23).
 * Como na V6, é a própria página do Consolidador num quadro, aberta direto no detalhe da consolidação
 * correspondente ao caso (window.__EMB) e posicionada sobre o lugar reservado logo abaixo da Visão geral
 * da carteira (#emb23ph). O quadro é criado uma vez e só troca de caso (mensagem emb22-case). */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CASES } from "./data";
import { fonteConsolidador, instalarProtocolo } from "../consolidador/v6/PaginaV6";

const IDS = ["CS-24081", "CS-24073", "CS-24095", "CS-24099", "CS-24102", "CS-24103"];

/** Mesma regra da V6 (consId23): o caso da Marina vai para a CS-24081; os outros, por um hash do id. */
export function consId23(cid: string) {
  if (cid === CASES[4]?.id || cid === "C1-2432") return "CS-24081";
  let h = 0;
  for (const ch of cid) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return IDS[h % IDS.length]!;
}

export function Jornada({ casoId }: { casoId: string }) {
  const host = useRef<HTMLElement>(null);
  const fr = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [alt, setAlt] = useState(240);
  const want = consId23(casoId);
  const primeiro = useRef(want);

  useEffect(() => { instalarProtocolo(); fonteConsolidador().then(setSrc); }, []);

  // troca de caso sem recriar o quadro
  useEffect(() => { try { fr.current?.contentWindow?.postMessage({ type: "emb22-case", id: want }, "*"); } catch { /* quadro ainda carregando */ } }, [want]);

  // altura informada pela página (emb22-h)
  useEffect(() => {
    const m = (e: MessageEvent) => {
      const d = e.data as { type?: string; h?: number } | null;
      if (d?.type === "emb22-h" && fr.current && e.source === fr.current.contentWindow && (d.h ?? 0) > 200) setAlt(d.h!);
    };
    addEventListener("message", m);
    return () => removeEventListener("message", m);
  }, []);

  // place23: o quadro fica por cima do lugar reservado, com a mesma largura
  useLayoutEffect(() => {
    const place = () => {
      const h = host.current, ph = document.getElementById("emb23ph");
      if (!h) return;
      if (!ph) { h.hidden = true; return; }
      h.hidden = false;
      const par = h.parentElement!;
      if (getComputedStyle(par).position === "static") par.style.position = "relative";
      const fh = fr.current ? alt : 60;
      if (ph.style.height !== fh + "px") ph.style.height = fh + "px";
      const pr = par.getBoundingClientRect(), r = ph.getBoundingClientRect();
      Object.assign(h.style, { position: "absolute", left: r.left - pr.left + "px", top: r.top - pr.top + "px", width: r.width + "px", margin: "0" });
    };
    place();
    const t = setInterval(place, 300);
    addEventListener("resize", place);
    return () => { clearInterval(t); removeEventListener("resize", place); };
  }, [alt, src]);

  const srcdoc = src && src.replace(/<head([^>]*)>/i, `<head$1><script>window.__EMB={id:${JSON.stringify(primeiro.current)}};</script>`);
  return (
    <section ref={host} id="emb23" className="emb23" aria-label="Fluxograma da jornada e linha do tempo">
      {srcdoc ? <iframe ref={fr} className="emb23f" title="Fluxograma da jornada e linha do tempo" scrolling="no" srcDoc={srcdoc} style={{ height: alt }} />
        : <p className="muted emb23l">Carregando o fluxograma da jornada…</p>}
    </section>
  );
}
