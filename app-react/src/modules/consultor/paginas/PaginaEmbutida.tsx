/* Roda uma página autônoma da V6_23 (que lá abria num iframe) dentro de um Shadow DOM.
 * O script original recebe um "document" que enxerga só a página (getElementById, querySelector,
 * body), e os ouvintes que ele registra são removidos quando o componente sai da tela. */
import { useEffect, useRef } from "react";

export interface Pagina {
  css: string; body: string; bodyCls: string; fontes: string[];
  run: (document: unknown, window: unknown, localStorage: Storage) => void;
}

/** Fontes da página: @font-face não funciona dentro do Shadow DOM, então vão para o documento. */
function carregarFontes(urls: string[]) {
  urls.forEach((u) => {
    if (document.querySelector(`link[data-pg-font="${u}"]`)) return;
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = u; l.dataset.pgFont = u;
    document.head.appendChild(l);
  });
}

export function PaginaEmbutida({ pg, extraCss = "", extraCls = "", onPronta, className }: {
  pg: Pagina; extraCss?: string; extraCls?: string; className?: string;
  /** Chamado depois que o script da página rodou (com a raiz da página). */
  onPronta?: (root: ShadowRoot, wrap: HTMLElement) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    carregarFontes(pg.fontes);
    const sh = el.shadowRoot ?? el.attachShadow({ mode: "open" });
    sh.innerHTML = `<style>${pg.css}\n${extraCss}</style><div class="hbody ${pg.bodyCls} ${extraCls}">${pg.body}</div>`;
    const wrap = sh.querySelector<HTMLElement>(".hbody")!;
    const offs: (() => void)[] = [];
    const bind = <T,>(o: T, k: keyof T) => (o[k] as unknown as (...a: unknown[]) => unknown).bind(o);
    const doc = new Proxy(document, {
      get(t, k) {
        switch (k) {
          case "getElementById": return (id: string) => sh.getElementById(id);
          case "querySelector": return (s: string) => sh.querySelector(s);
          case "querySelectorAll": return (s: string) => sh.querySelectorAll(s);
          case "body": case "documentElement": return wrap;
          case "head": return sh;
          case "activeElement": return sh.activeElement;
          case "addEventListener": return (ty: string, f: EventListener, o?: AddEventListenerOptions) => { sh.addEventListener(ty, f, o); offs.push(() => sh.removeEventListener(ty, f, o)); };
          case "removeEventListener": return (ty: string, f: EventListener, o?: EventListenerOptions) => sh.removeEventListener(ty, f, o);
        }
        const v = Reflect.get(t, k);
        return typeof v === "function" ? bind(t, k as keyof Document) : v;
      },
    });
    const win = new Proxy(window, {
      get(t, k) {
        if (k === "addEventListener") return (ty: string, f: EventListener, o?: AddEventListenerOptions) => { window.addEventListener(ty, f, o); offs.push(() => window.removeEventListener(ty, f, o)); };
        if (k === "document") return doc;
        const v = Reflect.get(t, k);
        return typeof v === "function" && !/^[A-Z]/.test(String(k)) ? bind(t, k as keyof Window) : v;
      },
    });
    pg.run(doc, win, window.localStorage);
    onPronta?.(sh, wrap);
    return () => { offs.forEach((f) => f()); sh.innerHTML = ""; };
  }, [pg, extraCss, extraCls]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={host} className={className} />;
}
