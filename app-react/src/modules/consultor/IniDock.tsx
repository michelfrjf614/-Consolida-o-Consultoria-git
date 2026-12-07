/* Início · abinhas laterais "Nova proposta" e "Hub", o Mapa de integração e o botão "Desenho Arquitetural"
 * (V4 da V6_23). As páginas Home Consultoria e Detalhes da integração rodam em PaginaEmbutida. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PaginaEmbutida } from "./paginas/PaginaEmbutida";
import * as arq from "./paginas/arq";

export type IniMode = "ini" | "prop" | "hub";

export function IniDock({ mode, setMode, mapOn, setMap }: { mode: IniMode; setMode: (m: IniMode) => void; mapOn: boolean; setMap: (on: boolean) => void }) {
  const [pin, setPin] = useState(false);
  const [show, setShow] = useState(false);
  const [left, setLeft] = useState(0);
  const [pop, setPop] = useState({ left: 0, top: 8 });
  const [arqOpen, setArqOpen] = useState(false);
  const mapBtn = useRef<HTMLButtonElement>(null);
  const hideT = useRef(0);

  // a barra encosta na lateral do menu quando ele está visível (place da V6)
  const place = () => {
    const sd = document.getElementById("side");
    let x = 0;
    if (sd) { const cs = getComputedStyle(sd), r = sd.getBoundingClientRect(); if (cs.display !== "none" && cs.visibility !== "hidden" && r.width > 0 && r.right > 0 && r.right < innerWidth / 2) x = r.right + 2; }
    setLeft(x);
    const t = mapBtn.current;
    if (t) { const r = t.getBoundingClientRect(); setPop({ left: r.right + 14, top: Math.max(8, r.top + r.height / 2 - 70) }); }
  };
  useLayoutEffect(place, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    addEventListener("resize", place);
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setPin(false); };
    document.addEventListener("keydown", k);
    return () => { removeEventListener("resize", place); document.removeEventListener("keydown", k); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const trocar = (m: IniMode) => { setMode(mode === m ? "ini" : m); setPin(false); window.scrollTo(0, 0); };
  const over = () => { clearTimeout(hideT.current); place(); setShow(true); };
  const out = (e: React.MouseEvent) => {
    const r = e.relatedTarget as HTMLElement | null;
    if (r?.closest?.("#iniDock .idt.map, #mapPop")) return;
    hideT.current = window.setTimeout(() => setShow(false), 250);
  };
  return (
    <>
      <div id="iniDock" role="group" aria-label="Visões do Início" style={{ left }}>
        {([["prop", "Nova proposta"], ["hub", "Hub"]] as [IniMode, string][]).map(([m, l]) => (
          <button key={m} type="button" className={"idt" + (mode === m ? " on" : "")} data-act="ini-mode" data-m={m} aria-pressed={mode === m} onClick={() => trocar(m)}><span className="idv">{l}</span></button>
        ))}
        {mode !== "ini" && (
          <button ref={mapBtn} type="button" className={"idt map" + (mapOn ? " lit" : "") + (pin ? " on" : "")} data-act="map-pin" aria-expanded={pin} aria-controls="mapPop"
            onClick={() => { setPin(!pin); if (pin) setShow(false); place(); }} onMouseOver={over} onMouseOut={out}><span className="idv">Mapa de integração</span></button>
        )}
      </div>
      {mode !== "ini" && (
        <div id="mapPop" role="dialog" aria-label="Mapa de integração" className={(pin ? "pin" : "") + (show ? " show" : "")} style={pop} onMouseOver={over} onMouseOut={out}>
          <div className="mlh"><b>Mapa de integração</b><button type="button" className="mlx" data-act="map-pin" aria-label="Fechar" onClick={() => { setPin(false); setShow(false); }}>×</button></div>
          <p><i className="sw d"></i><span><b>Ação direta</b> dado entregue pela nossa API</span></p>
          <p><i className="sw i"></i><span><b>Indireta</b> calculado no BFF a partir dos dados da API</span></p>
          <button type="button" className={"mtg " + (mapOn ? "on" : "")} data-act="map-tog" role="switch" aria-checked={mapOn} onClick={() => setMap(!mapOn)}><span className="sw2" aria-hidden="true"></span>Mostrar marcação na página</button>
        </div>
      )}
      {mode !== "ini" && (
        <button id="arqBtn" type="button" onClick={() => setArqOpen(true)}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="6" rx="1.5" /><rect x="14" y="15" width="7" height="6" rx="1.5" /><path d="M6.5 9v6a3 3 0 0 0 3 3H14" /></svg>
          <span>Desenho Arquitetural</span>
        </button>
      )}
      {arqOpen && <ArqOv onClose={() => setArqOpen(false)} />}
    </>
  );
}

/** Desenho Arquitetural: detalhes da integração em tela cheia. */
function ArqOv({ onClose }: { onClose: () => void }) {
  const x = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    x.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("keydown", esc, true); try { prev?.focus({ preventScroll: true }); } catch { /* sem foco anterior */ } };
  }, [onClose]);
  return (
    <div id="arqOv" role="dialog" aria-modal="true" aria-label="Desenho Arquitetural: detalhes da integração" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="arqbox">
        <div className="arqh"><div><small>Desenho Arquitetural</small><b>Detalhes da integração</b></div><button ref={x} type="button" className="arqx" aria-label="Fechar" onClick={onClose}>✕</button></div>
        <PaginaEmbutida pg={arq} className="arqpg" />
      </div>
    </div>
  );
}
