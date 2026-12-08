import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import { CASES, NAV, ST, SUG, TITLES, FEED } from "./data";
import { answer, esc, norm, pending } from "./logic";
import { IcBell, IcBurger, IcChat, IcChevron, IcHelp, IcSearch, IcStar, NAV_ICON, XpLogo } from "./icons";
import "./consultor.css";
import { reiniciar } from "./nova/estado";
import { instalarDestaques } from "./destaques";

/** Estado compartilhado entre as telas do Consultor (na V6 eram variáveis globais). */
interface Ctx {
  view: string;
  go: (v: string, arg?: string) => void;
  openCase: (id: string) => void;
  caseFilter: string;
  setFilter: (f: string, irParaCasos?: boolean) => void;
  mes: string;
  setMes: (m: string) => void;
  toast: (t: string, s?: string) => void;
  /** Título e subtítulo da página trocados pela própria tela (visões do Início); null volta ao padrão. */
  setHead: (h: [string, string] | null) => void;
}
const ConsultorCtx = createContext<Ctx | null>(null);
export const useConsultor = () => {
  const c = useContext(ConsultorCtx);
  if (!c) throw new Error("fora do Consultor");
  return c;
};

const SHORT: Record<string, string> = { inicio: "Início", nova: "Novo caso", casos: "Casos", caso: "Caso 360", relatorio: "Relatório", gerencial: "Gerencial", okrs: "OKRs", guias: "Guias", automacoes: "Automações" };
const LS = "catch1-soma-fav";
type Fav = { pages: string[]; cases: string[] };
function lerFav(): Fav {
  const f: Fav = { pages: [], cases: ["C1-2432"] };
  try {
    const v = localStorage.getItem(LS);
    if (v) Object.assign(f, JSON.parse(v));
  } catch {
    /* sem armazenamento: usa o padrão */
  }
  return f;
}

type Msg = { who: "bot" | "me"; html: string };

export function ConsultorShell() {
  const loc = useLocation();
  const nav = useNavigate();
  const parts = loc.pathname.replace(/^\/consultor\/?/, "").split("/");
  const view = TITLES[parts[0] ?? ""] ? parts[0]! : "inicio";

  const [caseFilter, setCaseFilter] = useState("all");
  const [mes, setMes] = useState("2026-10");
  const [fav, setFav] = useState<Fav>(lerFav);
  const [fly, setFly] = useState(false);
  const [flyQ, setFlyQ] = useState("");
  const [menu, setMenu] = useState(false);
  const [ast, setAst] = useState(false);
  const [drw, setDrw] = useState(false);
  const [gq, setGq] = useState("");
  const [gIdx, setGIdx] = useState(-1);
  const [gOpen, setGOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ who: "bot", html: "Olá, Gabriel. Pergunte sobre qualquer caso seu ou toque numa sugestão." }]);
  const [askin, setAskin] = useState("");
  const [toastState, setToastState] = useState<{ t: string; s: string; on: boolean }>({ t: "", s: "", on: false });
  const toastT = useRef<number>(0);
  const msgsRef = useRef<HTMLDivElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  useEffect(() => instalarDestaques(raiz.current!), []);

  const go = useCallback((v: string, arg?: string) => {
    setFly(false);
    setMenu(false);
    nav("/consultor/" + v + (arg ? "/" + encodeURIComponent(arg) : ""));
    window.scrollTo(0, 0);
  }, [nav]);
  const openCase = useCallback((id: string) => {
    setAst(false);
    setDrw(false);
    go("caso", id);
  }, [go]);
  const toast = useCallback((t: string, s = "") => {
    setToastState({ t, s, on: true });
    window.clearTimeout(toastT.current);
    toastT.current = window.setTimeout(() => setToastState((x) => ({ ...x, on: false })), 3400);
  }, []);
  // Na V6 o filtro só mudava a variável; aqui, vindo do Início, também abre Meus casos.
  const setFilter = useCallback((f: string, irParaCasos = true) => {
    setCaseFilter(f);
    if (irParaCasos && view !== "casos") go("casos");
  }, [view, go]);

  useEffect(() => {
    try {
      localStorage.setItem(LS, JSON.stringify(fav));
    } catch {
      /* ignora */
    }
  }, [fav]);
  useEffect(() => {
    const el = msgsRef.current;
    if (el) el.scrollTop = 1e6;
  }, [msgs]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "Escape") {
        setAst(false);
        setDrw(false);
      }
      if (e.key === "/" && !t.matches("input,textarea,select,[contenteditable]")) {
        e.preventDefault();
        document.getElementById("gq")?.focus();
      }
    };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);

  const n = pending().length;
  const [head, setHead] = useState<[string, string] | null>(null);
  const ctx = useMemo<Ctx>(() => ({ view, go, openCase, caseFilter, setFilter, mes, setMes, toast, setHead }), [view, go, openCase, caseFilter, setFilter, mes, toast]);

  /* busca global */
  const gRes = useMemo(() => {
    const qn = norm(gq.trim());
    if (qn.length < 2) return null;
    const pages = Object.keys(TITLES).filter((k) => norm(TITLES[k]!.join(" ")).includes(qn)).map((k) => ({ t: "p", k, l: TITLES[k]![0], s: TITLES[k]![1] }));
    const cs = CASES.filter((c) => norm(c.cli + " " + c.id + " " + c.op + " " + c.owner).includes(qn)).slice(0, 6).map((c) => ({ t: "c", k: c.id, l: c.cli, s: c.id + " · " + c.op }));
    return { pages, cs, items: [...cs, ...pages] };
  }, [gq]);
  const gPick = (i: number) => {
    const x = gRes?.items[i];
    if (!x) return;
    setGq("");
    setGOpen(false);
    setGIdx(-1);
    if (x.t === "c") openCase(x.k);
    else go(x.k);
  };

  const ask = (q: string) => {
    setMsgs((m) => [...m, { who: "me", html: esc(q) }]);
    window.setTimeout(() => {
      const r = answer(q);
      setMsgs((m) => [...m, { who: "bot", html: r.html }]);
      if (r.go) window.setTimeout(() => go(r.go!), 400);
    }, 250);
  };

  const favToggle = (tipo: "pages" | "cases", k: string) =>
    setFav((f) => ({ ...f, [tipo]: f[tipo].includes(k) ? f[tipo].filter((x) => x !== k) : [...f[tipo], k] }));

  const pageRow = (k: string) => {
    const on = fav.pages.includes(k);
    return (
      <div key={k} className={"frow " + (view === k ? "on" : "")}>
        <button className="fgo" onClick={() => go(k)}>{TITLES[k]![0]}</button>
        <button className="star" aria-pressed={on} aria-label={`${on ? "Remover dos" : "Adicionar aos"} favoritos: ${TITLES[k]![0]}`} onClick={() => favToggle("pages", k)}>
          <IcStar />
        </button>
      </div>
    );
  };
  const caseRow = (c: (typeof CASES)[number]) => {
    const on = fav.cases.includes(c.id);
    return (
      <div key={c.id} className="frow">
        <button className="fgo" onClick={() => openCase(c.id)}>
          {c.cli}
          <small>{c.id} · {c.op}</small>
        </button>
        <button className="star" aria-pressed={on} aria-label={`${on ? "Remover dos" : "Adicionar aos"} favoritos: ${c.cli}`} onClick={() => favToggle("cases", c.id)}>
          <IcStar />
        </button>
      </div>
    );
  };
  const fq = norm(flyQ.trim());
  const found = fq.length >= 2 ? CASES.filter((c) => norm(c.cli + " " + c.id + " " + c.op).includes(fq)).slice(0, 6) : null;
  const favC = fav.cases.map((id) => CASES.find((c) => c.id === id)).filter((c): c is (typeof CASES)[number] => !!c);
  const favP = fav.pages.filter((k) => TITLES[k]);

  // cliques em botões gerados como HTML (respostas do assistente)
  const onHtmlClick = (e: React.MouseEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act='open-case']");
    if (b?.dataset.id) openCase(b.dataset.id);
  };

  const [ttl, stl] = (view === "inicio" && head) || TITLES[view]!;
  return (
    <ConsultorCtx.Provider value={ctx}>
      <div ref={raiz} className={"consultor" + (menu ? " menu-open" : "")}>
        <div className="app">
          <aside className={"side" + (fly ? " wide" : "") + (menu ? " open" : "")} id="side" aria-label="Navegação principal">
            <button className="rl-logo" aria-label="Abrir menu completo" aria-expanded={fly} aria-controls="fly" onClick={() => setFly(!fly)}>
              <b>C1</b>
            </button>
            <nav className="nav" id="nav">
              {NAV.map(([, items], gi) => [
                gi ? <div key={"s" + gi} className="rsep" aria-hidden="true"></div> : null,
                ...items.map(([k, l, c]) => (
                  <button key={k} data-g={gi} className={view === k ? "on" : ""} aria-current={view === k ? "page" : undefined} title={l} aria-label={l} onClick={() => go(k)}>
                    {NAV_ICON[k]}
                    <span className="l">{SHORT[k] || l}</span>
                    {c && n ? <span className="cnt">{n}</span> : null}
                  </button>
                )),
              ])}
            </nav>
            <div className="side-foot">
              <button className="rl-ic" aria-label="Perguntar ao assistente" title="Ajuda" onClick={() => { setAst(true); setDrw(false); }}>
                <IcHelp />
              </button>
              <span className="pw" title="Powered by XP Inc">
                <i className="xplogo"><XpLogo /></i>Powered by XP Inc
              </span>
            </div>
          </aside>
          <div className={"fly" + (fly ? " open" : "")} id="fly" aria-label="Menu completo">
            {favP.length > 0 && (
              <div className="fsec hl">
                <h6>Favoritos</h6>
                {favP.map(pageRow)}
              </div>
            )}
            {NAV.map(([g, items]) => (
              <div key={g} className="fsec">
                <h6>{g}</h6>
                {items.map(([k]) => pageRow(k))}
              </div>
            ))}
            <div className="fsec">
              <h6>Casos</h6>
              <div className="fsearch">
                <input id="flyq" placeholder="Buscar cliente ou caso" value={flyQ} autoComplete="off" aria-label="Buscar cliente ou caso" onChange={(e) => setFlyQ(e.target.value)} />
                <IcSearch s={15} />
              </div>
              <div id="flyres">
                {found ? (
                  found.length ? found.map(caseRow) : <div className="fempty">Nenhum caso encontrado.</div>
                ) : (
                  <>
                    <div className="fsub">Casos favoritados</div>
                    {favC.length ? favC.map(caseRow) : <div className="fempty">Marque a estrela de um caso para ele aparecer aqui.</div>}
                  </>
                )}
              </div>
            </div>
          </div>
          <div className={"scrim" + (fly || menu ? " on" : "")} id="scrim" onClick={() => { setFly(false); setMenu(false); }}></div>
          <div className="main">
            <header className="top">
              <button className="burger" aria-label="Abrir menu" onClick={() => setFly(!fly)}>
                <IcBurger />
              </button>
              <div className="gsearch">
                <input
                  id="gq"
                  type="search"
                  placeholder="Buscar cliente, caso ou página"
                  autoComplete="off"
                  aria-label="Buscar cliente, caso ou página"
                  aria-controls="gres"
                  value={gq}
                  onChange={(e) => { setGq(e.target.value); setGIdx(-1); setGOpen(true); }}
                  onBlur={() => window.setTimeout(() => setGOpen(false), 150)}
                  onKeyDown={(e) => {
                    const L = gRes?.items.length ?? 0;
                    if (e.key === "ArrowDown" && L) { e.preventDefault(); setGIdx((gIdx + 1) % L); }
                    else if (e.key === "ArrowUp" && L) { e.preventDefault(); setGIdx((gIdx - 1 + L) % L); }
                    else if (e.key === "Enter" && L) { e.preventDefault(); gPick(gIdx < 0 ? 0 : gIdx); }
                    else if (e.key === "Escape") setGOpen(false);
                  }}
                />
                <IcSearch />
                <div className="gres" id="gres" hidden={!gRes || !gOpen}>
                  {gRes && (gRes.items.length ? (
                    <>
                      {gRes.cs.length > 0 && <h6>Casos</h6>}
                      {gRes.cs.map((x, i) => (
                        <button key={x.k} className={i === gIdx ? "act" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => gPick(i)}>
                          <span>{x.l}</span><small>{x.s}</small>
                        </button>
                      ))}
                      {gRes.pages.length > 0 && <h6>Páginas</h6>}
                      {gRes.pages.map((x, i) => (
                        <button key={x.k} className={i + gRes.cs.length === gIdx ? "act" : ""} onMouseDown={(e) => e.preventDefault()} onClick={() => gPick(i + gRes.cs.length)}>
                          <span>{x.l}</span><small>{x.s}</small>
                        </button>
                      ))}
                    </>
                  ) : (
                    <div className="none">Nada encontrado. Tente o nome do cliente ou o código do caso.</div>
                  ))}
                </div>
              </div>
              <div className="acts">
                <button className="tbtn" aria-label="Últimas atualizações" onClick={() => { setDrw(true); setAst(false); }}>
                  <IcChevron />
                  <span className="tl-t">Atualizações</span>
                </button>
                <button className="tbtn sq" aria-label="Pendências" onClick={() => { setDrw(true); setAst(false); }}>
                  <IcBell />
                  <span className="bdg" id="bellN" hidden={!n}>{n}</span>
                </button>
                <div className="who">
                  <div className="avatar" title="Gabriel Bordes">GB</div>
                  <span>
                    <b>Gabriel Bordes</b>
                    <small>NORD Investimentos · B2B</small>
                  </span>
                </div>
              </div>
            </header>
            <div className="phead">
              <div>
                <h1 id="ttl">{ttl}</h1>
                <p id="stl">{stl}</p>
              </div>
              <div className="pacts">
                <button className="btn pri" onClick={() => { reiniciar(); go("nova"); }}>Novo caso</button>
              </div>
            </div>
            <main className="content" id="view">
              <Outlet />
            </main>
          </div>
        </div>

        <button className={"fab" + (ast || drw ? " hide" : "")} id="fab" aria-label="Perguntar ao assistente" onClick={() => { setAst(true); setDrw(false); }}>
          <IcChat />
        </button>

        <section className={"ast" + (ast ? " open" : "")} id="ast" aria-label="Assistente">
          <div className="ah">
            <div className="lg">C1</div>
            <div>
              <b>Assistente</b>
              <small>Responde com os dados dos seus casos</small>
            </div>
            <button aria-label="Fechar" onClick={() => setAst(false)}>×</button>
          </div>
          <div className="msgs" id="msgs" ref={msgsRef} onClick={onHtmlClick}>
            {msgs.map((m, i) => (
              <div key={i} className={"m " + m.who} dangerouslySetInnerHTML={{ __html: m.html }} />
            ))}
          </div>
          <div className="sug" id="sug">
            {SUG.map((s) => (
              <button key={s} onClick={() => ask(s)}>{s}</button>
            ))}
          </div>
          <form id="askf" onSubmit={(e) => { e.preventDefault(); const v = askin.trim(); if (!v) return; setAskin(""); ask(v); }}>
            <input id="askin" placeholder="Ex.: como está a Marina Duarte?" autoComplete="off" value={askin} onChange={(e) => setAskin(e.target.value)} />
            <button className="btn pri sm" type="submit">Enviar</button>
          </form>
        </section>

        <section className={"drw" + (drw ? " open" : "")} id="drw" aria-label="Últimas atualizações">
          <div className="ah">
            <div className="lg"><IcDocMini /></div>
            <div>
              <b>Últimas atualizações</b>
              <small>O que mudou nos seus casos</small>
            </div>
            <button aria-label="Fechar" onClick={() => setDrw(false)}>×</button>
          </div>
          <div className="dbody" id="drwBody">
            <div className="dsec">Precisa da sua ação</div>
            <div className="dbox">
              {pending().length ? (
                pending().map((c) => (
                  <button key={c.id} className="item" onClick={() => openCase(c.id)}>
                    <div>
                      <b>{c.cli}</b>
                      <small>{c.id} · {c.upd}</small>
                    </div>
                    <span className={"badge " + ST.aguard[1]}>{ST.aguard[0]}</span>
                  </button>
                ))
              ) : (
                <div className="dempty"><i>✓</i>Nada pendente com você.</div>
              )}
            </div>
            <div className="dsec">Hoje e ontem</div>
            <div className="dbox">
              {FEED.map((f) => {
                const i = f.indexOf(" · ");
                return (
                  <div key={f} className="ev">
                    <time>{i > 0 ? f.slice(0, i) : ""}</time>
                    <span>{i > 0 ? f.slice(i + 3) : f}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="dfoot">
            <button className="btn soft" onClick={() => { setDrw(false); go("casos"); }}>Ver todos os casos</button>
          </div>
        </section>
        <div className={"toast" + (toastState.on ? " show" : "")} id="toast" role="status" aria-live="polite">
          <b>{toastState.t}</b>
          <small>{toastState.s}</small>
        </div>
      </div>
    </ConsultorCtx.Provider>
  );
}

function IcDocMini() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="2" width="10" height="12" rx="2" />
      <path d="M5.5 6h5M5.5 9h5" strokeLinecap="round" />
    </svg>
  );
}
