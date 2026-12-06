import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { api, ApiError } from "../api";
import { useAuth } from "../auth";
import { DEMO } from "../demo/demoApi";

/** Só aceita caminhos internos em ?next= (evita redirecionar para outro site). */
const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/");

export function Login() {
  const [params] = useSearchParams();
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { user } = await api.login(username.trim(), password);
      setUser(user);
      const next = safeNext(params.get("next"));
      // /app é a página HTML servida pela API (fora do React): navegação completa.
      if (next.startsWith("/app")) location.assign(next);
      else nav(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sem conexão com o servidor.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={submit} noValidate>
        <h1>Product Setup</h1>
        <p className="muted">Consultor · Consolidador · Insights</p>
        {DEMO && <p className="msg warn">Modo demonstração: entre com qualquer usuário e senha. Nada é enviado a um servidor.</p>}
        <label htmlFor="u">Usuário</label>
        <input id="u" autoComplete="username" autoCapitalize="none" required value={username} onChange={(e) => setUsername(e.target.value)} />
        <label htmlFor="p">Senha</label>
        <input id="p" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <button id="entrar" className="btn pri wide" type="submit" disabled={busy}>
          {busy ? "Entrando…" : "Entrar"}
        </button>
        <div className="err" role="alert">
          {error}
        </div>
      </form>
    </div>
  );
}
