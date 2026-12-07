/* Novo caso · etapa 2: Envio em lote (WSTEP[3.5] da V6_23, já com todas as rodadas aplicadas). */
import { useEffect, useRef, useState } from "react";
import { INST } from "../data";
import { InstIcon } from "../Apoio";
import { useConsultor } from "../ConsultorShell";
import { aplicarLote } from "./Conferencia";
import { SmartTable, type Col } from "../SmartTable";
import { bulk, mut } from "./estado";
import { ERR_GUIDE, MOEDAS, bulkAdd, bulkClear, bulkSim, clsIss, fmtSize, guessDoc, issuesOf, moedaDe, setToast } from "./lote";
import type { BFile, Bulk, Wiz } from "./tipos";

/** PDF de exemplo do BTG (o único extrato no Git, sem número de conta). */
export const REF_PDF = { url: "/referencias/btg-posicao-consolidada-exemplo.pdf", nome: "btg-posicao-consolidada-exemplo.pdf" };

const PDFI = <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 13h6M9 17h4" /></svg>;
const EYE = <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;
const SPIN = (s: number) => <span className="spin" style={{ width: s, height: s }} />;
const stB: Record<string, [string, string]> = { queued: ["Na fila", "b-gray"], reading: ["Analisando", "b-blue"], ok: ["Identificado", "b-green"], warn: ["Alerta", "b-yellow"], err: ["Erro", "b-red"], unzip: ["Descompactando", "b-blue"], zipdone: ["Descompactado", "b-gray"] };
const stDot: Record<string, string> = { ok: "var(--ok)", warn: "#e8770e", err: "#d9483b" };
const busyF = (f: BFile) => f.status === "reading" || f.status === "unzip";
const ftOf = (f: BFile) => (f.ext || "?").toUpperCase().slice(0, 4);

export function RefChip({ onUse, use }: { onUse: () => void; use: string }) {
  return (
    <span className="refc up">
      <button type="button" className="refc-b" data-ref-use={use} aria-label="Usar o extrato real do BTG na simulação" onClick={onUse}>
        {PDFI}<span className="refc-t"><b>PDF BTG · 40 pág · 31/12/24</b></span>
      </button>
      <span className="refc-pop" role="group" aria-label="Extrato BTG">
        <button type="button" data-ref-view="pdf" onClick={() => window.open(REF_PDF.url, "_blank", "noopener")}>{EYE}Visualizar PDF</button>
      </span>
    </span>
  );
}

export function Lote({ w }: { w: Wiz }) {
  const { toast } = useConsultor();
  const inRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [, setNow] = useState(0);
  useEffect(() => { setToast(toast); }, [toast]);
  const b: Bulk = w.bulk ?? bulk();
  const F = b.files;
  // as linhas recém-processadas perdem o destaque depois de ~1 s
  useEffect(() => { const t = setTimeout(() => setNow(Date.now()), 950); return () => clearTimeout(t); });

  const c = (s: string) => F.filter((f) => f.status === s).length;
  const ok = c("ok"), wa = c("warn"), er = c("err"), pend = c("queued") + c("reading") + c("unzip"), usable = ok + wa, done = ok + wa + er;
  const totF = F.filter((f) => f.status !== "unzip" && f.status !== "zipdone").length;
  const byInst: Record<string, number> = {};
  F.forEach((f) => { if (f.inst && (f.status === "ok" || f.status === "warn")) byInst[f.inst] = (byInst[f.inst] || 0) + 1; });
  const filtro = b.filter || "all";
  const dataBr = w.date.split("-").reverse().join("/");

  const pick = () => inRef.current?.click();
  const usarRef = async () => {
    try {
      const r = await fetch(REF_PDF.url);
      if (!r.ok) throw new Error(String(r.status));
      await bulkAdd([new File([await r.blob()], REF_PDF.nome, { type: "application/pdf" })]);
    } catch { toast("Não foi possível carregar o extrato BTG", "Tente de novo."); }
  };
  const setFiltro = (k: Bulk["filter"]) => mut(() => { b.filter = b.filter === k && k !== "all" ? "all" : k; b.secOpen = true; });

  return (
    <>
      <section className="panel" style={{ marginBottom: 12 }}>
        <h2>Data-base dos extratos</h2>
        <p className="sub">Todos os extratos deste envio devem estar nesta data. É a causa nº 1 de devolução.</p>
        <div className="field" style={{ maxWidth: 320, marginTop: 4 }}>
          <label htmlFor="f-date">Data-base</label>
          <input type="date" id="f-date" value={w.date} onChange={(e) => { const v = e.target.value; mut((x) => { x.date = v; }); }} />
        </div>
      </section>
      <div className="dhero"><h3>Envio em lote: solte tudo de uma vez</h3><p>Arraste PDFs, planilhas, CSV ou um .zip com extratos de várias instituições. O agente descompacta, lê cada arquivo, identifica a instituição e o tipo de documento e aponta o que está errado.</p></div>
      <section className="panel mt">
        <h2>Arquivos do cliente</h2>
        <p className="sub">Sem escolher instituição nem documento. {w.cli.nome ? w.cli.nome + " · " : ""}data-base {dataBr}</p>
        <input ref={inRef} type="file" id="bulkIn" multiple hidden accept=".pdf,.xls,.xlsx,.csv,.txt,.zip,application/pdf,application/zip"
          onChange={(e) => { const fs = [...(e.target.files || [])]; e.target.value = ""; void bulkAdd(fs); }} />
        <div className="mt dropwrap">
          <button className={"drop bulkdrop" + (over ? " over" : "")} data-bulk="1" onClick={pick}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); void bulkAdd([...e.dataTransfer.files]); }}>
            <b>Solte aqui os arquivos ou um .zip</b>ou clique para escolher · PDF, XLS, XLSX, CSV e ZIP, vários de uma vez
          </button>
          <div className="drbtns">
            <button className="btn pri sm simbtn" disabled={b.sim} onClick={bulkSim}>{b.sim ? <>{SPIN(11)}Simulando…</> : "Simular"}</button>
            <span className="refbulk"><RefChip use="bulk" onUse={usarRef} /></span>
            <button className="btn sm upbtn" title="Escolher arquivos ou .zip do computador" onClick={pick}>⬆ Upload</button>
          </div>
        </div>
        <UpBox b={b} />
        {b.example && !b.sim && <div className="note" style={{ marginTop: 12 }}>Lote simulado: 7 identificados (Itaú, BTG, Safra, Santander), 3 com alerta (como jpmorgan.pdf) e 8 com erro (como foto.jpg). Solte seus arquivos para substituir ou use Limpar lote.</div>}
        <div className="bulkbar">
          {F.length > 0 && <button className="btn sm ghost" onClick={bulkClear}>Limpar lote</button>}
          <span className="muted" style={{ fontSize: 12.5, fontWeight: 700 }}>{pend ? `Analisando ${pend} arquivo(s)…` : ""}</span>
        </div>
        <div className="mt bres">
          <h3>Resultado{pend > 0 && <span className="spin" style={{ display: "inline-block", verticalAlign: -2, marginLeft: 8 }} />}</h3>
          <div className="bprog"><div className="bar"><i style={{ width: `${totF ? Math.round((done / totF) * 100) : 0}%` }} /></div><span>{totF ? (pend ? `Processando ${Math.min(done + 1, totF)} de ${totF}` : `${done} de ${totF} processados`) : "Aguardando arquivos"}</span></div>
          <div className="sumgrid s4">
            <div><b>{done}<small style={{ fontSize: 14, fontWeight: 700, color: "var(--muted)" }}> / {totF}</small></b><small>processados</small></div>
            <div><b className="ok-t">{ok}</b><small>identificados</small></div>
            <div><b className="warn-t">{wa}</b><small>com alerta</small></div>
            <div><b className="bad-t">{er}</b><small>com erro</small></div>
          </div>
          <div className="ichips">
            {Object.keys(byInst).length ? Object.keys(byInst).map((k) => <span key={k}><InstIcon k={k} />{INST[k]!.n} · {byInst[k]}</span>) : <span className="muted" style={{ padding: "3px 8px" }}>Nenhuma instituição identificada ainda</span>}
          </div>
        </div>
        {F.length > 0 ? (
          <details className="bsec mt" open={b.secOpen} onToggle={(e) => { b.secOpen = (e.target as HTMLDetailsElement).open; }}>
            <summary>
              <span className="bs-t">Arquivos processados</span>
              <span className="bs-c" role="group" aria-label="Filtrar arquivos">
                {([["all", `${F.length} arquivo${F.length > 1 ? "s" : ""}`, "Todos os arquivos"], ["ok", ok ? `${ok} identificado${ok > 1 ? "s" : ""}` : "", "Só identificados"], ["warn", wa ? `${wa} com alerta` : "", "Só com alerta"], ["err", er ? `${er} com erro` : "", "Só com erro"]] as [Bulk["filter"], string, string][])
                  .filter(([, t]) => t)
                  .map(([k, t, ti]) => (
                    <button key={k} type="button" className={`bf bf-${k} ${filtro === k ? "on" : ""}`} aria-pressed={filtro === k} title={ti}
                      onClick={(e) => { e.preventDefault(); setFiltro(k); }}>
                      <span className={k === "all" ? undefined : `k-${k}`}>{t}</span>
                    </button>
                  ))}
              </span>
              <span className="chev" aria-hidden="true" />
            </summary>
            <div className="bs-body">
              <div className="tscroll mt ctable"><TabelaArquivos b={b} /></div>
              <ErrGuide b={b} />
            </div>
          </details>
        ) : <ErrGuide b={b} />}
        <div className="wfoot">
          <button className="btn" onClick={() => { mut((x) => { x.step = 1; }); window.scrollTo(0, 0); }}>Voltar para Cliente</button>
          <span className="info">{er ? er + " com erro fica(m) de fora · " : ""}{usable} pronto(s) para o pacote</span>
          <button className="btn pri" data-act="bulk-apply" onClick={() => aplicarLote(w, toast)}>Próximo: conferência de ativos</button>
        </div>
      </section>
    </>
  );
}

/* caixa tracejada com os arquivos inseridos (.zip recolhível) */
function UpBox({ b }: { b: Bulk }) {
  const ALL = b.files, F = ALL.filter((f) => f.status !== "unzip" && f.status !== "zipdone");
  if (!ALL.length) return null;
  const zc = ALL.filter((f) => f.status === "unzip" || f.status === "zipdone").map((f) => f.name);
  const zips = [...new Set([...zc, ...F.filter((f) => f.from).map((f) => f.from!)])], loose = F.filter((f) => !f.from);
  const stL: Record<string, string> = { queued: "na fila", reading: "processando…" };
  const mark = (f: BFile) => busyF(f) ? <span className="spin us" aria-hidden="true" /> : <i style={{ background: stDot[f.status] || "var(--line)" }} aria-hidden="true" />;
  const item = (f: BFile) => (
    <li key={f.id} className={`${f.born && Date.now() - f.born < 700 && f.status === "queued" ? "ins" : ""} st-${f.status}`} title={f.msg || ""}>
      {mark(f)}<span className="ft">{ftOf(f)}</span><span className="nm">{f.name}</span>{stL[f.status] && <em className="ust">{stL[f.status]}</em>}<small>{fmtSize(f.size)}</small>
    </li>
  );
  const tot = (L: BFile[]) => L.reduce((s, f) => s + (+f.size || 0), 0);
  return (
    <div className="upbox" aria-label="Arquivos inseridos">
      <div className="uphd"><b>Arquivos inseridos</b><span className="muted">{F.length} arquivo{F.length > 1 ? "s" : ""}{zips.length ? ` · ${zips.length} .zip` : ""}</span></div>
      <ul className="uplist">
        {zips.map((z) => {
          const L = F.filter((f) => f.from === z), zf = ALL.find((f) => f.name === z && (f.status === "unzip" || f.status === "zipdone"));
          const busy = zf?.status === "unzip" || L.some((f) => f.status === "queued" || f.status === "reading");
          return (
            <li key={"z:" + z} className="zrow">
              <details className="upz" data-z={z} open={!!b.zipOpen[z]} onToggle={(e) => { b.zipOpen[z] = (e.target as HTMLDetailsElement).open; }}>
                <summary title="Ver os arquivos dentro do .zip">
                  {busy ? <span className="spin us" aria-hidden="true" /> : <i style={{ background: "var(--ok)" }} aria-hidden="true" />}
                  <span className="ft">ZIP</span><span className="nm">{z}</span>{busy && <em className="ust">descompactando…</em>}
                  <small>{L.length} arquivo{L.length === 1 ? "" : "s"}{busy ? "" : " · " + fmtSize(tot(L))}</small><span className="chev" aria-hidden="true" />
                </summary>
                <ul className="uplist sub">{L.map(item)}</ul>
              </details>
            </li>
          );
        })}
        {loose.map(item)}
      </ul>
      <div className="upleg"><span><i style={{ background: "var(--ok)" }} />identificado</span><span><i style={{ background: "#e8770e" }} />com alerta</span><span><i style={{ background: "#d9483b" }} />com erro</span></div>
    </div>
  );
}

function TabelaArquivos({ b }: { b: Bulk }) {
  const F = b.files.filter((f) => !b.filter || b.filter === "all" || f.status === b.filter);
  const setInst = (x: BFile, v: string) => mut(() => {
    x.inst = v || null;
    if (v) { x.doc = guessDoc(v, x.toks || [], x.txs || "").i; x.conf = "manual"; if (x.status === "err") { x.status = "ok"; x.msg = "Instituição definida manualmente."; } }
    else { x.status = "err"; x.msg = "Instituição não identificada. Escolha na coluna Instituição."; x.doc = null; x.conf = null; }
  });
  const leg = (x: BFile) => x.read && (x.status === "ok" || x.status === "warn");
  const cols: Col<BFile>[] = [
    { label: "Arquivo", tdClass: "fn", text: (x) => x.name, render: (x) => <><span className="doc"><span className="ft">{ftOf(x)}</span>{x.name}</span>{x.from && <small>de {x.from}</small>}<small>{fmtSize(x.size)}</small></> },
    { label: "Instituição", text: (x) => x.read ? (x.inst ? INST[x.inst]!.n : "Escolher…") : "—",
      render: (x) => x.read ? (
        <select aria-label={`Instituição de ${x.name}`} value={x.inst || ""} onChange={(e) => setInst(x, e.target.value)}>
          <option value="">Escolher…</option>
          {Object.keys(INST).map((k) => <option key={k} value={k}>{INST[k]!.n}</option>)}
        </select>
      ) : "—" },
    { label: "Documento", text: (x) => x.read && x.inst && x.doc != null ? String(INST[x.inst]!.docs[x.doc]?.[0] ?? "—") : "—",
      render: (x) => x.read && x.inst ? (
        <select aria-label={`Documento de ${x.name}`} value={x.doc ?? 0} onChange={(e) => { const v = +e.target.value; mut(() => { x.doc = v; }); }}>
          {INST[x.inst]!.docs.map((d, i) => <option key={i} value={i}>{d[0]}</option>)}
        </select>
      ) : "—" },
    { label: "Moeda", title: "Cada arquivo tem uma única moeda", text: (x) => leg(x) ? moedaDe(x) : "—",
      render: (x) => leg(x) ? (
        <select className="msel" aria-label={`Moeda de ${x.name}`} value={moedaDe(x)} onChange={(e) => { const v = e.target.value; mut(() => { x.moeda = v; }); }}>
          {MOEDAS.map((m) => <option key={m}>{m}</option>)}
        </select>
      ) : <span className="muted">—</span> },
    { label: "Status", text: (x) => stB[x.status]![0], render: (x) => <span className={"badge " + stB[x.status]![1]}>{busyF(x) && SPIN(10)}{stB[x.status]![0]}</span> },
    { label: "Confiança", thClass: "num", tdClass: "num", text: (x) => x.conf === "manual" ? "manual" : x.conf ? x.conf + "%" : "—" },
    { label: "O que o agente viu", tdClass: "why", text: (x) => x.msg || (x.status === "reading" ? "Lendo o conteúdo e identificando a instituição…" : "Aguardando o agente.") },
    { label: "", head: <span className="sr">Remover</span>, text: () => "", render: (x) => <button className="xbtn" aria-label={`Remover ${x.name}`} onClick={() => mut(() => { b.files = b.files.filter((f) => f.id !== x.id); })}>×</button> },
  ];
  if (!F.length) return <table className="tbl btbl"><tbody><tr><td colSpan={8} className="empty">Nenhum arquivo neste filtro.</td></tr></tbody></table>;
  return (
    <SmartTable stKey="bulk-files" className="tbl btbl" cols={cols} rows={F} rowKey={(x) => x.id}
      rowProps={(x) => ({ className: busyF(x) ? "live" : x.born && Date.now() - x.born < 900 && x.status !== "queued" ? "fresh" : "" })} />
  );
}

type Iss = { k: string; st: string; tp: string; fn: string; t: string; act: string };
function ErrGuide({ b }: { b: Bulk }) {
  const items: Iss[] = [];
  b.files.forEach((f) => {
    if (f.status !== "err" && f.status !== "warn") return;
    issuesOf(f).forEach((t, i) => { const [tp, act] = clsIss(t); items.push({ k: f.id + ":" + i, st: f.status, tp, fn: f.name, t, act }); });
  });
  const nE = items.filter((i) => i.st === "err").length, nA = items.length - nE;
  const badge = (st: string) => <span className={"badge " + (st === "err" ? "b-red" : "b-yellow")}>{st === "err" ? "Erro" : "Alerta"}</span>;
  const cols: Col<Iss>[] = [
    { label: "Situação", text: (i) => i.st === "err" ? "Erro" : "Alerta", render: (i) => badge(i.st) },
    { label: "Tipo", text: (i) => i.tp, render: (i) => <b>{i.tp}</b> },
    { label: "Arquivo", text: (i) => i.fn, render: (i) => <code>{i.fn}</code> },
    { label: "O que o agente encontrou", tdClass: "why", text: (i) => i.t },
    { label: "O que fazer", tdClass: "why", text: (i) => i.act },
  ];
  type G = { k: string; st: string; tp: string; ex: string; act: string };
  const gcols: Col<G>[] = [
    { label: "Situação", text: (g) => g.st === "err" ? "Erro" : "Alerta", render: (g) => badge(g.st) },
    { label: "Tipo", text: (g) => g.tp, render: (g) => <b>{g.tp}</b> },
    { label: "Exemplo", text: (g) => g.ex, render: (g) => <code>{g.ex}</code> },
    { label: "O que fazer", tdClass: "why", text: (g) => g.act },
  ];
  const guia: G[] = ERR_GUIDE.map((g, i) => ({ k: "g" + i, st: g[0], tp: g[1], ex: g[2], act: g[3] }));
  return (
    <details className={"eguide mt " + (items.length ? "has" : "")} open={b.egOpen} onToggle={(e) => { b.egOpen = (e.target as HTMLDetailsElement).open; }}>
      <summary>Erros e alertas encontrados neste lote{items.length ? <> <span className="eg-badge">{nE} erro(s) · {nA} alerta(s)</span></> : " · nenhum"}</summary>
      <p className="sub">Lista gerada a partir dos arquivos enviados agora. Erro tira o arquivo do pacote; alerta deixa entrar, mas pede conferência.</p>
      {items.length ? (
        <div className="tscroll ctable" style={{ marginTop: 10 }}><SmartTable stKey="bulk-iss" className="tbl btbl" cols={cols} rows={items} rowKey={(i) => i.k} /></div>
      ) : <p className="sub" style={{ marginTop: 8 }}>Nenhum erro ou alerta nos arquivos analisados até agora.</p>}
      <details className="egall">
        <summary>Ver todos os tipos que o agente reconhece</summary>
        <div className="tscroll ctable" style={{ marginTop: 8 }}><SmartTable stKey="bulk-guia" className="tbl btbl" cols={gcols} rows={guia} rowKey={(g) => g.k} /></div>
      </details>
    </details>
  );
}
