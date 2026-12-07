/* "Padrão único de tabelas" da V6_23: mover colunas, ordenar e pesquisar/filtrar por coluna.
 * O tipo de filtro de cada coluna é deduzido dos valores, com as mesmas regras da página original. */
import { useEffect, useRef, useState, type ReactNode } from "react";

export interface Col<R> {
  label: string;
  /** Texto da célula (usado para filtrar e ordenar, como o textContent na V6). */
  text: (r: R) => string;
  render?: (r: R) => ReactNode;
  tdClass?: string;
  /** Classe e conteúdo extras do cabeçalho (ex.: "num"; coluna de ação com texto só para leitor de tela). */
  thClass?: string;
  head?: ReactNode;
  title?: string;
}
interface St {
  order: number[];
  sort: { i: number; d: 1 | -1 } | null;
  q: Record<number, string | string[]>;
}
const STS = new Map<string, St>();

const ST_CAT = /^(Institui|Classifica|Classe|Status|Moeda|Tipo|Operação|Assessoria|Owner|Documento|Situação|Conciliação|Esteira|Segmento|Etapa|Escritório|Consultor)/i;
export const stNum = (v: string): number | null => {
  v = (v || "").trim();
  if (!v || v === "—") return null;
  const m = v.match(/^(\d{2})\/(\d{2})(?:\/(\d{4}))?/);
  if (m) return +new Date(m[3] ? +m[3] : 2026, +m[2]! - 1, +m[1]!);
  const t = v.replace(/R\$|US\$|%|\s|p\.p\.|ativos?|dias?|arquivos?/gi, "").replace("−", "-");
  if (/^-?[\d.]+(,\d+)?$/.test(t)) return parseFloat(t.replace(/\./g, "").replace(",", "."));
  if (/^-?\d+(\.\d+)?\s?(KB|MB|B)$/i.test(v.replace(",", "."))) {
    const n = parseFloat(v.replace(",", "."));
    return /MB/i.test(v) ? n * 1e6 : /KB/i.test(v) ? n * 1e3 : n;
  }
  return null;
};
const stNorm = (v: string) => String(v).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const PH: [RegExp, string][] = [
  [/^(Caso|Pedido)/i, "Nº ou data"], [/^Cliente/i, "Nome ou código"], [/^Ativo$/i, "Nome ou código"], [/^Ativos/i, "Qtd ou alerta"],
  [/^Arquivo/i, "Nome do arquivo"], [/^Prazo/i, "Ex.: 60%"], [/Data|Atualiza/i, "dd/mm"], [/Confian/i, "Ex.: 95"], [/CNPJ|CPF/i, "Número"],
  [/Código|ISIN|CTIP/i, "Código"], [/agente|Mensagem|Detalhe|O que/i, "Palavra-chave"],
];
const stmLbl = (a: string[]) => (!a.length ? "Todos" : a.length === 1 ? a[0]! : a.length + " selecionados");

type Kind =
  | { t: "act" }
  | { t: "money"; R: [string, string][] }
  | { t: "multi"; split: boolean; vals: string[] }
  | { t: "cat"; vals: string[] }
  | { t: "text"; ph: string };

function kindOf(label: string, vals0: string[], nBody: number, multiOk: boolean): Kind {
  if (!label) return { t: "act" };
  const vals = [...new Set(vals0.filter((v) => v && v !== "—"))];
  const cat = (ST_CAT.test(label) || (vals.length <= 6 && nBody >= 4 && vals.length <= nBody * 0.6)) && vals.length > 0 && vals.length <= 30 && !vals.every((v) => stNum(v) != null);
  const nums = vals0.filter((v) => v && v !== "—");
  const money = !cat && nums.length >= 2 && /Valor|Patrim|Total|Posição|Saldo|Custo|R\$/i.test(label + " " + (nums[0] || "")) && nums.every((v) => /R\$|US\$/.test(v));
  if (money) {
    const mx = Math.max(...nums.map((v) => stNum(v) ?? 0));
    const [t1, t2] = mx > 1e7 ? [1e6, 1e7] : mx > 1e6 ? [1e5, 1e6] : mx > 1e5 ? [1e4, 1e5] : [1e3, 1e4];
    const lb = (v: number) => (v >= 1e6 ? `R$ ${v / 1e6} mi` : `R$ ${v / 1e3} mil`);
    return { t: "money", R: [["0-" + t1, "Até " + lb(t1)], [t1 + "-" + t2, lb(t1) + " a " + lb(t2)], [t2 + "-1e15", "Acima de " + lb(t2)]] };
  }
  if (cat && multiOk && /^(Status|Assessoria|Institui)/i.test(label)) {
    const split = /^Institui/i.test(label);
    const mv = split ? [...new Set(vals.flatMap((v) => v.split(" · ").map((x) => x.trim())))] : vals.slice();
    return { t: "multi", split, vals: mv.sort((a, b) => a.localeCompare(b, "pt-BR")) };
  }
  if (cat) return { t: "cat", vals: vals.sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true })) };
  return { t: "text", ph: (PH.find(([re]) => re.test(label)) || [, "Pesquisar"])[1] };
}

export function SmartTable<R>(props: {
  stKey: string;
  cols: Col<R>[];
  rows: R[];
  rowKey: (r: R) => string;
  rowProps?: (r: R) => React.HTMLAttributes<HTMLTableRowElement>;
  /** Seleção múltipla nos filtros de Status/Assessoria/Instituições (só em Meus casos na V6). */
  multi?: boolean;
  className?: string;
}) {
  const { cols, rows } = props;
  const N = cols.length;
  const [, force] = useState(0);
  const st = STS.get(props.stKey) ?? { order: [...Array(N).keys()], sort: null, q: {} };
  if (!STS.has(props.stKey)) STS.set(props.stKey, st);
  const upd = (f: (s: St) => void) => {
    f(st);
    force((x) => x + 1);
  };

  const texts = rows.map((r) => cols.map((c) => c.text(r).replace(/\s+/g, " ").trim()));
  const kinds = cols.map((c, i) => kindOf(c.label, texts.map((t) => t[i]!), rows.length, !!props.multi));

  // filtro
  let idx = rows.map((_, k) => k).filter((k) =>
    Object.entries(st.q).every(([si, q]) => {
      const i = +si;
      if (!q || (Array.isArray(q) && !q.length)) return true;
      const v = texts[k]![i] ?? "";
      const kd = kinds[i]!;
      if (kd.t === "money" && typeof q === "string") {
        const [lo, hi] = q.split("-").map(Number) as [number, number];
        const n = stNum(v);
        return !(n == null || n < lo || n > hi);
      }
      if (Array.isArray(q)) {
        const parts = kd.t === "multi" && kd.split ? v.split(" · ").map((x) => x.trim()) : [v];
        return parts.some((x) => q.includes(x));
      }
      return kd.t === "cat" ? v === q : stNorm(v).includes(stNorm(q));
    }),
  );
  // ordenação
  if (st.sort) {
    const { i, d } = st.sort;
    const vals = idx.map((k) => texts[k]![i] ?? "");
    const num = vals.filter((v) => v && v !== "—").every((v) => stNum(v) != null);
    idx = idx
      .map((k, j) => [k, vals[j]!] as const)
      .sort((a, b) => {
        const ea = !a[1] || a[1] === "—", eb = !b[1] || b[1] === "—";
        if (ea !== eb) return ea ? 1 : -1;
        const c = num ? (stNum(a[1]) ?? 0) - (stNum(b[1]) ?? 0) : a[1].localeCompare(b[1], "pt-BR", { numeric: true, sensitivity: "base" });
        return (c || a[0] - b[0]) * d;
      })
      .map(([k]) => k);
  }
  const hasQ = Object.values(st.q).some((q) => (Array.isArray(q) ? q.length : q));

  // arrastar colunas
  const drag = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const move = (src: number, tgt: number, after: boolean) =>
    upd((s) => {
      if (src === tgt) return;
      s.order.splice(s.order.indexOf(src), 1);
      let k = s.order.indexOf(tgt);
      if (after) k++;
      s.order.splice(k, 0, src);
    });

  // menu de seleção múltipla
  const [openM, setOpenM] = useState<number | null>(null);
  const [mPos, setMPos] = useState<{ top: number; left: number; minWidth: number }>({ top: 0, left: 0, minWidth: 220 });
  const tblRef = useRef<HTMLTableElement>(null);
  useEffect(() => {
    if (openM == null) return;
    const close = (e: Event) => {
      const t = e.target as HTMLElement;
      if (t.closest && (t.closest(".stmp") || t.closest(".stmb"))) return;
      setOpenM(null);
    };
    const t0 = Date.now();
    const closeAny = () => setOpenM(null);
    // a rolagem que leva o botão até a tela (logo depois de abrir) não fecha o menu
    const onScroll = (e: Event) => { if (Date.now() - t0 > 300) close(e); };
    document.addEventListener("click", close);
    window.addEventListener("resize", closeAny);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("click", close);
      window.removeEventListener("resize", closeAny);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [openM]);

  const thFor = (i: number) => {
    const c = cols[i]!;
    const kd = kinds[i]!;
    const on = st.sort && st.sort.i === i;
    const q = st.q[i];
    const filt = Array.isArray(q) ? q.length > 0 : !!q;
    if (kd.t === "act") return <th key={i} data-oc={i} className="st-act">{c.head ?? c.label}</th>;
    const cls = ["st-th", on ? "st-sorted" : "", filt ? "st-filt" : "", over === i ? "st-over" : "", drag.current === i ? "st-drag" : ""].filter(Boolean).join(" ");
    let f: ReactNode;
    if (kd.t === "money")
      f = (
        <select className="stq" aria-label={`Filtrar ${c.label} por faixa`} value={(q as string) || ""} onChange={(e) => upd((s) => { s.q[i] = e.target.value; })}>
          <option value="">Todos</option>
          {kd.R.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      );
    else if (kd.t === "cat")
      f = (
        <select className="stq" aria-label={`Filtrar ${c.label}`} value={(q as string) || ""} onChange={(e) => upd((s) => { s.q[i] = e.target.value; })}>
          <option value="">Todos</option>
          {kd.vals.map((v) => <option key={v}>{v}</option>)}
        </select>
      );
    else if (kd.t === "multi") {
      const ca = Array.isArray(q) ? q : [];
      f = (
        <div className="stm">
          <button
            type="button"
            className="stq stmb"
            value={ca.length ? "1" : ""}
            aria-haspopup="true"
            aria-expanded={openM === i}
            aria-label={`Filtrar ${c.label}, permite mais de uma opção`}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setMPos({ top: r.bottom + 4, left: Math.min(r.left, innerWidth - 240), minWidth: Math.max(220, r.width) });
              setOpenM(openM === i ? null : i);
            }}
          >
            {stmLbl(ca)}
          </button>
          <div className="stmp" hidden={openM !== i} role="group" aria-label={c.label} style={mPos}>
            {kd.vals.map((v) => (
              <label key={v}>
                <input type="checkbox" value={v} checked={ca.includes(v)} onChange={(e) => upd((s) => { const cur = Array.isArray(s.q[i]) ? (s.q[i] as string[]) : []; s.q[i] = e.target.checked ? [...cur, v] : cur.filter((x) => x !== v); })} />
                <span>{v}</span>
              </label>
            ))}
            <button type="button" className="linkbtn" onClick={() => upd((s) => { s.q[i] = []; })}>Limpar seleção</button>
          </div>
        </div>
      );
    } else
      f = <input className="stq" value={(q as string) || ""} placeholder={kd.ph} aria-label={`Pesquisar em ${c.label}`} onChange={(e) => upd((s) => { s.q[i] = e.target.value; })} />;
    return (
      <th
        key={i}
        data-oc={i}
        data-lbl={c.label}
        className={(c.thClass ? c.thClass + " " : "") + cls}
        title={c.title}
        data-cat={kd.t === "cat" || kd.t === "multi" ? "1" : ""}
        aria-sort={on ? (st.sort!.d > 0 ? "ascending" : "descending") : "none"}
        onDragOver={(e) => { if (drag.current == null) return; e.preventDefault(); setOver(i); }}
        onDrop={(e) => {
          if (drag.current == null) return;
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          move(drag.current, i, e.clientX > r.left + r.width / 2);
          drag.current = null;
          setOver(null);
        }}
      >
        <div className="sth2">
          <span
            className="stg"
            draggable="true"
            tabIndex={0}
            role="button"
            data-st-g={i}
            aria-label={`Mover a coluna ${c.label} (setas para os lados)`}
            title="Arraste para mover a coluna"
            onDragStart={(e) => { drag.current = i; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "c"); } catch { /* */ } force((x) => x + 1); }}
            onDragEnd={() => { drag.current = null; setOver(null); }}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              const p = st.order.indexOf(i), np = p + (e.key === "ArrowLeft" ? -1 : 1);
              if (np < 0 || np >= st.order.length) return;
              upd((s) => { s.order.splice(p, 1); s.order.splice(np, 0, i); });
              requestAnimationFrame(() => tblRef.current?.querySelector<HTMLElement>(`[data-st-g="${i}"]`)?.focus());
            }}
          >
            ⠿
          </span>
          <button className="sts" aria-label={`Ordenar por ${c.label}`} onClick={() => upd((s) => { s.sort = !s.sort || s.sort.i !== i ? { i, d: 1 } : s.sort.d > 0 ? { i, d: -1 } : null; })}>
            {c.label}
            <span className="sta" aria-hidden="true">{on ? (st.sort!.d > 0 ? "↑" : "↓") : "↕"}</span>
          </button>
        </div>
        {f}
      </th>
    );
  };

  return (
    <table ref={tblRef} className={(props.className ?? "tbl") + " st-on"}>
      <thead>
        <tr>{st.order.map(thFor)}</tr>
      </thead>
      <tbody>
        {idx.map((k) => {
          const r = rows[k]!;
          return (
            <tr key={props.rowKey(r)} {...(props.rowProps?.(r) ?? {})}>
              {st.order.map((i) => (
                <td key={i} data-oc={i} className={cols[i]!.tdClass}>
                  {cols[i]!.render ? cols[i]!.render!(r) : texts[k]![i]}
                </td>
              ))}
            </tr>
          );
        })}
        {rows.length > 0 && idx.length === 0 && hasQ && (
          <tr className="st-empty">
            <td colSpan={N} className="empty">
              Nenhuma linha com esses filtros.{" "}
              <button className="linkbtn" onClick={() => upd((s) => { s.q = {}; })}>Limpar filtros</button>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}
