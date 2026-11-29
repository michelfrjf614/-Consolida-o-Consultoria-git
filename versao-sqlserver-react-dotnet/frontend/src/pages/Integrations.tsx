import { useCallback, useEffect, useState } from "react";
import { api, fmtDate, type IntegrationStatus } from "../api";
import { isAdmin, useAuth } from "../auth";
import { Msg, Pill } from "../ui";

export function Integrations() {
  const { user } = useAuth();
  const [items, setItems] = useState<IntegrationStatus[] | null>(null);
  const [out, setOut] = useState<string>("");
  const [error, setError] = useState("");
  const [testing, setTesting] = useState<string | null>(null);

  const load = useCallback(() => api.integrations().then((r) => setItems(r.integrations)).catch((e: Error) => setError(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function test(name: string) {
    setTesting(name);
    setOut(`Testando ${name}…`);
    try {
      const r = await api.checkIntegration(name);
      setOut(`OK em ${r.latencyMs} ms\n${JSON.stringify(r.detail, null, 2)}`);
    } catch (e) {
      setOut(`Falhou: ${(e as Error).message}`);
    } finally {
      setTesting(null);
      load();
    }
  }

  return (
    <section className="card">
      <h2>Integrações (APIs e MCP)</h2>
      <p className="muted">As credenciais ficam só no servidor (variáveis de ambiente). Aqui você vê o estado de cada integração e pode testá-la.</p>
      {error && <Msg kind="err">{error}</Msg>}
      <div className="tw">
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Tipo</th>
              <th>Estado</th>
              <th>Observação</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {(items ?? []).map((i) => {
              const usable = i.enabled && i.configured;
              return (
                <tr key={i.name}>
                  <td>{i.name}</td>
                  <td>{i.kind.toUpperCase()}</td>
                  <td>
                    {!i.enabled ? (
                      <Pill tone="off">desativada</Pill>
                    ) : !i.configured ? (
                      <Pill tone="off">sem credencial</Pill>
                    ) : i.circuit === "open" ? (
                      <Pill tone="bad">fora do ar</Pill>
                    ) : (
                      <Pill tone="on">ativa</Pill>
                    )}
                  </td>
                  <td>
                    {i.note || i.lastError || ""}
                    {i.lastCheckAt && (
                      <>
                        <br />
                        <small className="muted">último teste: {fmtDate(i.lastCheckAt)}</small>
                      </>
                    )}
                  </td>
                  <td>
                    <button className="btn" type="button" disabled={!usable || !isAdmin(user) || testing === i.name} onClick={() => test(i.name)}>
                      Testar
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {out && <pre>{out}</pre>}
    </section>
  );
}
