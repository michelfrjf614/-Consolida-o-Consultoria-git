/* Meus casos (V6_23): mês de referência, indicadores, filtros e uma tabela por esteira. */
import { CASES, ESTEIRAS, FILTERS, ST, type Caso } from "./data";
import { MES_OPCOES, brlMi, caseDays, fmtMoney, mesLbl, passK, prazoColor } from "./logic";
import { useConsultor } from "./ConsultorShell";
import { SmartTable, type Col } from "./SmartTable";

export const Badge = ({ st }: { st: Caso["st"] }) => <span className={"badge " + ST[st][1]}>{ST[st][0]}</span>;
export const PrazoBar = ({ c }: { c: Caso }) => (
  <div className="pz">
    <div className="bar">
      <i style={{ width: Math.min(c.prazo, 100) + "%", background: prazoColor(c) }}></i>
    </div>
    <span>{c.prazo}%</span>
  </div>
);

const COLS: Col<Caso>[] = [
  { label: "Caso", text: (c) => c.id, render: (c) => <b>{c.id}</b> },
  { label: "Data do pedido", text: (c) => c.ped },
  { label: "Cliente", text: (c) => c.cli },
  { label: "Assessoria", text: (c) => c.op },
  { label: "Patrimônio", text: (c) => fmtMoney(c.aum), tdClass: "num" },
  { label: "Status", text: (c) => ST[c.st][0], render: (c) => <Badge st={c.st} /> },
  { label: "Owner", text: (c) => c.owner },
  { label: "Prazo", text: (c) => c.prazo + "%", render: (c) => <PrazoBar c={c} /> },
  { label: "Instituições", text: (c) => c.inst },
  { label: "Última atualização", text: (c) => c.upd },
];

export function Casos() {
  const { caseFilter, setFilter, mes, setMes, openCase } = useConsultor();
  const doMes = CASES.filter((c) => c.mes === mes);

  // indicadores (casesKPI da V6), calculados sobre os casos do mês
  const all = doMes, done = all.filter((c) => c.st === "done"), open = all.filter((c) => c.st !== "done");
  const anal = all.filter((c) => ["diag", "cons", "late"].includes(c.st)), late = all.filter((c) => c.st === "late" || c.prazo > 100), act = all.filter((c) => c.st === "aguard");
  const aum = all.reduce((s, c) => s + c.aum, 0), aumOpen = open.reduce((s, c) => s + c.aum, 0);
  const avg = done.length ? done.reduce((s, c) => s + caseDays(c), 0) / done.length : 0;

  const groups = ESTEIRAS.map((e, i) => ({ e, i, list: doMes.filter((c) => c.e === i && passK(c, caseFilter)) })).filter((g) => g.list.length);

  return (
    <>
      <div className="mesbar">
        <label htmlFor="mesSel">Mês de referência</label>
        <select id="mesSel" className="mesSel" value={mes} onChange={(e) => setMes(e.target.value)}>
          {MES_OPCOES.map((m) => {
            const n = CASES.filter((c) => c.mes === m).length;
            return (
              <option key={m} value={m}>
                {mesLbl(m)}
                {n ? ` · ${n} caso${n > 1 ? "s" : ""}` : ""}
              </option>
            );
          })}
        </select>
      </div>
      <div className="ckpi">
        <button className="ck kl" onClick={() => setFilter("all", false)}>
          <small>Pedidos</small>
          <b>{all.length}</b>
          <span>{done.length} concluído{done.length === 1 ? "" : "s"}</span>
        </button>
        <div className="ck dark kl" tabIndex={0}>
          <small>AuM enviado para consolidação</small>
          <b>{brlMi(aum)}</b>
          <span>{open.length} pedidos em aberto · {brlMi(aumOpen)}</span>
        </div>
        <div className="ck kl" tabIndex={0}>
          <small><i className="kd" style={{ background: "#e2a33a" }}></i>Em análise</small>
          <b>{anal.length}</b>
          <span className={late.length ? "bad" : ""}>{late.length} fora do SLA</span>
        </div>
        <button className="ck kl" onClick={() => setFilter("me", false)}>
          <small><i className="kd" style={{ background: "#8a4b2a" }}></i>Ação do consultor</small>
          <b className="brown">{act.length}</b>
          <span>Pedidos aguardando você</span>
        </button>
        <div className="ck kl" tabIndex={0}>
          <small>Tempo médio de conclusão</small>
          <b>{done.length ? <>{avg.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}<em> dias</em></> : "—"}</b>
          <span>{done.length ? "SLA de 5 dias corridos" : "Nenhum concluído no mês"}</span>
        </div>
      </div>
      <div className="chips" role="group" aria-label="Filtrar casos">
        {FILTERS.map(([k, l]) => {
          const n = doMes.filter((c) => passK(c, k)).length;
          return (
            <button key={k} className={"chip " + (caseFilter === k ? "on" : "")} aria-pressed={caseFilter === k} onClick={() => setFilter(k, false)}>
              {l}
              <span className="cn" aria-label={`${n} caso(s)`}>{n}</span>
            </button>
          );
        })}
      </div>
      {!doMes.length && <div className="empty mt">Nenhum caso aberto em {mesLbl(mes).toLowerCase()}.</div>}
      {groups.length ? (
        groups.map((g) => (
          <div key={g.e.k} className="grp">
            <h3>
              <span className="dot" style={{ background: g.e.color }}></span>
              {g.e.k} · {g.e.n}
              <span className="n">{g.list.length}</span>
            </h3>
            <div className="ctable tscroll">
              <SmartTable
                stKey={`casos|${g.i}`}
                multi
                cols={COLS}
                rows={g.list}
                rowKey={(c) => c.id}
                rowProps={(c) => ({
                  className: "click",
                  tabIndex: 0,
                  onClick: (e) => { if (!(e.target as HTMLElement).closest("th")) openCase(c.id); },
                  onKeyDown: (e) => { if (e.key === "Enter") openCase(c.id); },
                })}
              />
            </div>
          </div>
        ))
      ) : (
        <div className="panel empty mt">Nenhum caso neste filtro.</div>
      )}
    </>
  );
}
