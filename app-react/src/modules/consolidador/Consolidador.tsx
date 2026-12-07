import { NavLink, Outlet } from "react-router";
import { INVENTARIO } from "../inventario";
import "../modulo.css";

/** Módulo Consolidador: submenu com as telas (as não convertidas mostram o inventário). */
export function Consolidador() {
  return (
    <div className="modpage">
      <nav className="subtabs" aria-label="Telas do Consolidador">
        {INVENTARIO.consolidador.telas.map((t) => (
          <NavLink key={t.id} to={`/consolidador/${t.id}`} className={({ isActive }) => (isActive ? "on" : "") + (t.status === "convertida" ? "" : " pend")}>
            {t.nome.split(/ [(:·]/)[0]}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
