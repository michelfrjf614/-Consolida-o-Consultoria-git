import { NavLink, Outlet, useNavigate } from "react-router";
import { logout, useAuth } from "./auth";
import { DEMO } from "./demo/demoApi";

const LINKS: [string, string][] = [
  ["/", "Painel"],
  ["/versoes", "Versões da página"],
  ["/casos", "Casos"],
  ["/dados", "Dados"],
  ["/integracoes", "Integrações"],
];

export function Layout() {
  const { user, setUser } = useAuth();
  const nav = useNavigate();
  return (
    <div className="shell">
      <header className="top">
        <div className="brand">
          <span className="logo" aria-hidden="true">PS</span>
          <span>Product Setup</span>
        </div>
        <a className="btn pri" href="/app">
          Abrir aplicação
        </a>
        <div className="who">
          <span title={user?.role === "admin" ? "Administrador" : "Usuário"}>{user?.username}</span>
          <button
            className="btn"
            type="button"
            onClick={async () => {
              await logout(setUser);
              nav("/login");
            }}
          >
            Sair
          </button>
        </div>
      </header>
      <nav className="tabs" aria-label="Seções do portal">
        {LINKS.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => (isActive ? "on" : "")}>
            {label}
          </NavLink>
        ))}
      </nav>
      {DEMO && <div className="demo-band">Modo demonstração · sem servidor e sem banco: os dados ficam só neste navegador</div>}
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
