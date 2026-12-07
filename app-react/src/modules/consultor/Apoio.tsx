/* Telas de apoio do Consultor (V6_23): Guias por instituição, Automações, Visão gerencial e OKRs. */
import { useState } from "react";
import { AUTOS, INST, OKRS } from "./data";
import { openCases } from "./logic";
import { useConsultor } from "./ConsultorShell";

export function InstIcon({ k, s }: { k: string; s?: number }) {
  const I = INST[k]!;
  const sz = s ? { width: s, height: s } : {};
  return I.logo ? (
    <span className="ic logo" style={s ? sz : undefined}>
      <img src={I.logo} alt="" />
    </span>
  ) : (
    <span className="ic" style={{ background: I.c, ...sz }}>{I.ab}</span>
  );
}

export function Guias() {
  return (
    <>
      <section className="panel">
        <h2>Regras que evitam devolução</h2>
        <div className="rules">
          <div><span>1</span>Mesma data-base em todas as instituições.</div>
          <div><span>4</span>Sem senha: arquivo protegido volta para o consultor.</div>
          <div><span>2</span>PDF gerado pelo internet banking, nunca foto ou print.</div>
          <div><span>5</span>Offshore: Account Statement e Positions do mesmo mês.</div>
          <div><span>3</span><span style={{ all: "unset" }}>Nome do arquivo: <code>INSTITUICAO_tipo_AAAAMM</code></span></div>
          <div><span>6</span>Bens não financeiros: documento ou valor declarado.</div>
        </div>
      </section>
      <div className="grid g2 mt">
        {Object.keys(INST)
          .filter((k) => !INST[k]!.extra)
          .map((k) => (
            <section key={k} className="panel guide" id={"g-" + k}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 12 }}>
                <InstIcon k={k} />
                <h3>{INST[k]!.n}</h3>
              </div>
              <ol className="steps">
                {INST[k]!.how.map((h, i) => (
                  <li key={i}><span>{i + 1}</span>{h}</li>
                ))}
              </ol>
            </section>
          ))}
      </div>
    </>
  );
}

// estado das rotinas, mantido enquanto a página estiver aberta (como na V6)
const autos = AUTOS.map((a) => [...a] as [string, string, boolean]);
export function Automacoes() {
  const { toast } = useConsultor();
  const [, force] = useState(0);
  return (
    <section className="panel">
      <h2>Rotinas ativas</h2>
      <p className="sub">Liga e desliga para a sua operação. Vale para os próximos casos.</p>
      <div className="row-list" style={{ marginTop: 8 }}>
        {autos.map((a, i) => (
          <div key={i} className="item">
            <div>
              <b>{a[0]}</b>
              <small>{a[1]}</small>
            </div>
            <button
              className="toggle"
              role="switch"
              aria-checked={a[2]}
              aria-label={a[0]}
              onClick={() => {
                a[2] = !a[2];
                force((x) => x + 1);
                toast(a[2] ? "Rotina ligada" : "Rotina desligada", a[0] + ".");
              }}
            ></button>
          </div>
        ))}
      </div>
    </section>
  );
}

const OPS = ["NORD Investimentos", "Portfel", "Golden Investimentos", "Monte Bravo", "Consultoria B2C"];
const OFFICE_CLI: Record<string, number> = { "NORD Investimentos": 38, Portfel: 24, "Golden Investimentos": 19, "Monte Bravo": 12 };
export function Gerencial() {
  const open = openCases();
  const d = open.filter((c) => c.e === 0), cs = open.filter((c) => c.e === 1 || c.e === 3), a = open.filter((c) => c.e === 2);
  const seg = (list: typeof open) => {
    const ok = list.filter((c) => c.st !== "aguard" && c.st !== "late").length, ag = list.filter((c) => c.st === "aguard").length, lt = list.filter((c) => c.st === "late").length;
    return (
      <div className="segbar">
        {ok ? <i style={{ flex: ok, background: "#7be4a5" }}></i> : null}
        {ag ? <i style={{ flex: ag, background: "#e6cf1d" }}></i> : null}
        {lt ? <i style={{ flex: lt, background: "#ef7f93" }}></i> : null}
      </div>
    );
  };
  const card = (t: string, list: typeof open, sub: string, col: string) => (
    <div className="stage" style={{ borderLeftColor: col }}>
      <small>{t}</small>
      <b>{list.length}</b>
      <small>{sub}</small>
      {seg(list)}
    </div>
  );
  const b2b = open.filter((c) => c.op !== "Consultoria B2C").length, b2c = open.length - b2b;
  const maxO = 40;
  return (
    <>
      <section className="panel">
        <h2>Clientes por etapa</h2>
        <p className="sub">Onde cada cliente está agora. Barras coloridas mostram a saúde de prazo dentro da etapa.</p>
        <div className="stages">
          {card("Diagnóstico", d, `mapeando custódias · ${d.filter((c) => c.st === "aguard").length} aguardando consultor`, "#6aa6ff")}
          {card("Consolidação", cs, `primeira carteira · ${cs.filter((c) => c.st === "aguard").length} aguardando consultor · ${cs.filter((c) => c.st === "late").length} estourado`, "#e6cf1d")}
          {card("Atualização", a, `ciclo mensal · ${a.filter((c) => c.st === "aguard").length} aguardando consultor`, "#5fd08f")}
        </div>
      </section>
      <div className="grid g2 mt">
        <section className="panel">
          <h2>Clientes plugados por assessoria</h2>
          <p className="sub">B2B (escritórios parceiros) e Consultoria B2C.</p>
          <div className="donut" style={{ marginTop: 14, flexWrap: "wrap" }}>
            <svg width="130" height="130" viewBox="0 0 120 120" role="img" aria-label="124 clientes">
              <circle r="42" cx="60" cy="60" fill="none" stroke="#e6cf1d" strokeWidth="14" pathLength="100" strokeDasharray="75 25" transform="rotate(-90 60 60)" />
              <circle r="42" cx="60" cy="60" fill="none" stroke="#8fe6e0" strokeWidth="14" pathLength="100" strokeDasharray="25 75" strokeDashoffset="-75" transform="rotate(-90 60 60)" />
              <text x="60" y="62" textAnchor="middle" fontSize="20" fontWeight="800" fill="currentColor">124</text>
              <text x="60" y="78" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor">clientes</text>
            </svg>
            <div className="legend" style={{ fontSize: 13.5, flex: 1 }}>
              <i style={{ background: "#e6cf1d" }}></i><span>B2B · escritórios parceiros</span><b>93 (75%)</b>
              <i style={{ background: "#8fe6e0" }}></i><span>Consultoria B2C</span><b>31 (25%)</b>
              <span></span><span className="muted">Casos em aberto: {b2b} B2B · {b2c} B2C</span><span></span>
            </div>
          </div>
        </section>
        <section className="panel">
          <h2>Escritórios B2B</h2>
          <p className="sub">Clientes ativos por escritório e casos em aberto.</p>
          {OPS.map((o) => {
            const n = o === "Consultoria B2C" ? 31 : OFFICE_CLI[o]!;
            const k = open.filter((c) => c.op === o).length;
            return (
              <div key={o} className="hbar">
                <div className="t"><span>{o}</span><span>{n}</span></div>
                <div className="bar"><i style={{ width: (n / maxO) * 100 + "%", background: o === "Consultoria B2C" ? "#8fe6e0" : "#e6cf1d" }}></i></div>
                <small>{k} caso(s) em aberto</small>
              </div>
            );
          })}
        </section>
      </div>
      <section className="panel mt">
        <h2>Casos em aberto por assessoria e etapa</h2>
        <div className="tscroll" style={{ marginTop: 10 }}>
          <table className="tbl">
            <thead>
              <tr><th>Assessoria</th><th className="num">Diagnóstico</th><th className="num">Consolidação</th><th className="num">Atualização</th><th className="num">Correção</th><th className="num">Total</th><th className="num">Precisa do consultor</th></tr>
            </thead>
            <tbody>
              {OPS.map((o) => {
                const l = open.filter((c) => c.op === o), n = (e: number) => l.filter((c) => c.e === e).length, p = l.filter((c) => c.st === "aguard").length;
                return (
                  <tr key={o}>
                    <td><b>{o}</b></td><td className="num">{n(0)}</td><td className="num">{n(1)}</td><td className="num">{n(2)}</td><td className="num">{n(3)}</td>
                    <td className="num"><b>{l.length}</b></td><td className="num">{p || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

const KCARDS: [string, string, string, number][] = [["Prazo médio (E1)", "4,2 d", "meta ≤ 5 d", 1], ["Aprovados na 1ª tentativa", "82%", "meta ≥ 85%", 0], ["Acurácia da IA", "96,4%", "meta ≥ 95%", 1], ["Clientes ativos", "124", "meta 150", 0]];
export function Okrs() {
  return (
    <>
      <div className="kgrid">
        {KCARDS.map((k) => (
          <div key={k[0]} className="kcard"><small>{k[0]}</small><b>{k[1]}</b><em className={k[3] ? "ok-t" : "bad-t"}>{k[2]}</em></div>
        ))}
      </div>
      <div className="grid g2 mt">
        {OKRS.map(([t, rows]) => (
          <section key={t} className="panel">
            <div className="okhead"><h3>{t}</h3><small>{rows.filter((r) => r[4]).length} de {rows.length} no alvo</small></div>
            {rows.map((r) => (
              <div key={r[0]} className="okr">
                <span>{r[0]}</span><span className="v">{r[1]}</span><span className="m">{r[2]}</span>
                <div className="bar"><i style={{ width: r[3] + "%", background: r[4] ? "#7be4a5" : "#e6cf1d" }}></i></div>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
