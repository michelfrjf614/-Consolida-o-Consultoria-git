/* Etapa 4 do Novo caso: Relatório de agregação, edição e download (WSTEP[3.8] da V6_23).
 * As seções de insights, Markowitz, rebalanceamento e relatório estratégico usam o HTML da V6_23 (agg.ts),
 * atualizado no lugar como na V6 (o alvo arrastado não perde o foco). A tabela "incluir e excluir linhas"
 * é a mesma tabela editável da Conferência, no modo de exclusão de linhas. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CasoView, type EditApi } from "../Caso360";
import { useConsultor } from "../ConsultorShell";
import { buildReportFile, deckGo, fitDeck, INS, insHTML, mkHTML, mkJson, mkR, mkS, MK, rebalBase, setTarget, sgAdd, sgHTML, stratHTML, tgtKeep, tgtVals, updateRebal, usarW } from "./agg";
import { casoDe, editar, editarDraft, excluir, incluir, salvar } from "./conf";
import { mut } from "./estado";
import type { Wiz } from "./tipos";

/** Assinatura dos ativos: quando muda, as seções calculadas são refeitas. */
const assin = (w: Wiz) => JSON.stringify(w.conf!.assets.map((a) => [a.id, a.inst, a.classe, a.nome, a.cod, a.total, a.qtd, a.vlCo, a.cnpj, a.isin, a.ctip, a.dtCo, a.preco]));

export function Agregacao({ w }: { w: Wiz }) {
  const { toast, go } = useConsultor();
  const C = w.conf!;
  usarW(w);
  const insRef = useRef<HTMLElement>(null), mkRef = useRef<HTMLElement>(null), rebRef = useRef<HTMLElement>(null), stRef = useRef<HTMLElement>(null), root = useRef<HTMLDivElement>(null);
  const [insOpen, setInsOpen] = useState<number | null>(null);
  const [sg, setSg] = useState<number | null>(null);
  const sgBox = useRef<HTMLDivElement>(null);
  const sig = useRef("");
  const timers = useRef<Record<string, number>>({});

  /* atualizações no lugar (as mesmas da V6_23) */
  const fillIns = () => { if (insRef.current) insRef.current.innerHTML = insHTML(); };
  const fillReb = (focusKeep?: number) => {
    if (!rebRef.current) return;
    rebRef.current.innerHTML = insHTML("rebal");
    if (focusKeep != null) rebRef.current.querySelector<HTMLElement>(`[data-keep="${focusKeep}"]`)?.focus();
  };
  const fillStrat = () => { if (stRef.current) { stRef.current.innerHTML = stratHTML(); fitDeck(); } };
  const later = (k: string, ms: number, fn: () => void) => { clearTimeout(timers.current[k]); timers.current[k] = window.setTimeout(() => { usarW(w); fn(); }, ms); };
  const scheduleStrat = () => later("st", 300, fillStrat);
  /** refresh da V6: refaz a seção de Markowitz devolvendo o foco ao campo em uso. */
  const mkRefresh = (d = 120) => later("mk", d, () => {
    const el = mkRef.current;
    if (!el) return;
    const a = document.activeElement as HTMLInputElement | null, id = a?.id, val = a?.value, ss = a?.selectionStart ?? null, y = window.scrollY;
    el.innerHTML = mkHTML();
    if (id) {
      const n = document.getElementById(id) as HTMLInputElement | null;
      if (n && n !== a) { n.focus({ preventScroll: true }); try { if (n.type !== "range" && n.tagName === "INPUT") { n.value = val ?? ""; n.setSelectionRange(ss, ss); } } catch { /* campo sem seleção */ } }
    }
    window.scrollTo(0, y);
  });

  // primeira montagem e cada mudança nos ativos (inclusão, exclusão, edição)
  useLayoutEffect(() => {
    const s = assin(w);
    if (s === sig.current) return;
    const first = !sig.current;
    sig.current = s;
    if (first) { fillIns(); if (mkRef.current) mkRef.current.innerHTML = mkHTML(); fillReb(); fillStrat(); return; }
    later("all", 250, () => { fillIns(); fillReb(); fillStrat(); mkRefresh(0); });
  });
  useEffect(() => {
    const onResize = () => fitDeck();
    window.addEventListener("resize", onResize);
    const T = timers.current;
    return () => { window.removeEventListener("resize", onResize); Object.values(T).forEach(clearTimeout); };
  }, []);

  // eventos das seções em HTML (delegados, como na V6_23)
  useEffect(() => {
    const el = root.current!;
    let dkX: number | null = null;
    const inMk = (t: Element) => !!mkRef.current?.contains(t);
    const onClick = (e: MouseEvent) => {
      usarW(w);
      const t = e.target as HTMLElement;
      const op = t.closest<HTMLElement>("[data-insopen]");
      if (op) { setInsOpen(+op.dataset.insopen!); return; }
      if (inMk(t)) {
        const s = mkS();
        let x: HTMLElement | null;
        if ((x = t.closest("[data-mkobj]"))) { s.obj = x.dataset.mkobj; s.sel = "ch"; mkRefresh(0); return; }
        if ((x = t.closest("[data-mksel]"))) { s.sel = x.dataset.mksel; mkRefresh(0); return; }
        if ((x = t.closest("[data-mkapply]"))) {
          const R = mkR, k = x.dataset.mkapply!, wv = ({ ch: R.ch.w, mv: R.mv.w, ms: R.ms.w, rec: R.rec.w } as Record<string, number[]>)[k];
          if (!wv) return;
          const keep = tgtKeep();
          const tg = { v: wv.map((q) => +(q * 100).toFixed(1)), keep: keep.slice() };
          C.tgt = tg;
          const sm = tg.v.reduce((a: number, b: number) => a + b, 0), d = +(100 - sm).toFixed(1);
          if (d) { let j = 0; tg.v.forEach((q: number, i: number) => { if (!keep[i] && q > tg.v[j]!) j = i; }); tg.v[j] = +(tg.v[j]! + d).toFixed(1); }
          fillReb(); scheduleStrat(); s.sel = "tgt"; mkRefresh(0);
          setTimeout(() => { const r2 = rebRef.current; if (r2) { r2.classList.add("mkflash"); r2.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => r2.classList.remove("mkflash"), 1800); } }, 160);
          return;
        }
        if (t.closest("[data-mkreset]")) { s.cdi = MK.cdi; s.sp = { ...MK.sp }; s.vol = { ...MK.vol }; mkRefresh(0); return; }
        if ((x = t.closest("[data-mkjson]"))) {
          const b = x, tx = JSON.stringify(mkJson(mkR), null, 2);
          const done = (ok: boolean) => { b.textContent = ok ? "✓ Copiado" : "Selecione o texto e copie"; setTimeout(() => { b.textContent = "Copiar JSON do agente"; }, 2000); };
          try { navigator.clipboard.writeText(tx).then(() => done(true), () => done(false)); } catch { done(false); }
        }
        return;
      }
      if (t.closest("#rebSec")) mkRefresh(200);
      const a = t.closest<HTMLElement>("[data-act]");
      if (!a || a.closest("#mgSec")) return;
      switch (a.dataset.act) {
        case "tg-reset": C.tgt = null; fillReb(); scheduleStrat(); break;
        case "sg-open": setSg(+a.dataset.sugg!); break;
        case "dk-prev": deckGo((C.slide || 0) - 1); break;
        case "dk-next": deckGo((C.slide || 0) + 1); break;
        case "dk-go": deckGo(+a.dataset.i!); break;
      }
    };
    const onInput = (e: Event) => {
      usarW(w);
      const t = e.target as HTMLInputElement;
      if (inMk(t)) {
        const s = mkS(), num = (v: string) => { const x = parseFloat(String(v).replace(/\./g, "").replace(",", ".")); return isFinite(x) ? x : null; };
        if (t.id === "mkVt") { s.vt = +t.value; const l = document.getElementById("mkVtL"); if (l) l.textContent = (isFinite(s.vt) ? s.vt : 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "%"; mkRefresh(180); return; }
        if (t.id === "mkCdi") { const v = num(t.value); if (v != null && v > 0 && v < 60) { s.cdi = v; mkRefresh(500); } return; }
        if (t.dataset.mkmu) { const v = num(t.value); if (v != null) { s.sp[t.dataset.mkmu] = v - s.cdi; mkRefresh(500); } return; }
        if (t.dataset.mkvol) { const v = num(t.value); if (v != null && v >= 0) { s.vol[t.dataset.mkvol] = v; mkRefresh(500); } }
        return;
      }
      if (t.classList.contains("tgr")) { const v = setTarget(+t.dataset.tg!, +t.value); t.value = String(v); updateRebal(); scheduleStrat(); }
      if (!t.closest("#mgSec")) mkRefresh(250);
    };
    const onChange = (e: Event) => {
      usarW(w);
      const t = e.target as HTMLInputElement;
      if (inMk(t)) {
        if (t.id === "mkProf") { mkS().prof = t.value; mkS().sel = "rec"; mkRefresh(0); }
        if (t.id === "mkMc") { mkS().mc = +t.value; mkRefresh(0); }
        return;
      }
      if (t.dataset.keep != null) {
        // Manter: o grupo volta para a posição atual e fica travado
        const i = +t.dataset.keep, K = tgtKeep() as any, T = tgtVals() as any; // eslint-disable-line @typescript-eslint/no-explicit-any
        if (t.checked) {
          const { fin, cur } = rebalBase() as any, c = cur[i] / fin * 100; // eslint-disable-line @typescript-eslint/no-explicit-any
          K[i] = false; setTarget(i, c);
          if (Math.abs(T[i] - c) < 0.11) { const dd = T[i] - c; T[i] = c; const oth = T.map((_: number, j: number) => j).filter((j: number) => j !== i && !K[j] && T[j] > 0); if (oth.length) { const j2 = oth.sort((a: number, b: number) => T[b] - T[a])[0]; T[j2] += dd; } }
          K[i] = true;
        } else K[i] = false;
        fillReb(i); scheduleStrat();
      }
      if (!t.closest("#mgSec")) mkRefresh(250);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const g = t.closest?.("g[data-mksel]") as HTMLElement | null;
      if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); usarW(w); mkS().sel = g.dataset.mksel; mkRefresh(0); return; }
      if (!t.closest?.(".deck") || t.matches("input,select,textarea")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); usarW(w); deckGo((C.slide || 0) + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); usarW(w); deckGo((C.slide || 0) - 1); }
    };
    const onDown = (e: PointerEvent) => { if ((e.target as HTMLElement).closest?.("#deckVp")) dkX = e.clientX; };
    const onUp = (e: PointerEvent) => { if (dkX == null) return; const dx = e.clientX - dkX; dkX = null; if (Math.abs(dx) > 50) { usarW(w); deckGo((C.slide || 0) + (dx < 0 ? 1 : -1)); } };
    el.addEventListener("click", onClick);
    el.addEventListener("input", onInput);
    el.addEventListener("change", onChange);
    el.addEventListener("keydown", onKey);
    el.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    return () => {
      el.removeEventListener("click", onClick); el.removeEventListener("input", onInput); el.removeEventListener("change", onChange);
      el.removeEventListener("keydown", onKey); el.removeEventListener("pointerdown", onDown); document.removeEventListener("pointerup", onUp);
    };
  }, [w, C]); // eslint-disable-line react-hooks/exhaustive-deps

  // janelas (insight e sugestões) fecham com Esc
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setInsOpen(null); setSg(null); } };
    document.addEventListener("keydown", k);
    document.body.style.overflow = insOpen != null || sg != null ? "hidden" : "";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [insOpen, sg]);

  const doSave = () => {
    let ok = true;
    mut((x) => { ok = salvar(x.conf!, x); });
    toast("Dados salvos", ok ? `${C.assets.length} ativo(s) de ${w.cli.nome || "cliente"} salvos neste navegador.` : "Salvos nesta sessão.");
  };
  const download = () => {
    usarW(w);
    const name = `Relatorio_Estrategico_${(w.cli.nome || "Marina Duarte").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "_")}_${w.date.replace(/-/g, "")}.html`;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buildReportFile()], { type: "text/html" }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast("Relatório baixado", "Abra o arquivo e use Imprimir → Salvar como PDF, se quiser em PDF.");
  };
  const edit: EditApi = {
    onEdit: (aid, k, v) => mut((x) => editar(x.conf!, aid, k, v)),
    onDraft: (k, v) => mut((x) => editarDraft(x.conf!, k, v)),
    onAdd: () => {
      let msg: [string, string] = ["", ""];
      mut((x) => { msg = incluir(x.conf!); });
      toast(msg[0], msg[1]);
      if (msg[0] === "Ativo incluído") setTimeout(() => document.querySelector<HTMLSelectElement>('#draft2 select[data-draft="inst"]')?.focus({ preventScroll: true }), 0);
    },
    onDel: (aid) => {
      let m: string | null = null;
      const y = window.scrollY;
      mut((x) => { m = excluir(x.conf!, aid); });
      window.scrollTo(0, y);
      if (m) toast("Linha excluída", m);
    },
    onPick: () => {},
    draft: C.draft, miss: C.miss,
    onAct: (act, el) => {
      if (act === "assets-save") { doSave(); return true; }
      if (act === "sugg-ok") { mut((x) => { const a = x.conf!.assets.find((q) => q.id === el.dataset.id); if (a) delete a._sugg; }); return true; }
      return false;
    },
  };
  const S = w.sent;
  return (
    <div ref={root}>
      <div className="dhero"><h3>Relatório de agregação, edição e download</h3><p>Ajuste o rebalanceamento, inclua ou exclua ativos e revise a apresentação para o cliente. Quando estiver pronto, baixe o relatório.</p></div>
      <section className="panel mt" id="insSec" ref={insRef} />
      <details className="mkfold mt" id="mkFold">
        <summary className="mkfold-sum"><span className="mkfold-ic" aria-hidden="true">▸</span><b>Fronteira eficiente (Markowitz)</b><small>Inteligência de portfólio · toque para abrir</small></summary>
        <section className="panel mt" id="mkSec" ref={mkRef} />
      </details>
      <section className="panel mt" id="rebSec" ref={rebRef} />
      <section className="panel mt" id="mgSec">
        <CasoView key={C.files.map((f) => f.id).join("|")} d={casoDe(C, w, true)} onReport={() => {}} toast={toast} edit={edit} bare mg />
      </section>
      <section className="mt" id="stratSec" ref={stRef} />
      <div className="panel mt">
        {S && (
          <div className="sentbar" role="status">
            <span className="sb-ic">✓</span>
            <div><b>Enviado para agregação em {S.at}</b><small>{S.n} ativos de {S.inst} instituição(ões){S.add ? ` · ${S.add} incluído(s)` : ""}{S.rem ? ` · ${S.rem} excluído(s)` : ""} · owner {S.owner} já pode interagir com os dados.</small></div>
            <button className="btn sm" data-act="open-case" data-id={S.id} onClick={() => go("caso", S.id)}>Acompanhar no Caso 360</button>
          </div>
        )}
        <div className="wfoot" style={{ marginTop: 0, borderTop: 0, paddingTop: 0 }}>
          <button className="btn" data-act="w-assets" onClick={() => { mut((x) => { x.step = 3.7; }); window.scrollTo(0, 0); }}>Voltar para conferência</button>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginLeft: "auto" }}>
            <button className="btn dl" data-act="rep-dl" onClick={download}>⬇ Baixar relatório</button>
            <button className="btn pri" data-act="w-goto" data-s="6" onClick={() => { mut((x) => { x.step = 6; }); window.scrollTo(0, 0); }}>Envio</button>
          </div>
        </div>
      </div>
      {insOpen != null && INS[insOpen] && (() => {
        const d = INS[insOpen] as string[];
        return (
          <div id="insModal" className="insmodal open" onClick={(e) => { if ((e.target as HTMLElement).closest("[data-insclose]")) setInsOpen(null); }}>
            <div className="insmodal-bk" data-insclose="" />
            <div className="insmodal-card" role="dialog" aria-modal="true">
              <button className="insmodal-x" data-insclose="" aria-label="Fechar">×</button>
              <span className={"inscard-src " + d[0]}>{d[0] === "mkt" ? "Mercado hoje" : "Sua carteira"}</span>
              <h3>{d[2]}</h3>
              <p className="insmodal-b">{d[3]}</p>
              <p className="insmodal-p">{d[4]}</p>
            </div>
          </div>
        );
      })()}
      {sg != null && (
        <div id="sgModal" className="sgmodal open" data-gi={sg} ref={sgBox}
          onClick={(e) => {
            const a = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
            if (!a) return;
            if (a.dataset.act === "sg-close") setSg(null);
            if (a.dataset.act === "sg-add") {
              const idx = [...(sgBox.current?.querySelectorAll<HTMLInputElement>("[data-sgi]:checked") ?? [])].map((c) => +c.dataset.sgi!);
              const gi = sg;
              setSg(null);
              mut((x) => { sgAdd(x.conf!, gi, idx); });
              setTimeout(() => document.getElementById("mgSec")?.scrollIntoView({ behavior: "smooth", block: "start" }), 90);
            }
          }}
          dangerouslySetInnerHTML={{ __html: sgHTML(sg) }} />
      )}
    </div>
  );
}
