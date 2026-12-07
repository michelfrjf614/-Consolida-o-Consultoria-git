import { NavLink, Outlet, useMatch, useNavigate, useParams } from "react-router";
import { PaginaV6, TELAS_CONSOLIDADOR, TELAS_INSIGHTS, type TelaV6 } from "./v6/PaginaV6";
import "../modulo.css";

/** Módulo Consolidador: a Leitura de extrato (React) e as telas da página original do Consolidador da V6. */
export function Consolidador() {
  const leitura = useMatch("/consolidador/leitura");
  return (
    <div className={"modpage" + (leitura ? "" : " v6mod")}>
      <nav className="subtabs" aria-label="Telas do Consolidador">
        <NavLink to="/consolidador/leitura" className={({ isActive }) => (isActive ? "on" : "")}>Leitura de extrato</NavLink>
        {TELAS_CONSOLIDADOR.map((t) => (
          <NavLink key={t.id} to={`/consolidador/${t.id}`} className={({ isActive }) => (isActive ? "on" : "")}>{t.nome}</NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}

/** Uma tela da página da V6, escolhida pela rota (/consolidador/:tela ou /insights/:tela). */
export function TelaV6Rota({ telas, base, titulo }: { telas: TelaV6[]; base: string; titulo: string }) {
  const { tela } = useParams();
  const nav = useNavigate();
  const id = telas.some((t) => t.id === tela) ? tela! : telas[0]!.id;
  return <PaginaV6 telas={telas} tela={id} titulo={titulo} onTela={(n) => nav(`${base}/${n}`, { replace: true })} />;
}

/** Módulo Insights: Visão Geral, Insights Gestão e OKR da página do Consolidador da V6. */
export function Insights() {
  return (
    <div className="modpage v6mod">
      <nav className="subtabs" aria-label="Telas de Insights">
        {TELAS_INSIGHTS.map((t) => (
          <NavLink key={t.id} to={`/insights/${t.id}`} className={({ isActive }) => (isActive ? "on" : "")}>{t.nome}</NavLink>
        ))}
      </nav>
      <TelaV6Rota telas={TELAS_INSIGHTS} base="/insights" titulo="Insights" />
    </div>
  );
}
