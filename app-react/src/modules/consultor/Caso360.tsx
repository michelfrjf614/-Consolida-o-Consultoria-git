/* Caso 360 (V6_23): cabeçalho do caso, indicadores, Conferência de ativos (só leitura, como no original),
 * documento original com prévia, visão geral da carteira, PDF gerado, conversa e entrevista.
 * Os dados de cada caso foram extraídos da V6_23 e ficam em /consultor/caso/<id>.json (carregados sob demanda).
 * Blocos só de exibição (cabeçalho, prévia, visão geral, relatório gerado, conversa) usam a marcação original. */
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router";
import { CASES, INST } from "./data";
import { Jornada } from "./Jornada";
import { useConsultor } from "./ConsultorShell";
import { norm } from "./logic";
import { stNum } from "./SmartTable";
import { NOVOS } from "./nova/estado";
import { CLASSES, MXC, casoDe, type CasoData, type Cell, type Draft, type Row } from "./nova/conf";

/** Modo de edição (Conferência do Novo caso). Sem ele a tabela fica só leitura, como no Caso 360. */
export interface EditApi {
  onEdit: (aid: string, k: string, v: string) => void;
  onAct: (act: string, el: HTMLElement) => boolean;
  draft: Draft; miss: string[];
  onDraft: (k: string, v: string) => void;
  onAdd: () => void;
  onPick: (aids: string[], v: boolean) => void;
  /** Tabela "incluir e excluir linhas": exclui a linha. */
  onDel?: (aid: string) => void;
}

export type { CasoData };
const cache = new Map<string, CasoData>();
const textOf = (html: string) => {
  const d = document.createElement("div");
  d.innerHTML = html;
  return (d.textContent || "").replace(/\s+/g, " ").trim();
};
const brl2 = (n: number) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parseMoney = (v: string) => stNum(v) ?? 0;

/** Lê os chips (instituições e titulares) da marcação original. */
function parseChips(html: string, attr: string) {
  const d = document.createElement("div");
  d.innerHTML = html;
  return [...d.querySelectorAll<HTMLButtonElement>("button[" + attr + "]")].map((b) => ({ v: b.getAttribute(attr) || "", cls: b.className.replace(/\b(on|dim)\b/g, "").trim(), html: b.innerHTML }));
}

/** Marcação original injetada; cliques em [data-act] sobem para o componente. */
function Html({ html, className, onAct, tag = "div" }: { html: string; className?: string; onAct?: (act: string, el: HTMLElement) => void; tag?: "div" | "section" }) {
  const Tag = tag;
  return (
    <Tag
      className={className}
      style={className ? undefined : { display: "contents" }}
      dangerouslySetInnerHTML={{ __html: html }}
      onClick={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
        if (el && onAct) onAct(el.dataset.act!, el);
      }}
    />
  );
}

type Grp = "none" | "i" | "c" | "ic" | "ci";

export function Caso360() {
  const { id: idParam } = useParams();
  const { go, toast } = useConsultor();
  const id = CASES.some((c) => c.id === idParam) ? idParam! : "C1-2432";
  const [data, setData] = useState<CasoData | null>(cache.get(id) ?? null);
  const [erro, setErro] = useState("");

  const novo = NOVOS.get(id);
  useEffect(() => {
    if (novo) return;
    if (cache.has(id)) { setData(cache.get(id)!); return; }
    setData(null);
    let vivo = true;
    fetch(`/consultor/caso/${id}.json`)
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((d: CasoData) => { cache.set(id, d); if (vivo) setData(d); })
      .catch((e) => vivo && setErro("Não foi possível carregar o caso (" + e.message + ")."));
    return () => { vivo = false; };
  }, [id]);

  return (
    <>
      <div style={{ marginBottom: 14 }}>
        <label className="muted" style={{ fontWeight: 700, fontSize: 13 }}>
          Caso{" "}
          <select className="selcase" value={id} onChange={(e) => go("caso", e.target.value)}>
            {CASES.map((x) => <option key={x.id} value={x.id}>{x.id} · {x.cli}</option>)}
          </select>
        </label>
      </div>
      {!novo && erro && <div className="panel empty">{erro}</div>}
      {!novo && !data && !erro && <div className="panel empty">Carregando o caso…</div>}
      {novo?.conf ? <CasoView key={id} d={casoDe(novo.conf, novo)} onReport={() => go("relatorio")} toast={toast} />
        : data && <CasoView key={id} d={data} onReport={() => go("relatorio")} toast={toast} />}
      <Jornada casoId={id} />
    </>
  );
}

export function CasoView({ d, onReport, toast, edit, bare, mg }: { d: CasoData; onReport: () => void; toast: (t: string, s?: string) => void; edit?: EditApi; bare?: boolean; mg?: boolean }) {
  const assets = d.rows.filter((r) => r.cells) as (Row & { cells: Cell[] })[];
  const N = assets.length;
  const cols = d.cols.slice(1); // a coluna de seleção fica oculta no modo só leitura
  const C = cols.length;
  // texto de cada célula (para filtrar, ordenar e agrupar)
  const txt = useMemo(() => assets.map((r) => r.cells.slice(1).map((c) => (c.v != null ? c.v : textOf(c.h || "")))), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const fileOf = (r: Row & { cells: Cell[] }) => (r.cells[1]!.h || "").match(/data-id="([^"]+)"/)?.[1] ?? "";
  const imgOf = (r: Row & { cells: Cell[] }) => (r.cells[1]!.h || "").match(/<img src="([^"]+)"/)?.[1] ?? "";
  const ci = (k: string) => cols.findIndex((c) => c.k === k);
  const iInst = ci("inst"), iCls = ci("classe"), iTot = ci("total"), iConta = ci("conta");

  const instChips = useMemo(() => parseChips(d.confTop[2] || "", "data-k"), [d]);
  const titChips = useMemo(() => parseChips(d.confTop[3] || "", "data-v"), [d]);
  const instName = (k: string) => textOf(instChips.find((c) => c.v === k)?.html || "").replace(/ · \d+$/, "");

  const [file, setFile] = useState(d.files[0]?.v ?? "");
  const [zoom, setZoom] = useState(100);
  const [rot, setRot] = useState(0);
  const [full, setFull] = useState(false);
  const [find, setFind] = useState(false);
  const [pvHidden, setPvHidden] = useState(false);
  const [insts, setInsts] = useState<string[]>([]);
  const [tit, setTit] = useState("");
  const [grp, setGrp] = useState<Grp>("none");
  const [gOpen, setGOpen] = useState<Record<string, boolean>>({});
  const [order, setOrder] = useState<number[]>(() => cols.map((_, i) => i));
  const [sort, setSort] = useState<{ i: number; d: 1 | -1 } | null>(null);
  const [q, setQ] = useState<Record<number, string>>({});
  const [lowOnly, setLowOnly] = useState(false);
  const [enrOnly, setEnrOnly] = useState(false);
  const [genOpen, setGenOpen] = useState(false);
  const [genFull, setGenFull] = useState(false);
  const [pctOpen, setPctOpen] = useState(false);
  const [chat, setChat] = useState(false);
  const [md, setMd] = useState(false);
  const [blink, setBlink] = useState("");
  const pvRef = useRef<HTMLDivElement>(null);
  const tblRef = useRef<HTMLTableElement>(null);
  const drag = useRef<number | null>(null);

  // aplica zoom e giro na prévia injetada
  useEffect(() => {
    const el = pvRef.current;
    if (!el) return;
    const z = el.querySelector<HTMLElement>(".pvzc");
    if (z) { z.style.zoom = String(zoom / 100); z.style.transform = rot ? `rotate(${rot}deg)` : ""; }
    const i = el.querySelector<HTMLInputElement>(".pvzin");
    if (i) i.value = String(zoom);
    el.querySelector(".pvz")?.classList.toggle("pvfull", full);
    const f = el.querySelector<HTMLElement>(".pvfind");
    if (f) f.hidden = !find;
  });

  const lowRow = (r: Row & { cells: Cell[] }) => r.cells.some((c) => /\blowc\b/.test(c.c));
  const enrRow = (r: Row & { cells: Cell[] }) => r.cells.some((c) => /\benrc\b/.test(c.c));
  const lowF = assets.reduce((s, r) => s + r.cells.filter((c) => /\blowc\b/.test(c.c)).length, 0);
  const enrF = assets.reduce((s, r) => s + r.cells.filter((c) => /\benrc\b/.test(c.c)).length, 0);

  // filtros
  let vis = assets.map((_, k) => k).filter((k) => {
    const r = assets[k]!, t = txt[k]!;
    if (insts.length && !insts.some((x) => instName(x) === t[iInst])) return false;
    if (tit && !(r.cells[iConta + 1]?.h || "").includes(tit)) return false;
    if (lowOnly && !lowRow(r)) return false;
    if (enrOnly && !enrRow(r)) return false;
    return Object.entries(q).every(([si, v]) => {
      if (!v) return true;
      const i = +si, col = cols[i]!;
      return col.f?.t === "sel" ? t[i] === v : norm(t[i] ?? "").includes(norm(v));
    });
  });
  if (sort) {
    const { i, d: dir } = sort;
    const num = vis.every((k) => { const v = txt[k]![i]; return !v || stNum(v) != null; });
    vis = vis.slice().sort((a, b) => {
      const va = txt[a]![i] ?? "", vb = txt[b]![i] ?? "";
      const c = num ? (stNum(va) ?? 0) - (stNum(vb) ?? 0) : va.localeCompare(vb, "pt-BR", { numeric: true, sensitivity: "base" });
      return (c || a - b) * dir;
    });
  }
  const total = vis.reduce((s, k) => s + parseMoney(txt[k]![iTot] ?? ""), 0);
  const allTotal = assets.reduce((s, _, k) => s + parseMoney(txt[k]![iTot] ?? ""), 0);

  const onAct = (act: string, el: HTMLElement) => {
    if (edit?.onAct(act, el)) return;
    switch (act) {
      case "chat-open": setChat(true); break;
      case "chat-close": case "chat-min": setChat(false); break;
      case "pct-filter": {
        if (el.dataset.k === "classe") { if (iCls >= 0) setQ((x) => ({ ...x, [iCls]: el.dataset.v || "" })); }
        else { const k = instChips.find((c) => instName(c.v) === el.dataset.v)?.v; if (k) setInsts([k]); }
        document.getElementById("atWrap")?.scrollIntoView({ block: "start", behavior: "smooth" });
        break;
      }
      case "pvz-in": setZoom((z) => Math.min(300, z + 10)); break;
      case "pvz-out": setZoom((z) => Math.max(30, z - 10)); break;
      case "pvz-reset": setZoom(100); setRot(0); break;
      case "pvz-full": setFull((f) => !f); break;
      case "pv-rl": setRot((r) => r - 90); break;
      case "pv-rr": setRot((r) => r + 90); break;
      case "pv-find": setFind((f) => !f); break;
      case "pv-dl": toast("Documento do lote de exemplo", "Este arquivo não tem cópia para baixar."); break;
      case "case-report": onReport(); break;
      case "attach": toast("Anexar documentos", "Use o Novo caso para enviar arquivos."); break;
    }
  };
  const fi = Math.max(0, d.files.findIndex((f) => f.v === file));
  const stepFile = (dir: number) => { const n = d.files[fi + dir]; if (n) setFile(n.v); };

  // clique numa linha da prévia: mostra o ativo na tabela
  const onPvClick = (e: React.MouseEvent) => {
    const tr = (e.target as HTMLElement).closest<HTMLElement>("tr[data-pa]");
    if (tr) {
      const aid = tr.dataset.pa!;
      setBlink(aid);
      tblRef.current?.querySelector(`tr[data-aid="${aid}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      window.setTimeout(() => setBlink(""), 1600);
      return;
    }
    const a = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (a) onAct(a.dataset.act!, a);
  };

  const moveCol = (src: number, tgt: number, after: boolean) => setOrder((o) => {
    if (src === tgt) return o;
    const n = o.filter((x) => x !== src);
    let k = n.indexOf(tgt);
    if (after) k++;
    n.splice(k, 0, src);
    return n;
  });

  const rowTr = (k: number) => {
    const r = assets[k]!;
    const cur = fileOf(r) === file;
    return (
      <tr key={r.aid} data-aid={r.aid} className={[r.cls.replace(/\bpvcur\b/, "").trim(), cur && !mg ? "pvcur" : "", r.sg && mg ? "suggrow" : "", blink === r.aid ? "blink" : ""].filter(Boolean).join(" ") || undefined}>
        {mg && edit ? (
          <td className="actc">
            {r.sg ? <button className="rowbtn sugok" data-act="sugg-ok" data-id={r.aid} title="Confirmar inclusão" onClick={(e) => edit.onAct("sugg-ok", e.currentTarget)}>OK</button>
              : <button className="rowbtn del" data-act="row-del" data-id={r.aid} aria-label={`Excluir ${r.nm ?? ""}`} title="Excluir linha" onClick={() => edit.onDel?.(r.aid)}>−</button>}
          </td>
        ) : edit && (
          <td className="selc actc">
            {r.cells[0]!.h ? <><input readOnly tabIndex={-1} type="checkbox" className="rsel" checked={false} onChange={() => {}} aria-label={`Selecionar ${r.nm ?? ""}`} /><span dangerouslySetInnerHTML={{ __html: r.cells[0]!.h }} /></>
              : <input type="checkbox" className="rsel" data-rsel={r.aid} checked={!!r.pk} aria-label={`Selecionar ${r.nm ?? ""}`} onChange={(e) => edit.onPick([r.aid], e.target.checked)} />}
          </td>
        )}
        {order.map((i) => {
          const c = r.cells[i + 1]!;
          const ro = { readOnly: true, "data-ro": "1" } as const;
          let inner: React.ReactNode;
          if (c.h != null) inner = <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: c.h }} />;
          else if (edit) inner = <EdCell c={c} onEdit={edit.onEdit} />;
          else if (c.it.startsWith("sel:")) inner = <select data-f={c.it.slice(4)} value={c.v ?? ""} disabled={false} tabIndex={-1} aria-readonly="true" data-ro="1" onChange={() => {}}><option>{c.v}</option></select>;
          else {
            const [type, f] = c.it.split(":");
            inner = <input type={type === "number" ? "number" : type === "date" ? "date" : "text"} data-f={f} value={c.v ?? ""} placeholder={c.ph} disabled={c.dis} {...ro} />;
          }
          return (
            <td key={i} className={c.c || undefined} data-tip={c.tip && /\benrc\b/.test(c.c) ? c.tip : undefined} title={c.tip && !/\benrc\b/.test(c.c) ? c.tip : undefined} data-tit={c.tit || undefined}
              onClick={c.h != null && /pv-file/.test(c.h) ? () => { setFile(fileOf(r)); setPvHidden(false); } : undefined}>
              {inner}
            </td>
          );
        })}
      </tr>
    );
  };

  // linhas com agrupamento (níveis de Instituição e/ou Classificação)
  const body: React.ReactNode[] = [];
  if (grp === "none") vis.forEach((k) => body.push(rowTr(k)));
  else {
    const keys = ({ i: [iInst], c: [iCls], ic: [iInst, iCls], ci: [iCls, iInst] } as Record<string, number[]>)[grp]!;
    const walk = (list: number[], lv: number, path: string) => {
      const ki = keys[lv]!;
      const groups = [...new Set(list.map((k) => txt[k]![ki] ?? ""))].sort((a, b) => a.localeCompare(b, "pt-BR"));
      groups.forEach((g) => {
        const sub = list.filter((k) => (txt[k]![ki] ?? "") === g);
        const p = path + "›" + g, open = !!gOpen[p];
        const sum = sub.reduce((s, k) => s + parseMoney(txt[k]![iTot] ?? ""), 0);
        body.push(
          <tr key={"g" + p} className={"grow lv" + lv}>
            <td colSpan={C + (edit ? 1 : 0)}>
              <button className="gtog" aria-expanded={open} style={{ paddingLeft: 10 + lv * 22 }} onClick={() => setGOpen((o) => ({ ...o, [p]: !open }))}>
                <span className="gch" aria-hidden="true">{open ? "▾" : "▸"}</span>
                <em>{ki === iInst ? "Instituição" : "Classificação"}</em>
                {ki === iInst && <span className="ic logo"><img src={imgOf(assets[sub[0]!]!)} alt="" /></span>}
                <b>{g}</b>
                <span className="gct">{sub.length} ativo{sub.length === 1 ? "" : "s"}</span>
                <span className="gsum">{brl2(sum)}</span>
              </button>
            </td>
          </tr>,
        );
        if (open) { if (lv + 1 < keys.length) walk(sub, lv + 1, p); else sub.forEach((k) => body.push(rowTr(k))); }
      });
    };
    walk(vis, 0, "");
  }
  const nLowRows = assets.filter(lowRow).length, nEnrRows = assets.filter(enrRow).length;

  const instBar = (
    <div className="tbar">
      <span id={mg ? "mgCount" : "atCount"} className="muted">Mostrando {vis.length} de {N} ativo(s)</span>
      <span className="atinst" id={mg ? "mgInst" : "atInst"} aria-label="Ativos por instituição">
        {instChips.map((c) => {
          const on = insts.includes(c.v), dim = insts.length > 0 && !on;
          return (
            <button key={c.v} type="button" className={`${c.cls} ${on ? "on" : ""} ${dim ? "dim" : ""}`} aria-pressed={on} title={on ? "Tirar do filtro" : "Mostrar na tabela"}
              onClick={() => setInsts((s) => (on ? s.filter((x) => x !== c.v) : [...s, c.v]))} dangerouslySetInnerHTML={{ __html: c.html }} />
          );
        })}
      </span>
    </div>
  );
  const grpBar = (
    <div className="grpbar">
      <span className="gl">Agrupar por colunas</span>
      <div className="chips">
        {([["none", "Sem agrupar"], ["i", "Instituição"], ["c", "Classificação"], ["ic", "Instituição › Classificação"], ["ci", "Classificação › Instituição"]] as [Grp, string][]).map(([o, l]) => (
          <button key={o} className={"chip " + (grp === o ? "on" : "")} aria-pressed={grp === o} onClick={() => { setGrp(o); setGOpen({}); }}>{l}</button>
        ))}
      </div>
    </div>
  );
  const tableEl = (
    <div className="tscroll ctable mt" id={mg ? "mgWrap" : "atWrap"}>
      <table className={mg ? "tbl atbl mgtbl" : "tbl atbl"} ref={tblRef}>
        <thead>
          <tr>
            {mg ? <th><span className="sr">Ações</span></th> : edit && (() => {
              const pick = vis.filter((k) => !assets[k]!.cells[0]!.h), n = pick.filter((k) => assets[k]!.pk).length;
              return <th className="selc"><input type="checkbox" className="rsel-all" checked={!!pick.length && n === pick.length} ref={(el) => { if (el) el.indeterminate = n > 0 && n < pick.length; }} aria-label="Selecionar todos os ativos exibidos" onChange={(e) => edit.onPick(pick.map((k) => assets[k]!.aid), e.target.checked)} /></th>;
            })()}
            {order.map((i) => {
              const c = cols[i]!, on = sort?.i === i;
              return (
                <th key={c.k} className={c.cls} data-col={c.k} aria-sort={on ? (sort!.d > 0 ? "ascending" : "descending") : "none"}
                  onDragOver={(e) => { if (drag.current != null) e.preventDefault(); }}
                  onDrop={(e) => { if (drag.current == null) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); moveCol(drag.current, i, e.clientX > r.left + r.width / 2); drag.current = null; }}>
                  <div className="th">
                    <span className="grip" draggable="true" role="button" tabIndex={0} data-grip={c.k} aria-label={`Mover a coluna ${c.l}. Arraste, use as setas, ou toque aqui e depois no destino.`} title="Arraste para mover a coluna"
                      onDragStart={(e) => { drag.current = i; e.dataTransfer.effectAllowed = "move"; }}
                      onKeyDown={(e) => {
                        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                        e.preventDefault();
                        setOrder((o) => { const p = o.indexOf(i), np = p + (e.key === "ArrowLeft" ? -1 : 1); if (np < 0 || np >= o.length) return o; const n = o.slice(); n.splice(p, 1); n.splice(np, 0, i); return n; });
                      }}>⠿</span>
                    <button className="thl" aria-expanded="true" title={`Pesquisar em ${c.l}`}>{c.l}</button>
                    <button className={"sortb " + (on ? "on" : "")} aria-label={`Ordenar por ${c.l}, ${on && sort!.d > 0 ? "decrescente" : "crescente"}`} title="Ordenar"
                      onClick={() => setSort((s) => (!s || s.i !== i ? { i, d: 1 } : s.d > 0 ? { i, d: -1 } : null))}>{on ? (sort!.d > 0 ? "↑" : "↓") : "↕"}</button>
                  </div>
                  {c.f?.t === "sel" ? (
                    <select className="thq" aria-label={`Filtrar ${c.l}`} value={q[i] || ""} onChange={(e) => setQ((x) => ({ ...x, [i]: e.target.value }))}>
                      {c.f.o.map((o) => <option key={o} value={o === "Todos" ? "" : o}>{o}</option>)}
                    </select>
                  ) : c.f ? (
                    <input className="thq" placeholder={c.f.ph} aria-label={`Pesquisar em ${c.l}`} value={q[i] || ""} onChange={(e) => setQ((x) => ({ ...x, [i]: e.target.value }))} />
                  ) : null}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody id={mg ? "mgBody" : "atBody"}>
          {body}
          {vis.length === 0 && (
            <tr className="st-empty"><td colSpan={C + (edit ? 1 : 0)} className="empty">Nenhum ativo com esses filtros. <button className="linkbtn" onClick={() => { setQ({}); setInsts([]); setTit(""); setLowOnly(false); setEnrOnly(false); }}>Limpar filtros</button></td></tr>
          )}
          {edit && <DraftRow order={order} cols={cols} edit={edit} mg={mg} />}
        </tbody>
        <tfoot>
          <tr>
            {mg && <td></td>}
            <td colSpan={Math.max(1, order.indexOf(iTot) + (edit && !mg ? 1 : 0))}><b>{mg ? "Total da carteira" : "Total exibido"}</b></td>
            <td className="num"><b id={mg ? "mgTotal" : "assetsTotal"}>{brl2(mg ? allTotal : total)}</b></td>
            {C - order.indexOf(iTot) - 1 > 0 && <td colSpan={C - order.indexOf(iTot) - 1}></td>}
          </tr>
        </tfoot>
      </table>
    </div>
  );
  if (mg) {
    return (
      <>
        <Html html={(d.confTop[0] || "").replace("__VIS__", String(vis.length))} onAct={onAct} />
        {instBar}
        <Html html={d.confTop[1] || ""} onAct={onAct} />
        <div className="tbar"></div>
        {grpBar}
        {tableEl}
        <p className="fine">Toque em − para excluir uma linha. Na linha verde, preencha pelo menos instituição, código, nome, classificação, quantidade e valor e toque no +. O valor total é calculado sozinho.</p>
      </>
    );
  }
  return (
    <>
      <Html html={d.headHtml} onAct={onAct} />
      <Html html={d.kpiHtml} onAct={onAct} />
      <Wrap bare={bare}>
          <div className="dhero slim">
            <h3>Conferência de ativos</h3>
            <p>Ativos extraídos dos arquivos do lote. Compare com o documento original, ajuste o que for preciso e salve quando quiser.</p>
          </div>
          <div className={"conf mt " + (pvHidden ? "pvh" : "")}>
            <section className="panel pv">
              <button className="pvrail" aria-label="Mostrar o documento original" onClick={() => setPvHidden(false)}><span>›</span><b>Documento original</b></button>
              <div className="pvhead">
                <button className="pvcol" aria-label="Recolher o documento original" title="Recolher para a esquerda" onClick={() => setPvHidden(true)}>‹</button>
                <h3>Documento original</h3>
                <button type="button" className="mdbtn" title="Ver o Markdown extraído do arquivo selecionado" aria-label="Ver o Markdown extraído do arquivo selecionado" onClick={() => setMd(true)}>
                  <PdfIco />
                  <span>Markdown</span>
                </button>
                <span className="muted">{fi + 1} de {d.files.length}</span>
              </div>
              <div className="pvpick">
                <button className="pvnav" aria-label="Documento anterior" disabled={fi === 0} onClick={() => stepFile(-1)}>‹</button>
                <select id="pvSel" className="pvsel" aria-label="Escolher o documento do lote" value={file} onChange={(e) => setFile(e.target.value)}>
                  {d.files.map((f) => <option key={f.v} value={f.v}>{f.t}</option>)}
                </select>
                <button className="pvnav" aria-label="Próximo documento" disabled={fi === d.files.length - 1} onClick={() => stepFile(1)}>›</button>
              </div>
              <div className="pvbody" id="pvBody" ref={pvRef} onClick={onPvClick} onInput={(e) => {
                const t = e.target as HTMLInputElement;
                if (t.classList.contains("pvzin")) { const n = parseInt(t.value, 10); if (n >= 30 && n <= 300) setZoom(n); }
              }} dangerouslySetInnerHTML={{ __html: d.pv[file] || "" }} />
            </section>
            <section className="panel" style={{ minWidth: 0 }}>
              <Html html={(d.confTop[0] || "").replace("__VIS__", String(vis.length))} onAct={onAct} />
              <Html html={d.confTop[1] || ""} onAct={onAct} />
              {instBar}
              {titChips.length > 1 && (
                <div className="titq" role="group" aria-label="Filtrar por titular e conta">
                  <span className="tql">Titular / conta</span>
                  {titChips.map((c) => (
                    <button key={c.v || "todos"} type="button" className={`${c.cls} ${tit === c.v ? "on" : ""}`} aria-pressed={tit === c.v} onClick={() => setTit(c.v)} dangerouslySetInnerHTML={{ __html: c.html }} />
                  ))}
                </div>
              )}
              {grpBar}
              {tableEl}
            </section>
            <div className="legs">
              {lowF > 0 && (
                <div className={"lowleg " + (lowOnly ? "lon" : "")}>
                  <button className={"lowchk " + (lowOnly ? "on" : "")} role="checkbox" aria-checked={lowOnly} aria-label="Mostrar só as linhas com leitura de baixa confiança" title={lowOnly ? "Mostrar todas as linhas" : "Mostrar só essas linhas"} onClick={() => setLowOnly(!lowOnly)}><i>{lowOnly ? "✓" : ""}</i></button>
                  <span>Leitura com baixa confiança: <b id="lowN">{lowF}</b> campo(s). Confira no documento original; o destaque some quando você corrige o campo.</span>
                  <span className="lowhint">{lowOnly ? <>Mostrando só as {nLowRows} linha(s) destacadas. <button className="linkbtn" onClick={() => setLowOnly(false)}>Mostrar todas</button></> : `${nLowRows} linha(s) · marque a caixa para ver só essas.`}</span>
                </div>
              )}
              {enrF > 0 && (
                <div className={"enrleg " + (enrOnly ? "lon" : "")} data-leg="enr-only">
                  <button className={"lowchk enrchk " + (enrOnly ? "on" : "")} role="checkbox" aria-checked={enrOnly} aria-label="Mostrar só as linhas com informação de outras fontes" title={enrOnly ? "Mostrar todas as linhas" : "Mostrar só essas linhas"} onClick={() => setEnrOnly(!enrOnly)}><i>{enrOnly ? "✓" : ""}</i></button>
                  <span>Informação obtida de outras fontes: <b>{enrF}</b> campo(s) de código, nome, classe, CNPJ, CTIP e ISIN que não estavam no PDF. Passe o mouse no campo para ver a fonte.</span>
                  <span className="lowhint">{enrOnly ? <>Mostrando só as {nEnrRows} linha(s) em laranja. <button className="linkbtn" onClick={() => setEnrOnly(false)}>Mostrar todas</button></> : `${nEnrRows} linha(s) · marque a caixa para ver só essas.`}</span>
                </div>
              )}
            </div>
            <section className="panel future">
              <div className="gentop">
                <div>
                  <h3>PDF gerado pela plataforma</h3>
                  <p className="sub">Relatório de consolidação patrimonial montado com os ativos desta tela. {genOpen ? "Atualiza enquanto você edita." : "Está fechado: abra para visualizar."}</p>
                </div>
                <div className="genbtns">
                  <button className={"btn sm " + (genOpen ? "" : "pri")} aria-expanded={genOpen} onClick={() => setGenOpen(!genOpen)}>{genOpen ? "Fechar relatório" : "Abrir relatório"}</button>
                  <button className="btn sm" onClick={() => setGenFull(true)}>Ver em tamanho real</button>
                </div>
              </div>
              {genOpen && (
                <div className="genwrap" id="genWrap" style={{ height: "auto", overflowX: "auto" }}>
                  <div className="geninner" id="genReport" dangerouslySetInnerHTML={{ __html: d.gen }} />
                </div>
              )}
            </section>
          </div>
          {d.afterConf[0] && (
            <section
              className={edit ? "panel mt" : "panel mt ovfold " + (pctOpen ? "ovopen" : "")}
              id="pctSec"
              onClick={(e) => {
                const t = e.target as HTMLElement;
                if (!edit && t.closest("h2")) { setPctOpen(!pctOpen); return; }
                const a = t.closest<HTMLElement>("[data-act]");
                if (a) onAct(a.dataset.act!, a);
              }}
              dangerouslySetInnerHTML={{ __html: d.afterConf[0].replace(/^<section[^>]*>/, "").replace(/<\/section>\s*$/, "").replace('aria-expanded="false"', `aria-expanded="${pctOpen}"`) }}
            />
          )}
          {/* lugar do Fluxograma da jornada (V6: logo abaixo da Visão geral da carteira) */}
          {!edit && !bare && d.afterConf[0] && <div id="emb23ph" className="emb23ph mt" aria-hidden="true" />}
      </Wrap>
      {!edit && !bare && !d.afterConf[0] && <div id="emb23ph" className="emb23ph mt" aria-hidden="true" />}
      <Html html={d.c360} onAct={onAct} />
      {chat && d.chat && (
        <div onClick={(e) => { const a = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (a) onAct(a.dataset.act!, a); }} dangerouslySetInnerHTML={{ __html: d.chat }} />
      )}
      {md && (
        <div id="mdDlg" className="mddlg on" onClick={(e) => { if (e.target === e.currentTarget) setMd(false); }}>
          <div className="mdbox" role="dialog" aria-modal="true" aria-label={`Markdown de ${d.files[fi]?.t ?? ""}`}>
            <div className="mdhd">
              <PdfIco />
              <div>
                <b>Markdown extraído</b>
                <small>{(d.files[fi]?.t ?? "").replace(/^\d+\.\s*/, "").replace(/ · \d+ ativos?$/, "")}</small>
              </div>
              <button className="mdx" aria-label="Fechar" onClick={() => setMd(false)}>×</button>
            </div>
            {d.mds?.[file] ? <pre className="mdpre" style={{ whiteSpace: "pre-wrap", maxHeight: "60vh", overflow: "auto", fontSize: 12 }}>{d.mds[file]}</pre> : <p className="mdnone">Este arquivo é do lote de exemplo e não passou pelo OCR. Envie o PDF real no Envio em lote para ver o Markdown dele aqui.</p>}
            <p className="mdtip">Troque o arquivo na lista do Documento original e clique no ícone de novo para ver o Markdown dele.</p>
          </div>
        </div>
      )}
      {genFull && (
        <div className="mddlg on" onClick={(e) => { if (e.target === e.currentTarget) setGenFull(false); }}>
          <div className="mdbox" role="dialog" aria-modal="true" aria-label="Relatório gerado em tamanho real" style={{ maxWidth: 1000, width: "100%", maxHeight: "90vh", overflow: "auto" }}>
            <div className="mdhd"><div><b>PDF gerado pela plataforma</b><small>Tamanho real</small></div><button className="mdx" aria-label="Fechar" onClick={() => setGenFull(false)}>×</button></div>
            <div dangerouslySetInnerHTML={{ __html: d.gen }} />
          </div>
        </div>
      )}
    </>
  );
}

function Wrap({ bare, children }: { bare?: boolean; children: React.ReactNode }) {
  if (bare) return <>{children}</>;
  return (
    <section className="c360conf" aria-label="Conferência de ativos do caso">
      <div className="wiz wide">{children}</div>
    </section>
  );
}

/** Campo editável: mostra o texto digitado enquanto tem foco e grava a cada alteração. */
function EdCell({ c, onEdit }: { c: Cell; onEdit: EditApi["onEdit"] }) {
  const [txt, setTxt] = useState<string | null>(null);
  const [type, f] = c.it.split(":") as [string, string];
  const aid = c.aid ?? "";
  const lab = `${f} de ${aid}`;
  if (type === "sel") {
    return (
      <select data-asset={aid} data-f={f} value={c.v ?? ""} disabled={c.dis || c.ro} aria-label={lab} onChange={(e) => onEdit(aid, f, e.target.value)}>
        {(c.o ?? [c.v ?? ""]).map((o) => <option key={o} value={o}>{o === "" && f === "mcls" ? "Definir classe…" : o}</option>)}
      </select>
    );
  }
  const val = txt ?? c.v ?? "";
  return (
    <input type={type === "number" ? "number" : type === "date" ? "date" : "text"} data-asset={aid} data-f={f} value={val} placeholder={c.ph} disabled={c.dis}
      readOnly={c.ro} tabIndex={c.ro ? -1 : undefined} inputMode={c.m || type === "number" ? "decimal" : undefined} step={type === "number" ? "any" : undefined} aria-label={lab}
      onFocus={() => { if (!c.ro) setTxt(c.v ?? ""); }}
      onBlur={() => setTxt(null)}
      onChange={(e) => { if (c.ro) return; setTxt(e.target.value); onEdit(aid, f, e.target.value); }} />
  );
}

/** Linha para incluir um ativo (draftRow da V6_23). */
function DraftRow({ order, cols, edit, mg }: { order: number[]; cols: CasoData["cols"]; edit: EditApi; mg?: boolean }) {
  const d = edit.draft, miss = (k: string) => (edit.miss.includes(k) ? " miss" : "");
  const MON = ["vlEm", "vlCo", "preco", "total"];
  const lab = (k: string) => `Novo ativo: ${({ inst: "instituição", cod: "Código", classe: "classificação", mcls: "classe da matriz", qtd: "quantidade" } as Record<string, string>)[k] ?? (cols.find((c) => c.k === k)?.l || k)}`;
  const cell = (k: string) => {
    const v = d[k] == null ? "" : String(d[k]);
    if (k === "conta") return <td key={k}></td>;
    if (k === "inst") return <td key={k} className={"w-inst" + miss(k)}><select data-draft="inst" aria-label={lab(k)} value={v} onChange={(e) => edit.onDraft(k, e.target.value)}><option value="">Instituição…</option>{Object.keys(INST).map((x) => <option key={x} value={x}>{INST[x]!.n}</option>)}</select></td>;
    if (k === "classe") return <td key={k} className={"w-cls" + miss(k)}><select data-draft="classe" aria-label={lab(k)} value={v} onChange={(e) => edit.onDraft(k, e.target.value)}><option value="">Classificação…</option>{CLASSES.map((x) => <option key={x}>{x}</option>)}</select></td>;
    if (k === "mcls") return <td key={k} className="w-mcls"><select data-draft="mcls" aria-label={lab(k)} value={v} onChange={(e) => edit.onDraft(k, e.target.value)}><option value="">Definir classe…</option>{MXC.map((x) => <option key={x}>{x}</option>)}</select></td>;
    if (k === "dtEm" || k === "dtCo") return <td key={k} className={"w-dt" + miss(k)}><input type="date" data-draft={k} aria-label={lab(k)} value={v} onChange={(e) => edit.onDraft(k, e.target.value)} /></td>;
    if (k === "qtd") return <td key={k} className={"w-num" + miss(k)}><input type="number" step="any" inputMode="decimal" data-draft={k} placeholder="0" aria-label={lab(k)} value={v} onChange={(e) => edit.onDraft(k, e.target.value)} /></td>;
    if (MON.includes(k)) return <td key={k} className={"w-num" + miss(k)}><DraftMoney k={k} v={d[k]} lab={lab(k)} onDraft={edit.onDraft} /></td>;
    const ph = ({ cod: "Código", cnpj: "00.000.000/0000-00", ctip: "CTIP", isin: "ISIN", nome: "Nome do ativo" } as Record<string, string>)[k] ?? cols.find((c) => c.k === k)?.l ?? "";
    const cls = ({ cod: "w-ct", cnpj: "w-id", ctip: "w-ct", isin: "w-id", nome: "w-nome" } as Record<string, string>)[k] ?? "w-mx";
    return <td key={k} className={cls + miss(k)}><input type="text" data-draft={k} placeholder={ph} aria-label={lab(k)} value={v} onChange={(e) => edit.onDraft(k, e.target.value)} /></td>;
  };
  return (
    <tr className="draft" id={mg ? "draft2" : "draft1"}>
      <td className={mg ? "actc" : "selc actc"}><button className="rowbtn add" aria-label="Incluir este ativo e abrir nova linha" title="Salvar esta linha e abrir outra" onClick={edit.onAdd}>+</button></td>
      {order.map((i) => cell(cols[i]!.k))}
    </tr>
  );
}
function DraftMoney({ k, v, lab, onDraft }: { k: string; v: unknown; lab: string; onDraft: EditApi["onDraft"] }) {
  const [txt, setTxt] = useState<string | null>(null);
  const shown = txt ?? (v === "" || v == null ? "" : "R$ " + (+v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  return <input type="text" inputMode="decimal" data-money="1" data-draft={k} placeholder="R$ 0,00" aria-label={lab} value={shown} onBlur={() => setTxt(null)} onChange={(e) => { setTxt(e.target.value); onDraft(k, e.target.value); }} />;
}

function PdfIco() {
  return (
    <svg viewBox="0 0 24 28" width="20" height="23" aria-hidden="true">
      <path d="M3 2.5A1.5 1.5 0 0 1 4.5 1H15l6 6v18.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 25.5z" fill="#fff" stroke="#c9372c" strokeWidth="1.5" />
      <path d="M15 1v6h6" fill="#fde2df" stroke="#c9372c" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="1" y="13" width="17" height="8" rx="1.5" fill="#c9372c" />
      <text x="9.5" y="19.3" textAnchor="middle" fontSize="6.2" fontWeight="800" fill="#fff" fontFamily="Arial,sans-serif">PDF</text>
    </svg>
  );
}
