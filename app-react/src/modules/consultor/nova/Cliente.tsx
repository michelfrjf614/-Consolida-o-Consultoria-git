/* Novo caso · etapa 1: Cliente e tipo de pedido (V6_23). */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CLIENTS, ESTEIRAS } from "../data";
import { useConsultor } from "../ConsultorShell";
import { fmtMoney, norm } from "../logic";
import { EMAIL_AVISOS, mut, reiniciar, wiz } from "./estado";
import { NCLI, OF_COV, OF_INST, OF_SVG, OPS_OPT, XP_SVG } from "./dados";
import type { Filtro, Titular, Wiz } from "./tipos";

type Cliente = (typeof CLIENTS)[number] & { mail?: string; tel?: string; seg?: string; consultor?: string; cidade?: string; desde?: string };
const LISTA = CLIENTS as Cliente[];
const cliOf = (id: string | null) => (id ? LISTA.find((c) => c.id === id) : undefined);
const nc = (c: Cliente) => NCLI[c.id]!;
const H = ({ html, className }: { html: string; className?: string }) => <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;

/* ---------- regras do prospect novo ---------- */
const PREQ: [string, string][] = [["nome", "Nome do cliente"], ["doc", "CPF ou CNPJ"], ["cmail", "E-mail do cliente"], ["tel", "Telefone do cliente"], ["op", "Consultoria / Assessoria"], ["email", "E-mail para avisos"]];
export function pMissing(w: Wiz) {
  const c = w.cli as unknown as Record<string, string>;
  return PREQ.filter(([k]) => {
    const v = String(c[k] || "").trim();
    if (!v) return true;
    if (k === "doc") { const d = v.replace(/\D/g, ""); return !(d.length === 11 || d.length === 14); }
    if (k === "cmail" || k === "email") return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    if (k === "tel") return v.replace(/\D/g, "").length < 10;
    return false;
  });
}
/** Tipos de pedido indisponíveis: cliente da consultoria XP não abre Primeira consolidação; prospect só abre ela. */
export const typeOff = (w: Wiz) => (w.cf === "cx" ? [0, 1] : [0, 2, 3]);

/* ---------- pesquisa na base ---------- */
function searchClients(w: Wiz, q0: string): Cliente[] {
  let q = q0;
  const sel = cliOf(w.cliId);
  if (sel && q && [sel.nome, sel.doc, String(sel.cod)].includes(q.trim())) q = "";
  const qn = norm(q.trim()), qd = q.replace(/\D/g, "");
  const byDoc = qd.length >= 3 && qd.length === q.replace(/[\s.\-/]/g, "").length;
  const all = [...LISTA].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  let r: Cliente[];
  if (!qn) r = all;
  else if (!byDoc && qn.length < 2) r = all.filter((c) => norm(c.nome).startsWith(qn));
  else r = all.filter((c) => (byDoc ? c.doc.replace(/\D/g, "").includes(qd) || c.cod.includes(qd) : norm(c.nome + " " + (c.cidade || "") + " " + c.op).includes(qn)));
  return w.cf === "cx" ? r.filter((c) => nc(c).cx) : w.cf === "pro" ? r.filter((c) => !nc(c).cx) : r;
}
function hl(name: string, q: string): ReactNode {
  const chars = [...name], b = chars.map((ch) => norm(ch) || ch).join(""), qn = norm(q.trim());
  const i = qn.length >= 2 ? b.indexOf(qn) : -1;
  if (i < 0) return name;
  return <>{chars.slice(0, i).join("")}<mark>{chars.slice(i, i + qn.length).join("")}</mark>{chars.slice(i + qn.length).join("")}</>;
}
function hlDoc(doc: string, q: string): ReactNode {
  const qd = q.replace(/\D/g, "");
  if (qd.length < 3) return doc;
  const i = doc.replace(/\D/g, "").indexOf(qd);
  if (i < 0) return doc;
  const out: ReactNode[] = [];
  let n = 0, buf = "", inMark = false;
  const flush = (k: string) => { if (buf) out.push(inMark ? <mark key={k}>{buf}</mark> : buf); buf = ""; };
  [...doc].forEach((ch, j) => {
    const isD = /\d/.test(ch), inside = isD && n >= i && n < i + qd.length;
    if (inside !== inMark && (isD || !inMark)) { flush("m" + j); inMark = inside; }
    buf += ch;
    if (isD) n++;
  });
  flush("end");
  return out;
}

/* ---------- ações ---------- */
function pick(c: Cliente, toast: (t: string, s?: string) => void) {
  mut((w) => {
    w.cliId = c.id; w.cq = c.nome;
    Object.assign(w.cli, { nome: c.nome, doc: c.doc, cod: c.cod, op: c.op, email: c.email, cmail: c.mail || "", tel: c.tel || "" });
    defaults(w, c);
  });
  toast("Cliente XP carregado", `${c.nome} · código ${c.cod}`);
}
function defaults(w: Wiz, c: Cliente) {
  if (w.cli.defFor === c.id) return;
  w.cli.defFor = c.id;
  w.cli.acctOff = {};
  nc(c).accts.forEach((a) => { if (a.off) w.cli.acctOff[a.code] = true; });
  w.cli.ofOn = {};
  w.cli.titF = null;
}

const TIPOS_TEAMS = ["Sim, no meu chat", "Sim, no canal da operação", "Não"];
const CHK = <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.2 6.3l2.4 2.4 5.2-5.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export function Cliente({ w }: { w: Wiz }) {
  const { toast } = useConsultor();
  const [lista, setLista] = useState(false);
  const [cIdx, setCIdx] = useState(-1);
  const [lnk, setLnk] = useState<string | null>(null);
  const [ofcov, setOfcov] = useState(false);
  const qRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const sel = cliOf(w.cliId);
  const isNew = w.cf === "new";
  const res = lista ? searchClients(w, w.cq) : [];
  const OFF = typeOff(w);
  if (OFF.includes(w.type)) w.type = [0, 1, 2, 3].find((i) => !OFF.includes(i))!;

  useEffect(() => {
    const fora = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest(".csearch")) setLista(false); };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  const setCli = (k: string, v: string) => mut((x) => { (x.cli as unknown as Record<string, string>)[k] = v; x.bad = x.bad.filter((b) => b !== k); });
  const filtrar = (f: Filtro) => {
    if (f === "new") {
      mut((x) => { x.cf = "new"; x.cliId = null; Object.assign(x.cli, { nome: "", doc: "", cod: "", cmail: "", tel: "", prospect: true }); x.pTried = false; x.bad = []; });
      setLista(false);
      setTimeout(() => document.getElementById("f-nome")?.focus(), 30);
      return;
    }
    mut((x) => { if (x.cf === "new") x.cli.prospect = false; x.cf = f; });
    setCIdx(-1);
    setTimeout(() => { qRef.current?.focus(); setLista(true); }, 0);
  };
  const limpar = () => {
    mut((x) => { x.cliId = null; x.cq = ""; Object.assign(x.cli, { nome: "", doc: "", cod: "", op: OPS_OPT[0], email: EMAIL_AVISOS, cmail: "", tel: "" }); });
    setTimeout(() => { qRef.current?.focus(); setLista(true); }, 0);
  };
  const escolher = (c: Cliente) => { pick(c, toast); setLista(false); setCIdx(-1); };

  const lbl = (k: string, l: string) => (
    <label htmlFor={"f-" + k}>{l}{isNew && PREQ.some((p) => p[0] === k) && <> <span className="req" aria-hidden="true">*</span></>}</label>
  );
  const req = (k: string) => (isNew && PREQ.some((p) => p[0] === k) ? { required: true, "aria-required": true as const } : {});
  const bad = (k: string) => (isNew && w.pTried && w.bad.includes(k) ? { "aria-invalid": true as const, className: "pbad" } : {});
  const fld = (k: "nome" | "doc" | "cod" | "cmail" | "tel" | "email", l: string, h?: string) => (
    <div className="field">
      {lbl(k, l)}
      <input id={"f-" + k} value={w.cli[k]} onChange={(e) => setCli(k, e.target.value)} {...req(k)} {...bad(k)}
        {...(k === "cod" && isNew ? { disabled: true, placeholder: "Não se aplica a prospect" } : {})} />
      {h && <small>{h}</small>}
    </div>
  );

  const ctag = (cx: boolean, txt: string) => <span className={"ctag " + (cx ? "cx" : "pro")}><span className={"cdot " + (cx ? "cx" : "pro")} aria-hidden="true" />{txt}</span>;
  const chips: [Filtro, string][] = [["all", "Todos"], ["cx", "Consultoria XP"], ["pro", "Prospect da consultoria XP"], ["new", "Prospect"]];
  const isCx = w.cf === "cx";

  return (
    <>
      <section className="panel">
        <h2>Quem é o cliente</h2>
        <p className="sub">Pesquise na base XP para preencher tudo de uma vez. O restante a plataforma lê dos documentos.</p>
        <div className="field" style={{ marginTop: 18 }}>
          <label htmlFor="clientq" hidden={isNew}>Pesquisar cliente XP ou prospect</label>
          <div className="cfilt" role="group" aria-label="Filtrar clientes">
            <span className="muted">Mostrar</span>
            <div className="chips">
              {chips.map(([k, l]) => (
                <button key={k} className={"chip " + (w.cf === k ? "on" : "")} data-f={k} aria-pressed={w.cf === k} onClick={() => filtrar(k)}>
                  {k !== "all" && <span className={"cdot " + k} aria-hidden="true" />}{l}
                </button>
              ))}
            </div>
          </div>
          {isNew && <div className="pnote" role="note"><b>Novo prospect</b> Sem pesquisa na base: preencha todos os dados do cliente abaixo. Eles são obrigatórios para seguir.</div>}
          <div className="csearch" hidden={isNew}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            <input id="clientq" ref={qRef} role="combobox" aria-autocomplete="list" aria-expanded={lista} aria-controls="clist" aria-activedescendant={cIdx >= 0 ? "copt" + cIdx : ""}
              placeholder={`Digite CPF, CNPJ, código XP ou nome · ${LISTA.length} clientes na base`} value={w.cq} autoComplete="off"
              onFocus={(e) => { setLista(true); if (sel && e.target.value.trim() === sel.nome) setTimeout(() => e.target.select(), 0); }}
              onChange={(e) => { const v = e.target.value; mut((x) => { x.cq = v; }); setCIdx(-1); setLista(true); }}
              onKeyDown={(e) => {
                const r = searchClients(w, w.cq);
                if (e.key === "ArrowDown" && r.length) { e.preventDefault(); setLista(true); setCIdx((i) => (i + 1) % r.length); }
                else if (e.key === "ArrowUp" && r.length) { e.preventDefault(); setLista(true); setCIdx((i) => (i - 1 + r.length) % r.length); }
                else if (e.key === "Enter") { e.preventDefault(); const p = cIdx >= 0 ? r[cIdx] : r.length === 1 ? r[0] : undefined; if (p) escolher(p); }
                else if (e.key === "Escape") setLista(false);
              }} />
            <div className="clist" id="clist" role="listbox" aria-label="Clientes encontrados" hidden={!lista} ref={boxRef}>
              {lista && <div className="clhd">{res.length} cliente(s) · {w.cf === "cx" ? "só consultoria XP" : w.cf === "pro" ? "só prospects" : "consultoria XP e prospects"}</div>}
              {lista && (res.length ? res.map((c, i) => {
                const x = nc(c);
                return (
                  <button key={c.id} type="button" role="option" id={"copt" + i} className={i === cIdx ? "act" : ""} aria-selected={i === cIdx} data-id={c.id}
                    aria-label={`${c.nome}, ${x.cx ? "cliente da consultoria XP" : "prospect"}`} onMouseDown={(e) => e.preventDefault()} onClick={() => escolher(c)}>
                    <div>
                      <b><span className={"cdot " + (x.cx ? "cx" : "pro")} aria-hidden="true" />{hl(c.nome, w.cq)}</b>
                      <small>{x.multi ? `${c.tipo === "PF" ? "CPF" : "CNPJ"} ${c.doc} · Contas ${x.accts.map((a) => a.code).join(" · ")}` : <>{c.tipo === "PF" ? "CPF" : "CNPJ"} {hlDoc(c.doc, w.cq)} · código XP {c.cod}</>}</small>
                    </div>
                    <span className={"ctag " + (x.cx ? "cx" : "pro")}>{x.cx ? "Consultoria XP" : "Prospect"}</span>
                    <span className="badge b-gray">{c.op.replace(" (B2B)", "")}</span>
                  </button>
                );
              }) : <div className="none">Nenhum cliente XP com “{w.cq}”. Confira o documento ou preencha os campos abaixo manualmente.</div>)}
            </div>
          </div>
          <small hidden={isNew}>{sel ? "Cliente carregado da base XP. Os campos abaixo continuam editáveis." : "Aceita CPF ou CNPJ com ou sem pontuação, ou parte do nome. Não encontrou? Preencha os campos abaixo."}</small>
        </div>
        {sel && !isNew && (
          <div className="ccard">
            <div className="top2">
              <div>
                <h3>{sel.nome}</h3>
                <p className="sub">
                  <span className={"ctag " + (nc(sel).cx ? "cx" : "pro")}><span className={"cdot " + (nc(sel).cx ? "cx" : "pro")} aria-hidden="true" />{nc(sel).cx ? "Cliente da consultoria XP" : "Prospect · ainda não é da consultoria"}</span>{" "}
                  Cliente XP · {sel.tipo === "PF" ? "Pessoa física" : "Pessoa jurídica"} · {sel.seg}
                </p>
              </div>
              <button className="btn sm" onClick={limpar}>Trocar cliente</button>
            </div>
            <dl className="cdl">
              <div><dt>{sel.tipo === "PF" ? "CPF" : "CNPJ"}</dt><dd>{sel.doc}</dd></div>
              <div><dt>Código XP</dt><dd>{sel.cod}</dd></div>
              <div><dt>E-mail do cliente</dt><dd>{sel.mail || ""}</dd></div>
              <div><dt>Telefone</dt><dd>{sel.tel || ""}</dd></div>
              <div><dt>Consultoria / Assessoria</dt><dd>{sel.op}</dd></div>
              <div><dt>Consultor responsável</dt><dd>{sel.consultor}</dd></div>
              <div><dt>E-mail para avisos</dt><dd>{sel.email}</dd></div>
              <div><dt>Cidade · cliente desde</dt><dd>{sel.cidade} · {sel.desde}</dd></div>
            </dl>
          </div>
        )}
        {sel && !isNew && <Contas c={sel} w={w} lnk={lnk} setLnk={setLnk} ofcov={ofcov} setOfcov={setOfcov} />}
        <div className="form">
          {fld("nome", "Nome do cliente")}
          {fld("doc", "CPF ou CNPJ", "Usado para conferir a titularidade dos extratos.")}
          {fld("cod", "Código XP")}
          {fld("cmail", "E-mail do cliente")}
          {fld("tel", "Telefone do cliente")}
          <div className="field">
            {lbl("op", "Consultoria / Assessoria")}
            <select id="f-op" value={w.cli.op} onChange={(e) => setCli("op", e.target.value)} {...req("op")}>{OPS_OPT.map((o) => <option key={o}>{o}</option>)}</select>
          </div>
          {fld("email", "E-mail para avisos")}
          <div className="field">
            <label htmlFor="f-teams">Também avisar no Teams</label>
            <select id="f-teams" value={w.cli.teams} onChange={(e) => setCli("teams", e.target.value)}>{TIPOS_TEAMS.map((o) => <option key={o}>{o}</option>)}</select>
          </div>
          <div className="field full">
            <div className="lblrow"><label htmlFor="f-entrevista">Entrevista com o cliente</label></div>
            <textarea id="f-entrevista" rows={8} value={w.cli.entrevista} onChange={(e) => setCli("entrevista", e.target.value)}
              placeholder="Objetivo da consolidação, instituições que o cliente citou, contas no exterior, bens fora do mercado financeiro, prazos e preferências." />
            <small>Segue junto com o caso: o owner e o time de consolidação recebem este registro, e ele fica visível no Caso 360.</small>
          </div>
        </div>
      </section>
      <section className="panel mt">
        <h2>Que tipo de pedido é este</h2>
        <p className="sub">
          {ctag(isCx, isCx ? "Cliente da consultoria XP" : w.cf === "pro" ? "Prospect da consultoria XP" : "Prospect")}{" "}
          {isCx ? "Disponíveis: Atualização de ciclo e Correção ou incidente." : "Disponível: Primeira consolidação."} Define a esteira, o prazo e quem cuida do caso.
        </p>
        <div className="types">
          {ESTEIRAS.map((e, i) => {
            if (i === 0) return null; // sem Diagnóstico no Novo caso
            const off = OFF.includes(i);
            return off ? (
              <button key={i} className="opt off" disabled aria-disabled="true" title={isCx ? "Cliente já é da consultoria XP: use Atualização de ciclo ou Correção ou incidente." : "Prospect: somente Primeira consolidação."}>
                <span className="soon">{isCx ? "Só para prospect" : "Só para consultoria XP"}</span><b>{e.short || e.n}</b><small>{e.d} · {e.slaTxt}</small>
              </button>
            ) : (
              <button key={i} className={"opt " + (w.type === i ? "on" : "")} data-type={i} aria-pressed={w.type === i} onClick={() => mut((x) => { x.type = i; })}>
                <b>{e.short || e.n}</b><small>{e.d} · {e.slaTxt}</small>
              </button>
            );
          })}
        </div>
        <div className="form">
          <div className="field full"><label htmlFor="f-nota">Algo que o time precisa saber</label><textarea id="f-nota" value={w.nota} onChange={(e) => { const v = e.target.value; mut((x) => { x.nota = v; }); }} /></div>
        </div>
        <ClienteRodape />
      </section>
    </>
  );
}

/** Valida e segue (igual ao "Continuar" da V6). Devolve false se faltar algo. */
export function validarCliente(toast: (t: string, s?: string) => void): boolean {
  const w = wiz();
  if (w.cf === "new") {
    const m = pMissing(w);
    if (m.length) {
      mut((x) => { x.pTried = true; x.bad = m.map((p) => p[0]); });
      toast("Complete os dados do prospect", `Faltam ou estão inválidos: ${m.map((p) => p[1]).join(", ")}.`);
      setTimeout(() => document.getElementById("f-" + m[0]![0])?.focus(), 40);
      return false;
    }
  }
  if (!w.cli.nome.trim()) { toast("Escolha o cliente", "Pesquise na base XP ou preencha o nome manualmente."); return false; }
  return true;
}

function ClienteRodape() {
  const { toast, go } = useConsultor();
  return (
    <div className="wfoot">
      <button className="btn" onClick={() => { reiniciar(); go("inicio"); }}>Cancelar</button>
      <button className="btn pri" onClick={() => { if (validarCliente(toast)) mut((x) => { x.step = 3.5; }); window.scrollTo(0, 0); }}>Continuar</button>
    </div>
  );
}

/* ---------- contas XP × Open Finance por titular ---------- */
function Contas({ c, w, lnk, setLnk, ofcov, setOfcov }: { c: Cliente; w: Wiz; lnk: string | null; setLnk: (v: string | null) => void; ofcov: boolean; setOfcov: (v: boolean) => void }) {
  const x = nc(c), T = x.tits, A = x.accts, C = x.conns;
  if (w.cli.defFor !== c.id) defaults(w, c);
  const off = w.cli.acctOff, on = w.cli.ofOn, F = w.cli.titF;
  const tit = (id: string) => T.find((t) => t.id === id) || T[0]!;
  const xs = A.filter((a) => !off[a.code]), os = C.filter((k) => on[k.key]);
  const tot = xs.reduce((s, a) => s + a.val, 0) + os.reduce((s, k) => s + k.val, 0);
  const nCPF = T.filter((t) => t.tipo === "CPF").length, nCNPJ = T.length - nCPF;
  const vis = (o: { tit: string }) => !F || o.tit === F;
  const hov = (id: string) => ({ onMouseEnter: () => setLnk(id), onMouseLeave: () => setLnk(null) });
  const titChip = (t: Titular) => <span className={"tchip sm" + (lnk === t.id ? " lnk" : "")} data-tit={t.id}><i>{t.tipo}</i>{t.nome} · {t.doc}</span>;
  const tog = (f: () => void) => ({ onClick: f, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); f(); } } });
  return (
    <>
      <div className="accts v2">
        <div className="ach2">
          <div><b>Contas XP e Open Finance para incluir na consolidação</b><small>{xs.length} de {A.length} conta(s) XP · {os.length} de {C.length} conexão(ões) Open Finance selecionada(s)</small></div>
          <div className="acttl"><b>{fmtMoney(tot)}</b><small>patrimônio total selecionado</small></div>
        </div>
        <div className="titbox">
          <div className="tith">
            {x.kind && <span className="gk">{x.kind}</span>}<span>{T.length} titular(es): {nCPF} CPF · {nCNPJ} CNPJ</span>
            {F && <button className="linkbtn" onClick={() => mut((y) => { y.cli.titF = null; })}>Mostrar todos</button>}
          </div>
          <div className="titl">
            {T.map((t) => (
              <button key={t.id} className={"tchip big " + (F === t.id ? "on" : "") + (lnk === t.id ? " lnk" : "")} data-tit={t.id} aria-pressed={F === t.id} {...hov(t.id)}
                onClick={() => mut((y) => { y.cli.titF = y.cli.titF === t.id ? null : t.id; })}>
                <i>{t.tipo}</i>{t.nome} · {t.doc}{t.rel !== "Cliente" && <em>{t.rel}</em>}
              </button>
            ))}
          </div>
          <p>Clique em um titular para ver só as contas dele. Passe o mouse ou clique em uma conta para destacar as contas ligadas ao mesmo CPF/CNPJ.</p>
        </div>
        <div className="acobs"><span className="obi">?</span><span><b>Observação:</b> Todas as contas selecionadas serão incluídas no único portfólio do Gorila.</span></div>
        <fieldset className="acfs">
          <legend>Contas XP</legend>
          {A.filter(vis).length ? A.filter(vis).map((a) => {
            const s = !off[a.code], t = tit(a.tit);
            return (
              <div key={a.code} className={"acx " + (s ? "on" : "") + (lnk === a.tit ? " lnk" : "")} data-code={a.code} data-tit={a.tit} role="checkbox" aria-checked={s} tabIndex={0} {...hov(a.tit)}
                {...tog(() => mut((y) => { y.cli.acctOff[a.code] = !y.cli.acctOff[a.code]; }))}>
                <span className="acbox">{s ? CHK : null}</span><H className="xpb2" html={XP_SVG} />
                <span className="acm">
                  <b className="acc">XP-{a.code}</b>
                  {a.ctr ? <span className="acctr">Contrato consultoria XP nº {a.ctr}</span> : <span className="acctr no">Sem contrato de consultoria XP</span>}
                  {titChip(t)}
                  <small>{a.tp} · {a.n} ativo{a.n > 1 ? "s" : ""}</small>
                </span>
                <span className="acv"><b>{fmtMoney(a.val)}</b><small>posição de hoje</small></span>
              </div>
            );
          }) : <p className="acempty">Nenhuma conta XP para este titular.</p>}
        </fieldset>
        <fieldset className="acfs">
          <legend>Contas Open Finance</legend>
          {C.filter(vis).length ? C.filter(vis).map((k) => {
            const s = !!on[k.key], t = tit(k.tit), same = A.filter((a) => a.tit === k.tit).map((a) => "XP-" + a.code);
            return (
              <div key={k.key} className={"acx of " + (s ? "on" : "") + (lnk === k.tit ? " lnk" : "")} data-key={k.key} data-tit={k.tit} role="checkbox" aria-checked={s} tabIndex={0} {...hov(k.tit)}
                {...tog(() => mut((y) => { y.cli.ofOn[k.key] = !y.cli.ofOn[k.key]; }))}>
                <span className="acbox">{s ? CHK : null}</span><H className="ofi" html={OF_INST[k.k]?.ic ?? ""} />
                <span className="acm">
                  <b className="acc">{OF_INST[k.k]?.n ?? k.k}</b>
                  {titChip(t)}
                  <small>Open Finance · {k.n} ativo(s){same.length ? " · mesmo titular de " + same.join(", ") : " · titular sem conta XP"}</small>
                </span>
                <span className="acv"><b>{fmtMoney(k.val)}</b><small className="posd1"><b>posição do dia anterior</b> (diferente da informada)</small></span>
              </div>
            );
          }) : <p className="acempty">Nenhum consentimento de Open Finance ativo para este titular.</p>}
        </fieldset>
        <details className="ofcov" open={ofcov} onToggle={(e) => setOfcov((e.target as HTMLDetailsElement).open)}>
          <summary className="ofcov-h"><span className="ofar" aria-hidden="true">▸</span><H className="ofleg-ic" html={OF_SVG} /><b>O que o Open Finance cobre hoje</b><span className="muted">Classes cobertas e não cobertas, em ordem alfabética.</span></summary>
          <div className="tscroll">
            <table className="ofcov-t">
              <thead><tr><th>Classe de ativo</th><th>Exemplos</th><th className="ofc-st">Cobertura</th></tr></thead>
              <tbody>{OF_COV.map(([cl, ex, ok]) => <tr key={cl} className={ok ? "" : "nc"}><td><b>{cl}</b></td><td>{ex}</td><td className="ofc-st">{ok ? <span className="ofc ok">✓ Coberta</span> : <span className="ofc no">Ainda não coberta</span>}</td></tr>)}</tbody>
            </table>
          </div>
          <p className="ofcov-n">Os produtos marcados como “Ainda não coberta” não chegam pelo Open Finance: envie o extrato de cada um no lote de arquivos.</p>
        </details>
        <div className="acnotes">
          <p className="acnote">As posições das contas XP marcadas entram na conferência de ativos já conferidas. Elas não podem ser editadas.</p>
          <p className="acnote">As contas Open Finance marcadas têm os dados importados pelo consentimento e entram destacadas na conferência de ativos.</p>
        </div>
      </div>
    </>
  );
}
