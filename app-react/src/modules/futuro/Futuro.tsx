import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { ASSETS, CHK, CLS, FLOW, GAP, IFS, SRC, STAGES, TOTAL, stageDetail, type SrcKey, type StageKey } from "./data";
import "./futuro.css";

/* Conversão do módulo "Consolidador do Futuro" da V6_23 para React (mesmo layout, textos e comportamento). */

const M = (v: number) => "R$ " + Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtM = (v: number) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const parseM = (s: string) => {
  let t = String(s).replace(/[^\d.,-]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  return parseFloat(t) || 0;
};
const near = (a: number, b: number) => Math.abs(a - b) < 0.005;

const SrcBadge = ({ k }: { k: SrcKey }) => (
  <span className="src">
    <span className="srcd" style={{ background: SRC[k].c }}>{SRC[k].k}</span>
    {SRC[k].n}
  </span>
);
const InstBadge = ({ ini, c }: { ini: string; c: string }) => (
  <span className="srcd" style={{ background: c, width: 22, height: 22, fontSize: 9 }}>{ini}</span>
);
/** Texto do histórico com destaque nas fontes (<k>…</k> no dado original). */
const Hl = ({ t }: { t: string }) => (
  <>
    {t.split(/<k>(.*?)<\/k>/).map((p, i) => (i % 2 ? <span key={i} className="k">{p}</span> : <Fragment key={i}>{p}</Fragment>))}
  </>
);
const Ok = ({ ok, children }: { ok: boolean; children: ReactNode }) => <span className={`pill ${ok ? "p-green" : "p-amber"}`}>{children}</span>;

/* ================= Pilares 1 e 2 ================= */
function Pilares12() {
  const [assetId, setAssetId] = useState(ASSETS[0]!.id);
  const [stage, setStage] = useState<StageKey>("enr");
  const a = ASSETS.find((x) => x.id === assetId)!;
  const [titulo, desc, rows] = stageDetail(a, stage);
  return (
    <>
      <section className="sec" id="p1">
        <div className="sh">
          <span className="bn" style={{ background: "var(--blue)" }}>1</span>
          <div>
            <h2>Dados históricos e rastreabilidade</h2>
            <p>
              Data lineage ponta a ponta: para cada <b>ativo × instituição financeira</b>, toda a jornada fica registrada como histórico incremental (append-only). Anos depois, dá para reconstruir o que foi recebido, lido pela IA, enriquecido, ajustado pelo consolidador, enviado à Gorila e persistido no Lake — com data, autor e valor antes/depois.
            </p>
          </div>
        </div>
        <div className="card">
          <div className="rowtools">
            <label htmlFor="assetSel">Ativo × instituição</label>
            <select id="assetSel" value={assetId} onChange={(e) => { setAssetId(e.target.value); setStage("enr"); }}>
              {ASSETS.map((x) => <option key={x.id} value={x.id}>{x.nome} · {x.inst}</option>)}
            </select>
            <span className="pill p-gray">{a.cls} · {a.valor}</span>
            <span style={{ flex: 1 }} />
            <span className="sm mut">Clique numa etapa da linha do tempo para ver o detalhe</span>
          </div>
          <div className="lineage">
            {STAGES.map((st) => {
              const vv = st.k === "arq" ? a.hist[0]![0] : st.k === "gor" || st.k === "lake" ? a.valor : st.k === "enr" ? `${a.fields.filter((f) => f[1] === "enr").length} campos` : "";
              return (
                <div key={st.k} className={"lstage" + (st.k === stage ? " on" : "")}>
                  <button className="lbtn" onClick={() => setStage(st.k)}>
                    <div className="ldot" style={{ background: st.c }}>{st.ic}</div>
                    <div className="tt">{st.t}</div>
                    <div className="st">{st.badge ? SRC[st.badge].n : "etapa interna"}</div>
                    {vv && <div className="vv">{vv}</div>}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="ldetail">
            <h4>
              {titulo} <span className={`pill ${stage === "enr" ? "p-teal" : "p-blue"}`} style={{ marginLeft: 6 }}>etapa {STAGES.findIndex((s) => s.k === stage) + 1}/6</span>
            </h4>
            <p className="mut sm" style={{ margin: "0 0 12px" }}>{desc}</p>
            <dl>{rows.map((r) => <div key={r[0]}><dt>{r[0]}</dt><dd>{r[1]}</dd></div>)}</dl>
          </div>
        </div>
        <div className="grid g2" style={{ marginTop: 16 }}>
          <div className="card">
            <h3>Histórico do ativo <span className="mut sm">· {a.nome}</span></h3>
            <p className="mut sm" style={{ margin: "0 0 12px" }}>Linha do tempo append-only — cada atualização é um novo evento, nada é sobrescrito.</p>
            <ul className="hlog">
              {a.hist.map((h, i) => (
                <li key={i} className={h[2] ? "app" : ""}>
                  <span className="d" />
                  <div className="dt">{h[0]}{h[2] ? <> · <span style={{ color: "var(--green)" }}>append</span></> : " · origem"}</div>
                  <div className="tx"><Hl t={h[1]} /></div>
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <h3>Por que importa</h3>
            <p className="sm" style={{ margin: "0 0 10px" }}>Hoje a edição 2.4 já <b>mostra</b> o pareamento PDF × Open Finance e a diferença de valores — mas não <b>guarda</b> essa trilha. A proposta é persistir cada passo como evento imutável.</p>
            <div className="note">Pergunta que passa a ter resposta: <b>“por que este ativo está com este valor hoje?”</b> — e a resposta vem com data, fonte e autor de cada mudança, mesmo 3 anos depois.</div>
            <div className="note gr">A trilha alimenta o <b>Lake</b> e, dele, os dashboards de KPIs/OKRs (correções manuais, % vindo de enriquecimento, tempo por etapa).</div>
          </div>
        </div>
      </section>

      <section className="sec" id="p2">
        <div className="sh">
          <span className="bn" style={{ background: "var(--teal)" }}>2</span>
          <div>
            <h2>Garantia de disponibilidade de dados</h2>
            <p>Nenhum campo essencial fica em branco. O motor de <b>enriquecimento no Jarvis Studios</b> preenche lacunas a partir de fontes externas (Open Finance, B3, CVM, Com Dinheiro, Google) — e registra, campo a campo, <b>de onde</b> veio cada informação e <b>quando</b>, alimentando a linhagem do Pilar 1.</p>
          </div>
        </div>
        <div className="grid g2">
          <div className="card">
            <div className="rowtools" style={{ justifyContent: "space-between" }}>
              <h3 style={{ margin: 0 }}>Disponibilidade por campo <span className="mut sm">· {a.nome}</span></h3>
              <span className="pill p-teal">Motor: Jarvis Studios</span>
            </div>
            <table className="avtable">
              <thead><tr><th>Campo</th><th>Status</th><th>Origem</th></tr></thead>
              <tbody>
                {a.fields.map((f) => (
                  <tr key={f[0]}>
                    <td>{f[0]}</td>
                    <td>{f[1] === "ok" ? <span className="pill p-green">Disponível</span> : f[1] === "enr" ? <span className="pill p-blue">Enriquecido</span> : <span className="pill p-amber">Pendente</span>}</td>
                    <td>{f[2] ? <SrcBadge k={f[2]} /> : <span className="mut sm">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <h3 style={{ margin: "0 0 12px" }}>Índice de disponibilidade</h3>
              <div className="gauge">
                <div className="ring" style={{ "--p": a.av } as CSSProperties}>
                  <i><b>{a.av}%</b><span>campos<br />disponíveis</span></i>
                </div>
                <div className="sm">
                  <div style={{ marginBottom: 8 }}><span className="pill p-green">Disponível</span> veio direto do arquivo/leitura</div>
                  <div style={{ marginBottom: 8 }}><span className="pill p-blue">Enriquecido</span> preenchido pelo Jarvis via fonte externa</div>
                  <div><span className="pill p-amber">Pendente</span> ainda sem fonte confiável</div>
                </div>
              </div>
            </div>
            <div className="note gr" style={{ margin: 0 }}>Cada enriquecimento é <b>auditável</b>: aparece como etapa “Enriquecimento” na linhagem (Pilar 1), com a fonte e o horário — disponibilidade nunca vira “caixa-preta”.</div>
          </div>
        </div>
      </section>
    </>
  );
}

/* ================= Pilar 3 · confirmação em 3 pontos ================= */
interface ConfRow { cp: number; cq: number; sp: number; sq: number }
const confInit = (): ConfRow[] => IFS.map((r) => ({ cp: r.patr, cq: r.qtd, sp: r.patr, sq: r.qtd }));

function Confirmacao() {
  const [conf, setConf] = useState<ConfRow[]>(confInit);
  const [gen, setGen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const S = (f: keyof ConfRow) => conf.reduce((s, c) => s + c[f], 0);
  const tp = IFS.reduce((s, r) => s + r.patr, 0);
  const tq = IFS.reduce((s, r) => s + r.qtd, 0);
  const rowOk = (i: number) => {
    const t = IFS[i]!, c = conf[i]!;
    let ok = near(c.cp, c.sp) && c.cq === c.sq;
    if (gen) ok = ok && near(c.cp, t.patr) && c.cq === t.qtd;
    return ok;
  };
  let totOk = near(S("cp"), S("sp")) && S("cq") === S("sq");
  if (gen) totOk = totOk && near(S("cp"), tp) && near(S("sp"), tp) && S("cq") === tq && S("sq") === tq;
  const set = (i: number, f: keyof ConfRow, v: number) => setConf((cs) => cs.map((c, j) => (j === i ? { ...c, [f]: v } : c)));
  const money = (i: number, f: "cp" | "sp") => {
    const key = `${i}${f}`;
    return (
      <input
        value={draft[key] ?? fmtM(conf[i]![f])}
        onChange={(e) => { setDraft((d) => ({ ...d, [key]: e.target.value })); set(i, f, parseM(e.target.value)); }}
        onBlur={() => setDraft((d) => { const n = { ...d }; delete n[key]; return n; })}
        aria-label={`${f === "cp" ? "Consultor" : "Consolidador"} patrimônio ${IFS[i]!.doc}`}
      />
    );
  };
  const qty = (i: number, f: "cq" | "sq") => (
    <input className="qty" type="number" min={0} value={conf[i]![f]} onChange={(e) => set(i, f, parseInt(e.target.value || "0", 10) || 0)} aria-label={`${f === "cq" ? "Consultor" : "Consolidador"} ativos ${IFS[i]!.doc}`} />
  );
  const eq = near(S("cp"), S("sp")) && S("cq") === S("sq");
  return (
    <div className="card" style={{ marginTop: 16 }}>
      <h3>1 · Confirmação de patrimônio e nº de ativos — 3 pontos de conferência</h3>
      <p className="mut sm" style={{ margin: "0 0 12px" }}>Ao inserir os PDFs, o sistema conta os <b>ativos reconhecidos</b> e o <b>patrimônio</b> por instituição. O <b>consultor</b> valida/corrige esses dois números; o <b>consolidador</b> puxa do consultor ou imputa de novo e refaz a conta; depois da Gorila, o <b>relatório gerado</b> é comparado com o que foi informado. Os campos são editáveis — altere para ver a conferência reagir.</p>
      <div style={{ overflowX: "auto" }}>
        <table className="ctable">
          <thead>
            <tr className="grp"><th className="inst" rowSpan={2}>Instituição</th><th colSpan={2}>Consultor</th><th colSpan={2} className="grpc">Consolidador</th><th colSpan={2} className="grpc">Relatório gerado</th><th rowSpan={2}>Status</th></tr>
            <tr><th>Patrim. (R$)</th><th>Ativos</th><th className="grpc">Patrim. (R$)</th><th>Ativos</th><th className="grpc">Patrim. (R$)</th><th>Ativos</th></tr>
          </thead>
          <tbody>
            {IFS.map((t, i) => {
              const ok = rowOk(i);
              return (
                <tr key={t.k} className={ok ? "" : "bad"}>
                  <td className="inst"><span className="inst"><InstBadge ini={t.ini} c={t.c} />{t.doc}</span></td>
                  <td>{money(i, "cp")}</td><td>{qty(i, "cq")}</td>
                  <td className="grpc">{money(i, "sp")}</td><td>{qty(i, "sq")}</td>
                  {gen ? <><td className="ro grpc">{fmtM(t.patr)}</td><td className="ro">{t.qtd}</td></> : <><td className="ro grpc">—</td><td className="ro">—</td></>}
                  <td><Ok ok={ok}>{ok ? "✓ confere" : "⚠ diverge"}</Ok></td>
                </tr>
              );
            })}
            <tr className={"tot" + (totOk ? "" : " bad")}>
              <td className="inst">TOTAL (somatório das IFs)</td><td>{fmtM(S("cp"))}</td><td>{S("cq")}</td><td className="grpc">{fmtM(S("sp"))}</td><td>{S("sq")}</td>
              {gen ? <><td className="grpc">{fmtM(tp)}</td><td>{tq}</td></> : <><td className="grpc">—</td><td>—</td></>}
              <td><Ok ok={totOk}>{totOk ? "✓" : "⚠"}</Ok></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="rowtools" style={{ margin: "14px 0 0" }}>
        <button className="btn sm" onClick={() => { setConf((cs) => cs.map((c) => ({ ...c, sp: c.cp, sq: c.cq }))); setDraft({}); }}>⬇ Puxar do consultor → consolidador</button>
        <button className="btn pri sm" onClick={() => setGen(true)}>Gerar relatório (pós-Gorila) e comparar</button>
        <span style={{ flex: 1 }} />
        <button className="btn warn sm" onClick={() => { setConf((cs) => cs.map((c, j) => (j === 1 ? { ...c, cp: 101248.3, cq: 7 } : c))); setDraft({}); }}>Simular erro de imputação</button>
        <button className="btn sm" onClick={() => { setConf(confInit()); setGen(false); setDraft({}); }}>Restaurar</button>
      </div>
      {!gen ? (
        <div className={"summ " + (eq ? "wait" : "bad")}>
          <div><b>Consultor:</b> R$ {fmtM(S("cp"))} · {S("cq")} ativos</div>
          <div><b>Consolidador:</b> R$ {fmtM(S("sp"))} · {S("sq")} ativos</div>
          <div>{eq ? <>Consultor e consolidador batem — <b>aguardando relatório pós-Gorila</b>.</> : <><b>⚠ Consultor e consolidador divergem</b> — resolva antes de enviar à Gorila.</>}</div>
        </div>
      ) : (
        <div className={"summ " + (totOk ? "ok" : "bad")}>
          <div><b>Patrimônio total</b> — consultor R$ {fmtM(S("cp"))} · consolidador R$ {fmtM(S("sp"))} · relatório R$ {fmtM(tp)}</div>
          <div><b>Ativos</b> — {S("cq")} · {S("sq")} · {tq}</div>
          <div>{totOk ? <><b>✓ Tudo confere</b> com o relatório gerado após a Gorila.</> : <><b>⚠ Há divergência</b> entre o que foi informado e o relatório gerado.</>}</div>
        </div>
      )}
    </div>
  );
}

/* ================= Pilar 3 · camadas de validação ================= */
function Pilar3() {
  const [d, setD] = useState(false);
  const [gran, setGran] = useState<"if" | "all" | "cls">("if");
  const chk = CHK.map((r) => { const bad = d && r.doc === GAP.inst; return { ...r, extr: bad ? r.decl - GAP.val : r.decl, mapp: bad ? r.at - 1 : r.at, bad }; });
  const apur = d ? TOTAL - GAP.val : TOTAL;
  const df = TOTAL - apur;
  const itauDecl = CHK.find((r) => r.doc === GAP.inst)!.decl;
  const clsDecl = CLS.find((c) => c.n === GAP.cls)!.decl;
  const divRows: [string, number, number][] = [
    ["Patrimônio total", TOTAL, apur],
    ["Instituição — " + GAP.inst, itauDecl, d ? itauDecl - GAP.val : itauDecl],
    ["Classe — " + GAP.cls, clsDecl, d ? clsDecl - GAP.val : clsDecl],
  ];
  const gates: [string, boolean, string][] = [
    ["Checksum escaneado × mapeado", !d, d ? "1 documento não fecha (ativo faltante)" : "Soma extraída = patrimônio declarado em todos os PDFs"],
    ["Conciliação por instituição", !d, d ? "1 IF com diferença de " + M(GAP.val) : "Valor e nº de ativos batem por IF"],
    ["Por classe / model type", !d, d ? `Classe “${GAP.cls}” divergente` : "Todas as classes conferem"],
  ];
  const ai: [boolean, string][] = d
    ? [[true, "4 PDFs relidos por modelo independente — leitura reconstruída do zero."], [false, "Itaú — 1 ativo presente no PDF sem correspondência no relatório (≈ R$ 654,27)."], [false, "Classe “Emissão bancária” — somatório 0,09% abaixo do agregado declarado."]]
    : [[true, "4 PDFs relidos por modelo independente — leitura reconstruída do zero."], [true, "Patrimônio total, por IF e por classe conferem com o relatório gerado."]];

  return (
    <section className="sec" id="p3">
      <div className="sh">
        <span className="bn" style={{ background: "var(--green)" }}>3</span>
        <div>
          <h2>Qualidade dos dados — validação &amp; conciliação multicamada</h2>
          <p>O ponto de partida são dois números por instituição — <b>patrimônio</b> e <b>quantidade de ativos</b> — confirmados em três momentos: o <b>consultor</b> valida (e corrige) o que o PDF reconheceu, o <b>consolidador</b> puxa ou imputa e refaz a conta, e depois da Gorila <b>geramos nosso relatório</b> e comparamos com o que foi informado. Abaixo, esse confronto e as camadas de validação que o sustentam.</p>
        </div>
      </div>

      <div className="card">
        <h3>Fluxo de validação com autorrastreabilidade</h3>
        <p className="mut sm" style={{ margin: "0 0 14px" }}>Quatro confrontos encadeados — cada ação do consolidador vira evento na linhagem (Pilar 1).</p>
        <div className="flow">
          {FLOW.map((f, i) => (
            <div key={f.t} className="fstep">
              <span className="fnum" style={{ background: f.c }}>{i + 1}</span>
              <div className="ft">{f.t}</div>
              <div className="fd">{f.d}</div>
              <div className="fstat">{d && i >= 2 ? <span className="pill p-amber">atenção</span> : <span className="pill p-green">✓ ok</span>}</div>
            </div>
          ))}
        </div>
      </div>

      <Confirmacao />

      <div className="card" style={{ marginTop: 16 }}>
        <h3>2 · Checksum documental — patrimônio escaneado × mapeado</h3>
        <p className="mut sm" style={{ margin: "0 0 12px" }}>Compara o patrimônio total impresso no PDF com a soma dos ativos efetivamente extraídos (ativo a ativo). Se fecha, nada ficou para trás.</p>
        <div style={{ overflowX: "auto" }}>
          <table className="rtable">
            <thead><tr><th>Documento (IF)</th><th className="num">Patrimônio declarado (PDF)</th><th className="num">Soma dos ativos extraídos</th><th className="num">Ativos mapeados</th><th className="num">Diferença</th><th>Status</th></tr></thead>
            <tbody>
              {chk.map((r) => (
                <tr key={r.doc} className={r.bad ? "bad" : ""}>
                  <td><span className="inst"><InstBadge ini={r.ini} c={r.c} />{r.doc}</span></td>
                  <td className="num">{M(r.decl)}</td><td className="num">{M(r.extr)}</td><td className="num">{r.mapp}/{r.at}</td>
                  <td className="num">{r.decl - r.extr ? M(r.decl - r.extr) : "R$ 0,00"}</td>
                  <td><Ok ok={!r.bad}>{r.bad ? "⚠ não fecha" : "✓ fecha"}</Ok></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>3 · Conciliação em 3 granularidades</h3>
        <p className="mut sm" style={{ margin: "0 0 12px" }}>A mesma soma conferida em três recortes — como o consultor valida na extração.</p>
        <div className="seg">
          {([["if", "Por instituição"], ["all", "Somatório geral"], ["cls", "Por classe / model type"]] as const).map(([g, l]) => (
            <button key={g} aria-pressed={gran === g} onClick={() => setGran(g)}>{l}</button>
          ))}
        </div>
        {gran === "if" && (
          <div style={{ overflowX: "auto" }}>
            <table className="rtable">
              <thead><tr><th>Instituição</th><th className="num">Declarado (PDF)</th><th className="num">Apurado</th><th className="num">Divergência</th><th>Status</th></tr></thead>
              <tbody>
                {chk.map((r) => (
                  <tr key={r.doc} className={r.bad ? "bad" : ""}>
                    <td><span className="inst"><InstBadge ini={r.ini} c={r.c} />{r.doc}</span></td>
                    <td className="num">{M(r.decl)}</td><td className="num">{M(r.extr)}</td>
                    <td className="num">{r.decl - r.extr ? M(r.decl - r.extr) : "R$ 0,00"}</td>
                    <td><Ok ok={!r.bad}>{r.bad ? "⚠" : "✓"}</Ok></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {gran === "all" && (
          <>
            <div className="bignum">
              <div className="b2"><b>{M(TOTAL)}</b><span>Patrimônio declarado (Σ dos PDFs)</span></div>
              <div className="arrow">vs</div>
              <div className="b2"><b>{M(apur)}</b><span>Somatório apurado (consolidado)</span></div>
              <div className="b2"><b style={{ color: df ? "var(--amber)" : "var(--green)" }}>{df ? M(df) : "R$ 0,00"}</b><span>Divergência total</span></div>
              <div className="b2" style={{ alignSelf: "center" }}><Ok ok={!df}>{df ? "⚠ fora da tolerância" : "✓ dentro da tolerância"}</Ok></div>
            </div>
            <div className={"note " + (df ? "am" : "gr")} style={{ marginTop: 12 }}>
              Tolerância aplicada: <b>R$ 100,00 ou 0,1%</b>. {df ? `Divergência de ${(df / TOTAL * 100).toFixed(2).replace(".", ",")}% — origem: ${GAP.inst}.` : "Nenhuma divergência acima do limite."}
            </div>
          </>
        )}
        {gran === "cls" && (
          <div style={{ overflowX: "auto" }}>
            <table className="rtable">
              <thead><tr><th>Classe / model type</th><th className="num">Declarado</th><th className="num">Apurado</th><th className="num">Divergência</th><th>Status</th></tr></thead>
              <tbody>
                {CLS.map((c) => {
                  const bad = d && c.n === GAP.cls;
                  const ap = bad ? c.decl - GAP.val : c.decl;
                  return (
                    <tr key={c.n} className={bad ? "bad" : ""}>
                      <td>{c.n}</td><td className="num">{M(c.decl)}</td><td className="num">{M(ap)}</td>
                      <td className="num">{c.decl - ap ? M(c.decl - ap) : "R$ 0,00"}</td>
                      <td><Ok ok={!bad}>{bad ? "⚠" : "✓"}</Ok></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="rowtools" style={{ justifyContent: "space-between", margin: "0 0 6px" }}>
          <h3 style={{ margin: 0 }}>4 · Verificação por IA independente (segunda opinião)</h3>
          <span className="pill p-purple">Modelo independente</span>
        </div>
        <p className="mut sm" style={{ margin: "0 0 6px" }}>Um segundo modelo relê os PDFs e o relatório gerado com outra abordagem e aponta onde discorda — uma perspectiva diferente sobre o mesmo dado.</p>
        <div className="aicheck">
          <div className="aiscore" style={{ "--p": d ? 97 : 99 } as CSSProperties}><i>{d ? "97%" : "99%"}</i></div>
          <ul className="ailist">
            {ai.map(([ok, t]) => (
              <li key={t}><span className="mk" style={{ background: ok ? "var(--green)" : "var(--amber)" }}>{ok ? "✓" : "!"}</span><span>{t}</span></li>
            ))}
          </ul>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>5 · Painel de divergências — relatório gerado × relatórios imputados</h3>
        <p className="mut sm" style={{ margin: "0 0 12px" }}>Consolida onde há diferença, com foco em patrimônio, por instituição e por classe / model type.</p>
        <div className="gates">
          {gates.map(([t, ok, p]) => (
            <div key={t} className={"gate " + (ok ? "ok" : "warn")}>
              <div className="g1"><span className="ic" style={{ background: ok ? "var(--green)" : "var(--amber)" }}>{ok ? "✓" : "!"}</span>{t}</div>
              <p>{p}</p>
            </div>
          ))}
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="rtable" style={{ marginTop: 12 }}>
            <thead><tr><th>Foco da conferência</th><th className="num">Referência (declarado)</th><th className="num">Apurado</th><th className="num">Divergência</th><th>Severidade</th></tr></thead>
            <tbody>
              {divRows.map(([t, ref, ap]) => (
                <tr key={t} className={ref - ap ? "bad" : ""}>
                  <td>{t}</td><td className="num">{M(ref)}</td><td className="num">{M(ap)}</td>
                  <td className="num">{ref - ap ? M(ref - ap) : "R$ 0,00"}</td>
                  <td>{ref - ap ? <span className="pill p-amber">Material · ativo faltante</span> : <span className="pill p-green">Sem divergência</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rowtools" style={{ margin: "16px 0 0" }}>
          <span className="pill p-gray">Tolerância: R$ 100,00 ou 0,1%</span>
          <span style={{ flex: 1 }} />
          <button className="btn warn sm" onClick={() => setD(true)}>Simular divergência na re-extração</button>
          <button className="btn sm" onClick={() => setD(false)}>Restaurar conciliado</button>
        </div>
        {!d ? (
          <div className="okbox"><span className="ic">✓</span><div><b>Tudo conciliado.</b> Patrimônio, por IF e por classe batem com o snapshot enviado à Gorila. Liberado para o consultor.</div></div>
        ) : (
          <div className="warnbox on"><span className="ic">!</span><div><b>Divergência detectada.</b> {GAP.inst}: patrimônio {M(GAP.val)} menor e 1 ativo sem correspondência (gap). A re-extração do consultor não bate com o snapshot de referência — bloqueado até revisão.</div></div>
        )}
      </div>

      <div className="note gr" style={{ marginTop: 16 }}>As três frentes se reforçam: a <b>rastreabilidade</b> dá a memória, a <b>disponibilidade</b> garante o dado completo com fonte, e a <b>qualidade</b> reconcilia em camadas e avisa antes de levar erro para Gorila, Lake e consultor.</div>
    </section>
  );
}

export function Futuro() {
  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <div className="futuro">
      <div className="hero">
        <span className="tag">● Visão de evolução · multicustódia</span>
        <h1>Consolidador do Futuro</h1>
        <p>Para onde a consolidação multicustódia caminha: um dado <b>rastreável</b> do arquivo recebido ao Data Lake, <b>sempre disponível</b> via enriquecimento no Jarvis Studios e com <b>qualidade garantida</b> por validação multicamada — consultor, consolidador e uma IA independente — antes de chegar à Gorila e ao consultor.</p>
        <div className="kpis">
          <div className="kpi"><b>6 etapas</b><span>de linhagem rastreada por ativo</span></div>
          <div className="kpi"><b>3 anos+</b><span>de histórico auditável (append-only)</span></div>
          <div className="kpi"><b>4 níveis</b><span>de validação + verificação por IA</span></div>
        </div>
      </div>
      <div className="wrap">
        <aside className="origin" aria-label="Origem da visão — comentário de Rosenburg Lopes">
          <div className="oh">
            <span className="oav">RL</span>
            <div><b>Rosenburg Lopes</b><small>Consolidação · 21 de novembro, 14:55</small></div>
            <span className="otag">Origem da visão</span>
          </div>
          <p className="oi">Alguns comentários que não sei se ficou claro, mas acho muito importante — então vale a redundância:</p>
          <ul className="ol">
            <li>Sinto falta de um <b>data lineage</b> muito parrudo. O que recebemos → o que lemos → o que foi editado → o que foi pra Gorila → o que foi para o lake. Histórico. <i>Appending</i> com as atualizações. Exemplo: quero poder, depois de 3 anos atendendo um cliente, saber todo o histórico de um <b>ativo × IF</b>, com arquivo → leitura de IA → enriquecimento → ajuste consolidador → Gorila → lake.</li>
            <li>Isso deveria inclusive ser <b>fonte para enriquecimento de dados</b> no J Studio.</li>
            <li>Também adicionaria <b>várias camadas de validação</b>. Ex.: quando o consolidador vai mandar pra Gorila, a gente bate valor total por IF, ativos por IF, e potencialmente ativo a ativo se tem gap. Quando o consultor extrai, mesma coisa. Puxa desse data lineage e faz a verificação, com <b>warning de divergência</b>.</li>
            <li>Sobre a parte técnica, deixo com vocês!!</li>
          </ul>
        </aside>
        <nav className="subnav" aria-label="Pilares">
          <a href="#p1" onClick={go("p1")}><span className="n" style={{ background: "var(--blue)" }}>1</span> Histórico &amp; rastreabilidade</a>
          <a href="#p2" onClick={go("p2")}><span className="n" style={{ background: "var(--teal)" }}>2</span> Disponibilidade de dados</a>
          <a href="#p3" onClick={go("p3")}><span className="n" style={{ background: "var(--green)" }}>3</span> Qualidade &amp; validação</a>
        </nav>
        <Pilares12 />
        <Pilar3 />
        <div className="foot">Consolidador do Futuro — protótipo de visão. Telas ilustrativas, baseadas na edição 2.4 da consolidação multicustódia. Dados fictícios.</div>
      </div>
    </div>
  );
}
