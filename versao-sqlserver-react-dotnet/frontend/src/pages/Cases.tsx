import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, fmtDate, type CaseSummary } from "../api";
import { isAdmin, useAuth } from "../auth";
import { Msg } from "../ui";

type SortKey = "updatedAt" | "id" | "clientName";

/** Casos que o Consultor enviou para o Consolidador e que ficaram salvos no SQL Server. */
export function Cases() {
  const [cases, setCases] = useState<CaseSummary[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "updatedAt", desc: true });

  useEffect(() => {
    api.cases().then((r) => setCases(r.cases)).catch((e: Error) => setError(e.message));
  }, []);

  const rows = useMemo(() => {
    const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const term = norm(q.trim());
    const list = (cases ?? []).filter((c) => !term || norm(`${c.id} ${c.clientName} ${c.createdBy}`).includes(term));
    return list.sort((a, b) => {
      const r = String(a[sort.key]).localeCompare(String(b[sort.key]), "pt-BR");
      return sort.desc ? -r : r;
    });
  }, [cases, q, sort]);

  const th = (key: SortKey, label: string) => (
    <th aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : "none"}>
      <button className="linkish" type="button" onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : false }))}>
        {label} {sort.key === key ? (sort.desc ? "↓" : "↑") : ""}
      </button>
    </th>
  );

  return (
    <section className="card">
      <h2>Casos enviados ao Consolidador</h2>
      <p className="muted">Cada caso enviado na aplicação fica salvo aqui e reaparece na fila do Consolidador em qualquer aparelho.</p>
      <div className="row">
        <input type="search" placeholder="Buscar por número, cliente ou quem enviou" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar casos" />
        <span className="muted">{cases ? `${rows.length} de ${cases.length}` : ""}</span>
      </div>
      {error && <Msg kind="err">{error}</Msg>}
      <div className="tw">
        <table>
          <thead>
            <tr>
              {th("id", "Caso")}
              {th("clientName", "Cliente")}
              <th>Versão</th>
              {th("updatedAt", "Atualizado")}
            </tr>
          </thead>
          <tbody>
            {cases === null ? (
              <tr>
                <td colSpan={4}>Carregando…</td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={4}>{cases.length ? "Nenhum caso encontrado com esse filtro." : "Nenhum caso enviado ainda."}</td>
              </tr>
            ) : (
              rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link to={`/casos/${encodeURIComponent(c.id)}`}>{c.id}</Link>
                  </td>
                  <td>{c.clientName || "—"}</td>
                  <td>{c.version}</td>
                  <td>
                    {fmtDate(c.updatedAt)}
                    <br />
                    <small className="muted">enviado por {c.createdBy}</small>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function CaseDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [data, setData] = useState<{ case: CaseSummary; payload: Record<string, unknown> } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.caseDetail(id).then(setData).catch((e: Error) => setError(e.message));
  }, [id]);

  async function remove() {
    if (!confirm(`Excluir o caso ${id}? Ele deixa de aparecer na fila do Consolidador.`)) return;
    try {
      await api.deleteCase(id);
      nav("/casos");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error) return <Msg kind="err">{error}</Msg>;
  if (!data) return <p className="muted">Carregando…</p>;
  const files = Array.isArray(data.payload.files) ? (data.payload.files as { name?: string; inst?: string }[]) : [];
  const assets = Array.isArray(data.payload.assets) ? data.payload.assets.length : 0;

  return (
    <section className="card">
      <p>
        <Link to="/casos">← Casos</Link>
      </p>
      <h2>
        {data.case.id} · {data.case.clientName || "sem nome"}
      </h2>
      <dl className="dl">
        <dt>Versão</dt>
        <dd>{data.case.version}</dd>
        <dt>Enviado por</dt>
        <dd>{data.case.createdBy}</dd>
        <dt>Criado</dt>
        <dd>{fmtDate(data.case.createdAt)}</dd>
        <dt>Atualizado</dt>
        <dd>{fmtDate(data.case.updatedAt)}</dd>
        <dt>Arquivos</dt>
        <dd>{files.length ? files.map((f) => `${f.name ?? "?"}${f.inst ? ` (${f.inst})` : ""}`).join(", ") : "—"}</dd>
        <dt>Ativos</dt>
        <dd>{assets}</dd>
      </dl>
      <details>
        <summary>Conteúdo completo (JSON)</summary>
        <pre>{JSON.stringify(data.payload, null, 2)}</pre>
      </details>
      {isAdmin(user) && (
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn danger" type="button" onClick={remove}>
            Excluir caso
          </button>
        </div>
      )}
    </section>
  );
}
