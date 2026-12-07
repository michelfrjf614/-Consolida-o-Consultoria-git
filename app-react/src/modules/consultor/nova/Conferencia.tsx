/* Etapa 3 do Novo caso: Conferência de ativos (WSTEP[3.7] da V6_23).
 * Usa a mesma tabela do Caso 360, agora editável: contas XP ficam travadas, o resto pode ser corrigido,
 * incluído ou excluído. As regras de cada célula vêm de conf.ts. */
import { CasoView, type EditApi } from "../Caso360";
import { useConsultor } from "../ConsultorShell";
import { casoDe, editar, editarDraft, incluir, marcar, novaConf, salvar } from "./conf";
import { bulk, mut } from "./estado";
import type { Wiz } from "./tipos";

/** Leva os arquivos lidos do Envio em lote para a conferência (bulk-apply da V6_23). */
export async function aplicarLote(w: Wiz, toast: (t: string, s?: string) => void) {
  const ok = bulk().files.filter((f) => (f.status === "ok" || f.status === "warn") && f.inst && f.doc != null);
  if (!ok.length) { toast("Nada para aplicar", "Nenhum arquivo identificado ainda."); return; }
  const C = await novaConf(ok, w);
  mut((x) => { x.conf = C; x.bulk!.applied = true; x.step = 3.7; });
  window.scrollTo(0, 0);
  toast(`${ok.length} arquivo(s) aplicados ao pacote`, "Confira os ativos extraídos antes de seguir.");
  if (C.savedAt) setTimeout(() => toast("Dados salvos restaurados", `Versão salva às ${C.savedAt}.`), 600);
}

/** Conferência vazia, para incluir ativos à mão (manualConf da V6_23). */
export async function confManual(w: Wiz) {
  const C = await novaConf([], w);
  mut((x) => { x.conf = C; });
}

export function Conferencia({ w }: { w: Wiz }) {
  const { toast } = useConsultor();
  const C = w.conf!;
  // o estado muda por dentro (mut); a tabela é remontada a cada alteração
  const dd = casoDe(C, w);
  const doSave = () => {
    let ok = true;
    mut((x) => { ok = salvar(x.conf!, x); });
    toast("Dados salvos", ok ? `${C.assets.length} ativo(s) de ${w.cli.nome || "cliente"} salvos neste navegador.` : "Salvos nesta sessão.");
  };
  const edit: EditApi = {
    onEdit: (aid, k, v) => mut((x) => editar(x.conf!, aid, k, v)),
    onDraft: (k, v) => mut((x) => editarDraft(x.conf!, k, v)),
    onAdd: () => {
      let msg: [string, string] = ["", ""];
      mut((x) => { msg = incluir(x.conf!); });
      toast(msg[0], msg[1]);
      if (msg[0] === "Ativo incluído") setTimeout(() => document.querySelector<HTMLSelectElement>('select[data-draft="inst"]')?.focus({ preventScroll: true }), 0);
    },
    onPick: (aids, v) => mut((x) => marcar(x.conf!, aids, v)),
    draft: C.draft, miss: C.miss,
    onAct: (act) => {
      if (act === "assets-save") { doSave(); return true; }
      if (act === "add-asset1") {
        const r = document.getElementById("draft1");
        if (r) {
          r.scrollIntoView({ block: "center", behavior: "smooth" });
          setTimeout(() => r.querySelector<HTMLElement>("select,input")?.focus({ preventScroll: true }), 250);
          r.classList.remove("blink"); void r.offsetWidth; r.classList.add("blink");
        }
        return true;
      }
      if (act === "pv-dl") {
        const f = C.files.find((x) => x.id === document.querySelector<HTMLSelectElement>("#pvSel")?.value);
        if (f?.url) { const a = document.createElement("a"); a.href = f.url; a.download = f.name; a.click(); }
        else toast("Documento do lote de exemplo", "Este arquivo não tem cópia para baixar.");
        return true;
      }
      return false;
    },
  };
  return (
    <>
      <CasoView key={C.files.map((f) => f.id).join("|")} d={dd} onReport={() => {}} toast={toast} edit={edit} bare />
      <div className="panel mt">
        <div className="wfoot" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
          <button className="btn" data-act="w-bulk" onClick={() => { mut((x) => { x.step = 3.5; }); window.scrollTo(0, 0); }}>Voltar para Envio em lote</button>
          <button className="btn pri" data-act="go-agg" onClick={() => { if (C.dirty) doSave(); mut((x) => { x.step = 3.8; }); window.scrollTo(0, 0); }}>Próximo: relatório de agregação</button>
        </div>
      </div>
    </>
  );
}
