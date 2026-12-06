import { useState } from "react";
import { api, ApiError, downloadFrom, type ImportReport } from "../api";
import { isAdmin, useAuth } from "../auth";
import { Msg } from "../ui";

export function Data() {
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(dryRun: boolean) {
    if (!file) return setMsg({ kind: "err", text: "Escolha o arquivo .json exportado." });
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      return setMsg({ kind: "err", text: "O arquivo não é um JSON válido." });
    }
    setBusy(true);
    try {
      const r: ImportReport = await api.importData(data, dryRun);
      const t =
        `Dados da página: ${r.kv.new} novos, ${r.kv.updated} atualizados, ${r.kv.unchanged} iguais.\n` +
        `Casos: ${r.cases.new} novos, ${r.cases.updated} atualizados, ${r.cases.unchanged} iguais.`;
      setMsg({ kind: "ok", text: (dryRun ? "Conferência (nada foi gravado):\n" : "Importação concluída:\n") + t });
    } catch (e) {
      const extra = e instanceof ApiError && e.details ? `\n${([] as unknown[]).concat(e.details).join("\n")}` : "";
      setMsg({ kind: "err", text: (e as Error).message + extra });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <h2>Dados: exportar e importar</h2>
      <p className="muted">
        Exporta tudo o que a página salvou para o seu usuário (favoritos, regras, biblioteca de ativos, conferências) e os casos enviados ao Consolidador.
        Use para backup ou para levar os dados para outro servidor — inclusive da versão light para esta. Importar não apaga nada e não duplica.
      </p>
      <div className="row">
        <button
          className="btn"
          type="button"
          onClick={() =>
            downloadFrom("/api/export", `consolidacao-dados-${new Date().toISOString().slice(0, 10)}.json`).catch((e: Error) => setMsg({ kind: "err", text: e.message }))
          }
        >
          Exportar (.json)
        </button>
      </div>
      {isAdmin(user) ? (
        <div className="row" style={{ marginTop: 12 }}>
          <input type="file" accept=".json,application/json" aria-label="Arquivo de exportação" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <button className="btn" type="button" disabled={busy} onClick={() => run(true)}>
            Conferir antes
          </button>
          <button className="btn pri" type="button" disabled={busy} onClick={() => run(false)}>
            Importar
          </button>
        </div>
      ) : (
        <p className="muted">Só administradores importam dados.</p>
      )}
      {msg && <Msg kind={msg.kind}>{msg.text}</Msg>}
    </section>
  );
}
