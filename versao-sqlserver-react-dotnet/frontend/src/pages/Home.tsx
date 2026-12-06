import { useEffect, useState } from "react";
import { Link } from "react-router";
import { api, fmtDate, fmtMb, type SystemInfo } from "../api";
import { Msg } from "../ui";

export function Home() {
  const [sys, setSys] = useState<SystemInfo | null>(null);
  const [cases, setCases] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.system().then(setSys).catch((e: Error) => setError(e.message));
    api.cases().then((r) => setCases(r.cases.length)).catch(() => setCases(null));
  }, []);

  if (error) return <Msg kind="err">{error}</Msg>;
  if (!sys) return <p className="muted">Carregando…</p>;
  const v = sys.activeVersion;

  return (
    <>
      {!v && (
        <Msg kind="warn">
          Nenhuma página da aplicação foi enviada ainda. <Link to="/versoes">Envie o arquivo HTML</Link> para começar.
        </Msg>
      )}
      {sys.warnings.length > 0 && <Msg kind="warn">{sys.warnings.join("\n")}</Msg>}

      <section className="hero card">
        <div>
          <h1>Muitos extratos entram. Uma carteira sai.</h1>
          <p className="muted">{sys.database === "browser" ? "Modo demonstração: tudo funciona neste navegador, sem servidor nem banco." : "A aplicação abre com os seus dados salvos no SQL Server, em qualquer aparelho."}</p>
        </div>
        <a className="btn pri big" href="/app" aria-disabled={!v}>
          Abrir aplicação
        </a>
      </section>

      <div className="grid">
        <Stat
          label="Banco de dados"
          value={sys.database === "browser" ? "Este navegador" : sys.persistent ? (sys.database === "sqlserver" ? "SQL Server" : sys.database) : "Em memória"}
          tone={sys.database === "browser" ? "warn" : sys.persistent ? "ok" : "bad"}
          hint={sys.database === "browser" ? "modo demonstração, sem servidor" : sys.persistent ? "dados salvos" : "os dados somem ao reiniciar"}
        />
        <Stat label="Página ativa" value={v ? v.label : "nenhuma"} hint={v ? `${v.filename} · ${fmtMb(v.sizeBytes)} · ${fmtDate(v.uploadedAt)}` : "envie em Versões"} />
        <Stat label="Casos salvos" value={cases === null ? "—" : String(cases)} hint="enviados do Consultor ao Consolidador" />
        <Stat
          label="IA (leitura de PDF)"
          value={sys.ai.enabled ? "Ativa" : "Desativada"}
          tone={sys.ai.enabled ? "ok" : "warn"}
          hint={sys.ai.enabled ? sys.ai.model : "defina ANTHROPIC_API_KEY no servidor"}
        />
      </div>
    </>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "ok" | "warn" | "bad" }) {
  return (
    <div className="card stat">
      <small>{label}</small>
      <b className={tone ? `t-${tone}` : ""}>{value}</b>
      {hint && <span className="muted">{hint}</span>}
    </div>
  );
}
