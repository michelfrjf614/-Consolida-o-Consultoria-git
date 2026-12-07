/* Etapa 5 do Novo caso: Envio (WSTEP[6] da V6_23) e o envio que abre o caso em Meus casos (send-cons/send-agg). */
import { CASES, ESTEIRAS, INST, type Caso } from "../data";
import { brlMi } from "../logic";
import { useConsultor } from "../ConsultorShell";
import { brl2, esc, sumA, type Conf } from "./conf";
import { NOVOS, mut, wiz } from "./estado";
import { NCLI } from "./dados";
import type { Wiz } from "./tipos";

const pad2 = (n: number) => String(n).padStart(2, "0");
const FK = ["inst", "cod", "nome", "classe", "dtEm", "vlEm", "dtCo", "vlCo", "qtd", "preco", "total", "cnpj", "ctip", "isin"];
const selAccts = (w: Wiz) => { const c = w.cliId ? NCLI[w.cliId] : null; const off = w.cli.acctOff || {}; return c ? c.accts.filter((a) => !off[a.code]) : []; };
const contagens = (C: Conf) => {
  const baseIds = new Set(C.base.map((a) => a.id as string)), curIds = new Set(C.assets.map((a) => a.id));
  return {
    add: C.assets.filter((a) => !baseIds.has(a.id)).length,
    rem: [...baseIds].filter((id) => !curIds.has(id)).length,
    edt: C.assets.filter((a) => baseIds.has(a.id) && FK.some((k) => String(a[k] ?? "") !== String(a.orig[k] ?? ""))).length,
  };
};

export function Envio({ w }: { w: Wiz }) {
  const { go, toast } = useConsultor();
  const C = w.conf;
  if (!C) return <section className="panel empty">Faça a conferência de ativos antes do envio.</section>;
  const A = C.assets, ext = A.filter((a) => !a.locked), rev = ext.filter((a) => a._pk).length, acs = selAccts(w), xpVal = acs.reduce((t, a) => t + a.val, 0);
  const { add: man, rem: del, edt } = contagens(C);
  const ifs = new Set(A.filter((a) => a.inst && a.inst !== "xp").map((a) => a.inst)).size;
  const files = C.files.filter((f) => !f.xpacc && !f.manual), bf = (w.bulk?.files || []).filter((f) => typeof f.conf === "number" && (f.status === "ok" || f.status === "warn"));
  const score = bf.length ? Math.round(bf.reduce((t, f) => t + (f.conf as number), 0) / bf.length) : 92;
  const E = ESTEIRAS[w.type] || ESTEIRAS[1]!, uteis = /úteis/.test(E.slaTxt || ""), d = new Date();
  let n = E.sla || 5;
  while (n > 0) { d.setDate(d.getDate() + 1); if (!uteis || d.getDay() % 6) n--; }
  const prev = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  const voltar = (s: number) => { mut((x) => { x.step = s; }); window.scrollTo(0, 0); };
  const card = (l: string, v: React.ReactNode, sm?: string, cls?: string) => <div className={"envc " + (cls || "")}><small>{l}</small><b>{v}</b>{sm ? <span>{sm}</span> : null}</div>;
  return (
    <section className="panel envio">
      <h2>Confirme o envio para o time de consolidação</h2>
      <p className="sub">Revise o resumo do pacote. Depois do envio, o caso entra na esteira {E.k} · {E.n}.</p>
      {rev < ext.length ? (
        <div className="envwarn" role="note"><span className="ew-ic" aria-hidden="true">!</span><div><b>{ext.length - rev} de {ext.length} ativos dos extratos não foram marcados como revisados.</b><p>Você pode enviar mesmo assim. O time de consolidação vai conferir esses ativos contra os extratos, o que pode aumentar o prazo de análise. <button className="linkbtn" onClick={() => voltar(3.7)}>Voltar para a conferência</button></p></div></div>
      ) : (
        <div className="envok" role="note"><span aria-hidden="true">✓</span><b>Todos os {ext.length} ativos dos extratos foram marcados como revisados.</b></div>
      )}
      <div className="envg">
        {card("Cliente", w.cli.nome || "—", w.cli.cod ? "Conta " + w.cli.cod : "")}
        {card("Contas XP incluídas", acs.length ? acs.map((a) => "XP-" + a.code).join(" · ") : "Nenhuma conta XP", acs.length ? brlMi(xpVal) + " em posição XP" : "", "wide")}
        {card("Patrimônio extraído", brl2(sumA(A)), `${A.length} ativos · ${ifs} IF${ifs === 1 ? "" : "s"}${acs.length ? ` + ${acs.length} XP` : ""}`)}
        {card("Extratos", `${files.length} arquivo${files.length === 1 ? "" : "s"}`, "Score de leitura " + score)}
        {card("Revisados (extratos)", `${rev} de ${ext.length}`, "marcados na conferência de ativos", rev < ext.length ? "warnc" : "")}
        {card("Ativos editados", edt)}
        {card("Ativos incluídos manualmente", man)}
        {card("Ativos excluídos", del)}
      </div>
      <div className="field full envobs">
        <label htmlFor="f-envobs">Observações para o time de consolidação (opcional)</label>
        <textarea id="f-envobs" rows={3} placeholder="Ex.: cliente tem previdência no Itaú que não aparece no extrato enviado" value={w.envObs} onChange={(e) => mut((x) => { x.envObs = e.target.value; })} />
      </div>
      <p className="fine">{E.slaTxt || "SLA"} a partir do envio, sem contar o tempo em que o pedido aguarda uma ação sua. Previsão de conclusão: <b>{prev}</b>.</p>
      <div className="wfoot">
        <button className="btn" onClick={() => voltar(3.8)}>Voltar</button>
        <button className="btn pri" data-act="send-agg" onClick={() => enviar(go, toast)}>{w.sent ? "Reenviar para consolidação" : "Enviar para consolidação"}</button>
      </div>
    </section>
  );
}

/** send-cons + send-agg da V6_23: abre (ou atualiza) o caso, vai para Meus casos e destaca a linha. */
function enviar(go: (v: string) => void, toast: (t: string, s?: string) => void) {
  const w = wiz(), C = w.conf;
  if (!C) { toast("Nada para enviar", "Confira os ativos antes de enviar."); return; }
  if (C.dirty) { toast("Salve antes de enviar", "Há alterações não salvas na tabela de ativos."); return; }
  const { add, rem } = contagens(C);
  const inst = new Set(C.assets.map((a) => a.inst).filter(Boolean)).size;
  const d = new Date(), at = `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  let cs = w.sent ? CASES.find((x) => x.id === w.sent!.id) : undefined;
  if (!cs) {
    const max = Math.max(...CASES.map((x) => +x.id.split("-")[1]!));
    cs = {
      id: "C1-" + (max + 1), cli: w.cli.nome || "Novo cliente", op: (w.cli.op || "NORD Investimentos (B2B)").replace(" (B2B)", ""),
      e: 1, st: "cons", owner: "Julia Domeles", prazo: 5,
      inst: [...new Set(C.assets.map((a) => (a.inst && INST[a.inst] ? INST[a.inst]!.n.split(" / ")[0] : null)).filter(Boolean))].join(" · ") || "a mapear",
      upd: `Recebido da fase 1 · ${C.assets.length} ativos`, cod: w.cli.cod || "", entrevista: w.cli.entrevista || "", mes: "2026-10", ped: "21/10/2026", aum: 0,
    } satisfies Caso;
    CASES.unshift(cs);
  } else cs.upd = `Atualização recebida · ${C.assets.length} ativos`;
  cs.aum = sumA(C.assets);
  const caso = cs;
  mut((x) => { x.sent = { id: caso.id, at, n: C.assets.length, add, rem, inst, owner: caso.owner }; });
  NOVOS.set(caso.id, wiz());
  toast("Enviado para agregação", `${C.assets.length} ativos · caso ${caso.id} aberto com ${caso.owner}.`);
  go("casos");
  window.scrollTo(0, 0);
  setTimeout(() => {
    const r = [...document.querySelectorAll<HTMLTableRowElement>(".grp tr, table tr")].find((tr) => tr.cells[0]?.textContent?.trim() === caso.id);
    if (r) { r.classList.add("flash"); const y = r.getBoundingClientRect().top + window.scrollY - innerHeight / 2; window.scrollTo({ left: 0, top: Math.max(0, y), behavior: "smooth" }); }
  }, 120);
  setTimeout(() => sentModal(caso, at, C.assets.length, toast), 180);
}

/** Aviso com o número do caso (sentModal da V6_23). */
function sentModal(cs: Caso, at: string, n: number, toast: (t: string, s?: string) => void) {
  document.querySelectorAll(".sentov").forEach((x) => x.remove());
  const ov = document.createElement("div");
  ov.className = "sentov";
  ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "sentT");
  ov.innerHTML = `<div class="sentdlg"><span class="sk">✓ Enviado para consolidação</span><h2 id="sentT">Número do caso</h2><div class="num">${esc(cs.id)}</div><div class="meta">${esc(cs.cli)} · ${n} ativos · enviado em ${esc(at)}<br>O caso entrou na Fila de Consolidação como primeira consolidação, ainda sem consolidador responsável.</div><div class="acts"><button class="btn" data-sx="close">Fechar</button><button class="btn pri" data-sx="go">Ver na Fila de Consolidação</button></div></div>`;
  document.body.appendChild(ov);
  const close = () => { ov.remove(); document.removeEventListener("keydown", k); };
  const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", k);
  ov.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-sx]");
    if (e.target === ov) { close(); return; }
    if (!b) return;
    // a Fila de Consolidação fica no módulo Consolidador, que ainda está sendo convertido
    if (b.dataset.sx === "go") toast("Fila de Consolidação", "Esta tela do Consolidador ainda está sendo convertida para o site.");
    close();
  });
  ov.querySelector<HTMLElement>('[data-sx="go"]')?.focus();
}
