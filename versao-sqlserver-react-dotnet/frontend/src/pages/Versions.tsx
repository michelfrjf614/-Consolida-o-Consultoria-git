import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { api, downloadFrom, fmtDate, fmtMb, type AppVersion } from "../api";
import { isAdmin, useAuth } from "../auth";
import { Msg, Pill } from "../ui";

export function Versions() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [params] = useSearchParams();
  const [versions, setVersions] = useState<AppVersion[] | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0); // trocar a key limpa o campo de arquivo
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(() => api.versions().then((r) => setVersions(r.versions)).catch((e: Error) => setMsg({ kind: "err", text: e.message })), []);
  useEffect(() => {
    load();
  }, [load]);

  async function upload() {
    if (!file) return setMsg({ kind: "err", text: "Escolha o arquivo HTML." });
    setBusy(true);
    setMsg({ kind: "ok", text: `Enviando ${file.name} (${fmtMb(file.size)})…` });
    try {
      const r = await api.uploadVersion(await file.text(), file.name, label.trim());
      setMsg({ kind: "ok", text: r.duplicate ? "Essa versão já existia; ela foi reativada." : "Versão enviada e ativada. Abra a aplicação para ver." });
      setFile(null);
      setLabel("");
      setInputKey((k) => k + 1);
      await load();
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function activate(id: number) {
    try {
      await api.activateVersion(id);
      setMsg({ kind: "ok", text: "Versão ativada." });
      await load();
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    }
  }

  return (
    <section className="card">
      <h2>Versões da página</h2>
      {params.get("semPagina") && <Msg kind="warn">Nenhuma página ativa. Envie o arquivo HTML para abrir a aplicação.</Msg>}
      <p className="muted">
        Quando houver uma versão nova do HTML (V7, V8…), envie aqui. Ela passa a valer na hora, sem mexer no código. As versões antigas ficam guardadas no
        SQL Server e podem ser reativadas.
      </p>
      {admin ? (
        <div className="row">
          <input key={inputKey} id="html" type="file" accept=".html,text/html" aria-label="Arquivo HTML" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <input type="text" placeholder="Nome da versão (opcional), ex.: V6 18" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button className="btn pri" type="button" disabled={busy} onClick={upload}>
            Enviar e ativar
          </button>
        </div>
      ) : (
        <p className="muted">Só administradores enviam versões.</p>
      )}
      {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
      <div className="tw">
        <table>
          <thead>
            <tr>
              <th>Versão</th>
              <th>Arquivo</th>
              <th>Tamanho</th>
              <th>Enviada</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {versions === null ? (
              <tr>
                <td colSpan={5}>Carregando…</td>
              </tr>
            ) : versions.length === 0 ? (
              <tr>
                <td colSpan={5}>Nenhuma versão enviada.</td>
              </tr>
            ) : (
              versions.map((v) => (
                <tr key={v.id}>
                  <td>
                    {v.label} {v.isActive && <Pill tone="on">ativa</Pill>}
                  </td>
                  <td>{v.filename}</td>
                  <td>{fmtMb(v.sizeBytes)}</td>
                  <td>
                    {fmtDate(v.uploadedAt)}
                    <br />
                    <small className="muted">{v.uploadedBy}</small>
                  </td>
                  <td className="row">
                    {admin && !v.isActive && (
                      <button className="btn" type="button" onClick={() => activate(v.id)}>
                        Ativar
                      </button>
                    )}
                    {admin && (
                      <button
                        className="btn"
                        type="button"
                        onClick={() => downloadFrom(`/api/app-versions/${v.id}/download`, v.filename).catch((e: Error) => setMsg({ kind: "err", text: e.message }))}
                      >
                        Baixar
                      </button>
                    )}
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
