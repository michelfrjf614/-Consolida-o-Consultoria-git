import { NavLink, Outlet } from "react-router";

/** Barra de módulos da V6 (Consultor · Consolidador · Insights · Consolidador do Futuro), agora como rotas. */
const MODULOS: [string, string][] = [
  ["/consultor", "Consultor"],
  ["/consolidador", "Consolidador"],
  ["/insights", "Insights"],
  ["/futuro", "Consolidador do Futuro"],
];

export function Shell() {
  return (
    <div className="shell">
      <nav className="modnav" role="tablist" aria-label="Módulos">
        {MODULOS.map(([to, label]) => (
          <NavLink key={to} to={to} role="tab" className={({ isActive }) => (isActive ? "on" : "")}>
            {label}
          </NavLink>
        ))}
      </nav>
      <main className="modmain">
        <Outlet />
      </main>
      <div className="v6who" aria-label="Usuário">
        Michel Torres
      </div>
    </div>
  );
}
