/* Relatório consolidado (V6_23): barra de liberação, moeda de apresentação, alocação e posições por instituição. */
import { useState } from "react";
import { ALLOC, BYINST, POS, TOTAL } from "./data";
import { useConsultor } from "./ConsultorShell";
import { InstIcon } from "./Apoio";
import { INST } from "./data";

const FX = 5.52;
const pct = (a: number, b: number) => ((a / b) * 100).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%";

function Donut({ segs, label }: { segs: [string, number, string][]; label: string }) {
  const tot = segs.reduce((a, s) => a + s[1], 0);
  let off = 0;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" role="img" aria-label={label}>
      {segs.map((s) => {
        const p = (s[1] / tot) * 100;
        const el = <circle key={s[0]} r="40" cx="60" cy="60" fill="none" stroke={s[2]} strokeWidth="16" pathLength="100" strokeDasharray={`${p} ${100 - p}`} strokeDashoffset={-off} transform="rotate(-90 60 60)" />;
        off += p;
        return el;
      })}
      <text x="60" y="57" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1b2340">por</text>
      <text x="60" y="71" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1b2340">{label}</text>
    </svg>
  );
}

let moedaGuardada = "BRL";
export function Relatorio() {
  const { toast } = useConsultor();
  const [moeda, setMoedaS] = useState(moedaGuardada);
  const setMoeda = (m: string) => { moedaGuardada = m; setMoedaS(m); };
  const money = (n: number) => (moeda === "USD" ? "US$ " + Math.round(n / FX).toLocaleString("pt-BR") : "R$ " + Math.round(n).toLocaleString("pt-BR"));
  const max = ALLOC[0]![1];
  const porMoeda: [string, number, string][] = [["BRL", TOTAL - 6282800, "#5fa463"], ["USD", 6282800, "#e2cb1a"]];
  return (
    <>
      <div className="rbar">
        <span className="ok">● Liberada após validação</span>
        <span>Versão 1 · gerada 04/09/2026 09:20</span>
        <span className="r">
          <select id="moedaSel" aria-label="Moeda de apresentação" value={moeda} onChange={(e) => setMoeda(e.target.value)}>
            <option value="BRL">Apresentar em BRL</option>
            <option value="USD">Apresentar em USD</option>
          </select>
          <button className="btn pri sm" onClick={() => toast("Relatório enviado", "PDF enviado ao consultor e por e-mail.")}>Enviar ao consultor</button>
        </span>
      </div>
      <article className="paper">
        <div className="hd">
          <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="17" fill="none" stroke="#5fb8b2" strokeWidth="3" />
            <path d="M20 3a17 17 0 0 1 17 17" fill="none" stroke="#e6c400" strokeWidth="3" />
            <path d="M14 27V15l6-4 6 4v12" fill="none" stroke="#1b2340" strokeWidth="2.5" />
          </svg>
          <div>
            <h2>Relatório de consolidação patrimonial</h2>
            <div className="meta"><b>Marina Duarte</b> · CPF ***.456.789-** · código XP 884512</div>
            <div className="meta">Data-base <b>31/08/2026</b> · moeda de apresentação <b>{moeda}</b> · câmbio USD/BRL 5,52 · consultor Gabriel Bordes · NORD Investimentos</div>
          </div>
        </div>
        <div className="kpis">
          <div><small>Patrimônio total</small><b>{money(TOTAL)}</b></div>
          <div><small>Ativos financeiros</small><b>{money(31789000)}</b><span>95,2% do total</span></div>
          <div><small>Rentabilidade no mês</small><b>1,10%</b><span>CDI 0,87%</span></div>
          <div><small>Rentabilidade no ano</small><b>10,21%</b><span>CDI 7,21%</span></div>
        </div>
        <div className="sec">Alocação consolidada</div>
        <div className="alloc">
          <div>
            {ALLOC.map((a) => (
              <div key={a[0]} className="al">
                <span>{a[0]}</span>
                <span><span className="bb" style={{ display: "block", width: Math.max(4, (a[1] / max) * 100) + "%", background: a[2] }}></span></span>
                <span className="v">{money(a[1])}</span>
                <span className="p">{pct(a[1], TOTAL)}</span>
              </div>
            ))}
          </div>
          {([[BYINST, "instituição"], [porMoeda, "moeda"]] as const).map(([segs, label]) => (
            <div key={label} className="donut">
              <Donut segs={segs as [string, number, string][]} label={label} />
              <div className="legend">
                {segs.map((b) => [<i key={b[0] + "i"} style={{ background: b[2] }}></i>, <span key={b[0] + "s"}>{b[0]}</span>, <b key={b[0] + "b"}>{pct(b[1], TOTAL)}</b>])}
              </div>
            </div>
          ))}
        </div>
        <div className="sec">Posições por instituição</div>
        {POS.map((p) => {
          let sub = 0;
          return (
            <div key={p.n} className="inst-sec">
              <div className="ih">
                {p.k && INST[p.k]?.logo ? <InstIcon k={p.k} /> : <span className="ic" style={{ background: p.c }}>{p.ab}</span>}
                <div><b>{p.n}</b><small>{p.sub}</small></div>
              </div>
              <div className="tscroll">
                <table className="tbl">
                  <thead>
                    <tr><th>Ativo</th><th className="num">Quantidade</th><th className="num">Preço</th><th className="num">Valor ({moeda})</th></tr>
                  </thead>
                  <tbody>
                    {p.rows.map(([cls, list]) => [
                      <tr key={cls} className="cls"><td colSpan={4}>{cls}</td></tr>,
                      ...list.map((r) => {
                        sub += r[3];
                        return (
                          <tr key={r[0]}>
                            <td>{r[0]}</td>
                            <td className="num">{r[1] == null ? "—" : r[1].toLocaleString("pt-BR")}</td>
                            <td className="num">{r[2] == null ? "—" : (p.usd && moeda === "BRL" ? "US$ " : "") + r[2].toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
                            <td className="num">{money(r[3])}</td>
                          </tr>
                        );
                      }),
                    ])}
                    <tr className="sum"><td colSpan={3}>Subtotal {p.n}</td><td className="num">{money(sub)}</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
        <p style={{ marginTop: 24, fontSize: 11.5, color: "#6a7080" }}>
          Valores na data-base, conforme extratos das instituições e posições compartilhadas via Open Investments. Bens não financeiros pelo valor declarado. Ativos em USD convertidos pela PTAX de venda da data-base.
        </p>
      </article>
    </>
  );
}
