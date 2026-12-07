/* Início do Consultor (versão final da V6_23): destaque, indicadores, insights da carteira, ações e feed. */
import { useEffect, useRef, useState } from "react";
import { CASES, FEED, ST, type StKey } from "./data";
import { brlMi, caseDays, openCases, pctInt } from "./logic";
import { useConsultor } from "./ConsultorShell";
import { HeroViz } from "./HeroViz";
import { Badge } from "./Casos";
import { reiniciar } from "./nova/estado";
import { IniDock, type IniMode } from "./IniDock";
import { PaginaEmbutida } from "./paginas/PaginaEmbutida";
import * as hub from "./paginas/hub";
import { HUB_CSS, NPCSS } from "./paginas/hubExtra";

const SC: [StKey, string][] = [["diag", "#6aa6ff"], ["aguard", "#e6cf1d"], ["cons", "#3c8fa6"], ["qa", "#9b7be0"], ["late", "#ef6a7f"]];
/* na "Nova proposta" os insights usam a paleta do Início (RECOL da V6_23) */
const RECOL: Record<string, string> = { "#6aa6ff": "#3d3d38", "#e6cf1d": "#E8C800", "#3c8fa6": "#8A8A83", "#9b7be0": "#C9C9C2", "#ef6a7f": "#D64545" };
const FILTRO_DO_STATUS: Partial<Record<StKey, string>> = { aguard: "aguard", diag: "diag", cons: "cons" };

export function Inicio() {
  const { go, setFilter, openCase, setHead } = useConsultor();
  const [insOpen, setInsOpen] = useState(false);
  // visões do Início: padrão, "Nova proposta" (Início + Home Consultoria) e "Hub" (só a Home Consultoria)
  const [mode, setMode] = useState<IniMode>("ini");
  const [mapOn, setMapOn] = useState(true);
  const hubRoot = useRef<ShadowRoot | null>(null);
  useEffect(() => {
    setHead(mode === "hub" ? ["Hub", "Home Consultoria · carteira de clientes sob sua consultoria"] : mode === "prop" ? ["Nova proposta", "Início do consultor com a Home Consultoria ao final"] : null);
  }, [mode, setHead]);
  useEffect(() => () => setHead(null), [setHead]);
  const pronta = (sh: ShadowRoot) => {
    hubRoot.current = sh;
    const m = sh.getElementById("mapToggle") as HTMLInputElement | null;
    if (m) { setMapOn(m.checked); m.addEventListener("change", () => setMapOn(m.checked)); }
  };
  const prontaNp = (sh: ShadowRoot) => {
    const c = sh.getElementById("carteira"), v = [...sh.querySelectorAll("section.sec")].find((x) => x !== c);
    if (c && v) c.after(v);
    pronta(sh);
  };
  const setMap = (on: boolean) => {
    const m = hubRoot.current?.getElementById("mapToggle") as HTMLInputElement | null;
    if (m) { m.checked = on; m.dispatchEvent(new Event("change")); } else setMapOn(on);
  };

  // indicadores (Início final da V6)
  const all = CASES, done = all.filter((c) => c.st === "done"), open = openCases();
  const late = all.filter((c) => c.st === "late" || c.prazo > 100), act = all.filter((c) => c.st === "aguard");
  const aumOpen = open.reduce((s, c) => s + c.aum, 0);
  const avg = done.length ? done.reduce((s, c) => s + caseDays(c), 0) / done.length : 0;

  // insights calculados dos casos em aberto
  const sc = SC.map(([k, c0]) => [k, mode === "prop" ? RECOL[c0] ?? c0 : c0] as const).map(([k, c]) => [k, c, open.filter((x) => x.st === k).length] as const).filter((x) => x[2]);
  const tot = open.length || 1;
  const byOp: Record<string, number> = {};
  open.forEach((c) => { byOp[c.op] = (byOp[c.op] || 0) + c.aum; });
  const ops = Object.entries(byOp).sort((a, b) => b[1] - a[1]);
  const mx = ops.length ? ops[0]![1] : 1, ta = ops.reduce((t, x) => t + x[1], 0) || 1;
  const ag = open.filter((c) => c.st === "aguard"), agv = ag.reduce((t, c) => t + c.aum, 0);
  const risk = open.slice().sort((a, b) => b.prazo - a.prazo)[0];
  const diag = open.filter((c) => c.st === "diag");
  const IF: Record<string, number> = {};
  open.forEach((c) => { if (c.inst === "a mapear") return; c.inst.split(" · ").forEach((k) => { IF[k] = (IF[k] || 0) + 1; }); });
  const ifs = Object.entries(IF).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const top = ops[0];
  type Ins = { lv: string; t: string; d: string; cta: string; onClick: () => void };
  const ins = [
    ag.length && { lv: "alta", t: `${brlMi(agv)} parados aguardando você`, d: `${ag.length} caso(s) com o prazo pausado até a sua resposta. Responder primeiro libera o maior volume.`, cta: "Ver casos", onClick: () => setFilter("me") },
    risk && { lv: "media", t: `${risk.id} · ${risk.cli} está em ${risk.prazo}% do prazo`, d: `Status ${ST[risk.st][0].toLowerCase()}, owner ${risk.owner}. Vale acompanhar de perto hoje.`, cta: "Abrir caso", onClick: () => openCase(risk.id) },
    top && { lv: "info", t: `${top[0]} concentra ${pctInt((top[1] / ta) * 100)} do AuM em andamento`, d: "Uma conversa de alinhamento com essa assessoria acelera boa parte da esteira.", cta: "Visão gerencial", onClick: () => go("gerencial") },
    diag.length && { lv: "info", t: `${diag.length} diagnóstico(s) em aberto`, d: "Assim que as custódias estiverem mapeadas, converta em primeira consolidação para não perder o cliente.", cta: "Ver diagnósticos", onClick: () => setFilter("diag") },
    ifs.length && { lv: "ok", t: `Instituições mais frequentes: ${ifs.map(([k, n]) => `${k} (${n})`).join(", ")}`, d: "Deixe os guias de exportação dessas instituições à mão para evitar devoluções.", cta: "Abrir guias", onClick: () => go("guias") },
  ].filter(Boolean) as Ins[];

  const insg = (
    <div className="insg">
      <div className="insc">
        <h3>Casos em aberto por status</h3>
        <p className="sub">{open.length} casos na esteira</p>
        <div className="sbar" role="img" aria-label="Distribuição por status">
          {sc.map(([k, c, n]) => <i key={k} style={{ flex: n, background: c }} title={`${ST[k][0]}: ${n}`}></i>)}
        </div>
        <ul className="slist">
          {sc.map(([k, c, n]) => (
            <li key={k}>
              <button onClick={() => setFilter(FILTRO_DO_STATUS[k] || "all")}>
                <i style={{ background: c }}></i>
                <span>{ST[k][0]}</span>
                <b>{n}</b>
                <em>{pctInt((n / tot) * 100)}</em>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="insc">
        <h3>AuM em consolidação por assessoria</h3>
        <p className="sub">{brlMi(ta)} em {open.length} casos</p>
        <div className="obars">
          {ops.map(([o, v]) => (
            <div key={o} className="ob">
              <span>{o}</span>
              <div><i style={{ width: Math.max(3, (v / mx) * 100) + "%" }}></i></div>
              <b>{brlMi(v)}</b>
            </div>
          ))}
        </div>
      </div>
      <div className="insc ilist">
        <h3>O que os números dizem</h3>
        <p className="sub">Leituras automáticas dos seus casos</p>
        {ins.map((x) => (
          <div key={x.t} className={"ins " + x.lv}>
            <i aria-hidden="true"></i>
            <div>
              <b>{x.t}</b>
              <p>{x.d}</p>
              <button className="linkbtn" onClick={x.onClick}>{x.cta}</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
  const grid = (
    <div className="grid g3 mt">
      <section className="panel">
        <h2>Precisa da sua ação</h2>
        <p className="sub">Um documento seu destrava o caso.</p>
        <div className="row-list" style={{ marginTop: 10 }}>
          {act.map((c) => (
            <button key={c.id} className="item" onClick={() => openCase(c.id)}>
              <div>
                <b>{c.cli}</b>
                <small>{c.id} · {c.upd}</small>
              </div>
              <Badge st={c.st} />
            </button>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>O que aconteceu hoje</h2>
        <p className="sub">Você não precisa perguntar; o sistema avisa.</p>
        <div className="feed">
          {FEED.map((f) => <div key={f}>{f}</div>)}
        </div>
      </section>
    </div>
  );
  const hero = (
    <section className="hero">
      <div className="hrow">
        <div className="txt">
          <h2>Muitos extratos entram. Uma carteira sai.</h2>
          <p>Envie os documentos de todas as instituições de custódia do cliente em um único lugar. A plataforma confere na hora se o pacote está completo, abre o caso na esteira e avisa você em cada etapa.</p>
          <div className="ctas">
            <button className="btn pri" onClick={() => { reiniciar(); go("nova"); }}>Começar uma consolidação</button>
            <button className="btn" onClick={() => go("guias")}>Como exportar cada extrato</button>
          </div>
        </div>
        <HeroViz />
      </div>
      <div className="ckpi ini">
        <button className="ck kl" onClick={() => go("casos")}>
          <small>Casos em aberto</small>
          <b>{open.length}</b>
          <span>{late.length} fora do SLA</span>
        </button>
        <div className="ck dark kl" tabIndex={0}>
          <small>AuM em consolidação</small>
          <b>{brlMi(aumOpen)}</b>
          <span>{open.length} pedidos em andamento</span>
        </div>
        <button className="ck kl" onClick={() => setFilter("me")}>
          <small><i className="kd" style={{ background: "#8a4b2a" }}></i>Aguardando você</small>
          <b className="brown">{act.length}</b>
          <span>Responda para destravar</span>
        </button>
        <div className="ck kl" tabIndex={0}>
          <small>Tempo médio de conclusão</small>
          <b>{avg.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}<em> dias</em></b>
          <span>SLA de 5 dias corridos</span>
        </div>
      </div>
    </section>
  );
  const insSec = (sub: string, body: React.ReactNode) => (
    <section className="panel mt ini-ins npins">
      <details id="npIns" open={insOpen} onToggle={(e) => setInsOpen((e.target as HTMLDetailsElement).open)}>
        <summary>
          <span className="npsh">
            <h2>Insights da carteira</h2>
            <p className="sub">{sub}</p>
          </span>
          <span className="npchev" aria-hidden="true"></span>
        </summary>
        <div className="npbody">{body}</div>
      </details>
    </section>
  );
  const SUB = "Calculados a partir dos casos em aberto, os mesmos de Meus casos.";
  return (
    <>
      {mode === "hub" ? (
        <div className="hubwrap"><PaginaEmbutida pg={hub} extraCss={HUB_CSS} onPronta={pronta} /></div>
      ) : mode === "prop" ? (
        <div className="npwrap">
          <div className="ini2">{hero}</div>
          <section className="propsec" aria-label="Home Consultoria">
            <div className="hubwrap"><PaginaEmbutida pg={hub} extraCss={HUB_CSS + NPCSS} extraCls="np" onPronta={prontaNp} /></div>
          </section>
          {insSec("Ações pendentes, o que aconteceu hoje e leituras dos casos em aberto. " + SUB, <>{grid}{insg}</>)}
        </div>
      ) : (
        <div className="ini2">
          {hero}
          {insSec(SUB, insg)}
          {grid}
        </div>
      )}
      <IniDock mode={mode} setMode={setMode} mapOn={mapOn} setMap={setMap} />
    </>
  );
}
