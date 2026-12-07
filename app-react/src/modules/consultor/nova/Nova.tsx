/* Novo caso (VIEWS.nova da V6_23): passo a passo na horizontal, "Pacote pronto" e a etapa atual. */
import { useConsultor } from "../ConsultorShell";
import { Cliente } from "./Cliente";
import { Lote } from "./Lote";
import { Conferencia, aplicarLote, confManual } from "./Conferencia";
import { Envio } from "./Envio";
import { Agregacao } from "./Agregacao";
import { mut, useWiz, wiz } from "./estado";

const FLOW: [number, string, string, string][] = [
  [1, "1", "Cliente", "quem é"],
  [3.5, "2", "Envio em lote", "vários arquivos e .zip"],
  [3.7, "3", "Conferência de ativos", "revisar e editar"],
  [3.8, "4", "Relatório de agregação", "editar e baixar"],
  [6, "5", "Envio", "confirmar e enviar"],
];
const PRONTO: Record<number, number> = { 1: 0, 3.5: 25, 3.7: 50, 3.8: 75, 6: 100 };

export function Nova() {
  const w = useWiz();
  const cur = FLOW.findIndex(([v]) => v === w.step);
  const pk = w.sent ? 100 : PRONTO[w.step] ?? 0;
  const needConf = (v: number) => [3.7, 3.8, 6].includes(v) && !w.conf;
  const { toast } = useConsultor();
  const goto = async (v: number) => {
    if (v === 3.7 && !w.conf) { await aplicarLote(w, toast); if (wiz().conf) return; await confManual(w); }
    else if ((v === 3.8 || v === 6) && !w.conf) await confManual(w);
    mut((x) => { x.step = v; });
    window.scrollTo(0, 0);
  };
  return (
    <div className="wiz wide ">
      <div className="panel" style={{ padding: 6 }}>
        <ol className="stepper">
          {FLOW.map(([v, n, t, s], i) => {
            const on = i === cur, done = i < cur && !needConf(v);
            return (
              <li key={v} className={on ? "cur" : done ? "done" : ""}>
                <button data-s={v} aria-current={on ? "step" : undefined} onClick={() => goto(v)}>
                  <span className="n">{done ? "✓" : n}</span><span><b>{t}</b><small>{s}</small></span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="ready"><small>Pacote pronto</small><b>{pk}%</b><small className="muted">{pk / 25} de 4 etapas concluídas</small><div className="bar"><i style={{ width: pk + "%" }} /></div></div>
      </div>
      <div>
        {w.step === 1 ? <Cliente w={w} /> : w.step === 3.5 ? <Lote w={w} /> : w.step === 3.7 && w.conf ? <Conferencia w={w} /> : w.step === 3.8 && w.conf ? <Agregacao w={w} /> : w.step === 6 ? <Envio w={w} /> : <EmConversao step={w.step} />}
      </div>
    </div>
  );
}

/** Etapa 4 ainda não convertida: a tela diz isso em vez de simular um resultado. */
function EmConversao({ step }: { step: number }) {
  const { go } = useConsultor();
  const nome = FLOW.find(([v]) => v === step)?.[2] ?? "Etapa";
  return (
    <section className="panel">
      <h2>{nome}</h2>
      <p className="sub">Esta etapa ainda está sendo convertida da V6_23 para o site. Os arquivos do Envio em lote continuam guardados neste rascunho.</p>
      <div className="wfoot">
        <button className="btn" onClick={() => { mut((x) => { x.step = 3.5; }); window.scrollTo(0, 0); }}>Voltar para Envio em lote</button>
        <button className="btn" onClick={() => go("casos")}>Ir para Meus casos</button>
      </div>
    </section>
  );
}
