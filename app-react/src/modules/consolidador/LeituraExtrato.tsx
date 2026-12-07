import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Asset, type Extraction, fmtBRL, fmtNum } from "../../pdf/model";
import { readStatement } from "../../pdf/read";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

type PdfDoc = Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
const EXEMPLO = { url: "/referencias/btg-posicao-consolidada-exemplo.pdf", nome: "Extrato BTG Pactual (exemplo sem identificação do cliente)" };
const CLASSES = ["Todas", "Renda fixa", "Fundos", "COE"] as const;

/**
 * Leitura de extrato em PDF, 100% no navegador:
 * 1) pdf.js extrai o texto com posição; 2) a instituição é identificada por pontuação de sinais;
 * 3) o leitor daquela instituição monta os ativos; 4) as conferências G1–G4 comparam com o que o extrato declara.
 */
export function LeituraExtrato() {
  const [nome, setNome] = useState("");
  const [estado, setEstado] = useState<"inicio" | "lendo" | "pronto" | "erro">("inicio");
  const [erro, setErro] = useState("");
  const [ext, setExt] = useState<Extraction | null>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [sel, setSel] = useState<Asset | null>(null);
  const [pagina, setPagina] = useState(1);
  const [classe, setClasse] = useState<(typeof CLASSES)[number]>("Todas");
  const [busca, setBusca] = useState("");
  const viewer = useRef<HTMLDivElement>(null);

  async function abrir(data: Uint8Array, arquivo: string) {
    setNome(arquivo);
    setEstado("lendo");
    setErro("");
    setExt(null);
    setSel(null);
    try {
      // uma cópia para a leitura e outra para o visualizador (o pdf.js transfere o buffer)
      const leitura = await pdfjs.getDocument({ data: data.slice() }).promise;
      const { extraction } = await readStatement(leitura);
      const vis = await pdfjs.getDocument({ data }).promise;
      setDoc(vis);
      setExt(extraction);
      setPagina(1);
      setEstado("pronto");
    } catch (e) {
      setErro(e instanceof Error && /password/i.test(e.message) ? "O PDF está protegido por senha." : "Não foi possível ler este arquivo como PDF.");
      setEstado("erro");
    }
  }

  async function exemplo() {
    const r = await fetch(EXEMPLO.url);
    await abrir(new Uint8Array(await r.arrayBuffer()), EXEMPLO.nome);
  }

  const ativos = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return (ext?.ativos ?? []).filter((a) => (classe === "Todas" || a.classe === classe) && (!q || `${a.nome} ${a.codigo ?? ""} ${a.emissor ?? ""} ${a.tipo}`.toLowerCase().includes(q)));
  }, [ext, classe, busca]);

  const ver = (a: Asset) => {
    setSel(a);
    setPagina(a.origem.pagina);
    viewer.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="leitura">
      <section className="mcard">
        <span className="mtag">Consolidador · Leitura de extrato</span>
        <h1>Ler um extrato em PDF</h1>
        <p className="mmut">
          O PDF é lido aqui mesmo, no navegador: identificamos a instituição, reconhecemos cada ativo e conferimos com os totais que o próprio extrato declara. O arquivo não é enviado para nenhum servidor.
        </p>
        <div className="mrow">
          <button className="mbtn pri" onClick={exemplo} disabled={estado === "lendo"}>Abrir o extrato BTG de exemplo</button>
          <label className="mbtn">
            Enviar um PDF
            <input type="file" accept="application/pdf,.pdf" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) await abrir(new Uint8Array(await f.arrayBuffer()), f.name); e.target.value = ""; }} />
          </label>
          {estado === "lendo" && <span className="mmut">Lendo {nome}…</span>}
        </div>
        {estado === "erro" && <p className="malert bad">{erro}</p>}
      </section>

      {ext && (
        <>
          <section className="mgrid">
            <div className="mcard">
              <h2>1 · Instituição</h2>
              {ext.instituicao ? (
                <>
                  <p className="mbig">{ext.instituicao.nome}</p>
                  <p className="mmut">Leitor usado: {ext.leitor ?? "nenhum (ainda não construído)"}</p>
                  <ul className="mlist">{ext.instituicao.evidencias.map((e) => <li key={e}>✓ {e}</li>)}</ul>
                  {ext.candidatas.length > 1 && (
                    <p className="mmut small">Também mencionadas no documento: {ext.candidatas.slice(1).map((c) => `${c.nome} (${c.pontos} pts)`).join(", ")} — menos sinais que {ext.instituicao.nome} ({ext.instituicao.pontos} pts).</p>
                  )}
                </>
              ) : (
                <p className="malert warn">Não foi possível identificar a instituição.</p>
              )}
            </div>
            <div className="mcard">
              <h2>2 · Resumo</h2>
              <dl className="mdl">
                <dt>Arquivo</dt><dd>{nome}</dd>
                <dt>Páginas</dt><dd>{ext.paginas}</dd>
                <dt>Data de referência</dt><dd>{ext.declarado.dataReferencia ?? "–"}</dd>
                <dt>Patrimônio declarado</dt><dd>{fmtBRL(ext.declarado.total)}</dd>
                <dt>Ativos reconhecidos</dt><dd>{ext.ativos.length}</dd>
                <dt>Soma dos ativos</dt><dd>{fmtBRL(ext.ativos.reduce((s, a) => s + a.saldoBruto, 0))}</dd>
              </dl>
              {ext.avisos.map((a) => <p key={a} className="malert warn">{a}</p>)}
            </div>
          </section>

          {ext.conferencias.length > 0 && (
            <section className="mcard">
              <h2>3 · Conferência com o próprio extrato</h2>
              <div className="mtw">
                <table className="mtable">
                  <thead><tr><th>Regra</th><th>Esperado (declarado)</th><th>Encontrado na leitura</th><th>Resultado</th></tr></thead>
                  <tbody>
                    {ext.conferencias.map((c, i) => (
                      <tr key={i} className={c.ok ? "" : "bad"}>
                        <td><b>{c.id}</b> · {c.titulo}</td><td>{c.esperado}</td><td>{c.encontrado}</td>
                        <td><span className={`mst ${c.ok ? "ok" : "warn"}`}>{c.ok ? "✓ fecha" : "⚠ não fecha"}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {ext.ativos.length > 0 && (
            <section className="mcard">
              <h2>4 · Ativos reconhecidos</h2>
              <div className="mrow">
                <div className="mseg">
                  {CLASSES.map((c) => <button key={c} aria-pressed={classe === c} onClick={() => setClasse(c)}>{c}{c !== "Todas" ? ` (${ext.ativos.filter((a) => a.classe === c).length})` : ""}</button>)}
                </div>
                <input className="minput" type="search" placeholder="Buscar por nome, código ou emissor" value={busca} onChange={(e) => setBusca(e.target.value)} />
              </div>
              <div className="mtw">
                <table className="mtable assets">
                  <thead>
                    <tr><th>Tipo</th><th>Ativo</th><th>Emissor / CNPJ</th><th>Vencimento</th><th>Taxa</th><th className="n">Qtd.</th><th className="n">Preço</th><th className="n">Saldo bruto</th><th className="n">IR</th><th className="n">Saldo líquido</th><th>PDF</th></tr>
                  </thead>
                  <tbody>
                    {ativos.map((a, i) => (
                      <tr key={i} className={sel === a ? "sel" : ""}>
                        <td>{a.tipo}</td>
                        <td><b>{a.nome}</b>{a.codigo && a.codigo !== a.nome ? <small> {a.codigo}</small> : null}</td>
                        <td>{a.emissor ?? a.cnpj ?? "–"}</td>
                        <td>{a.vencimento ?? "–"}</td>
                        <td>{a.taxa ?? "–"}</td>
                        <td className="n">{fmtNum(a.quantidade)}</td>
                        <td className="n">{fmtNum(a.preco, 8)}</td>
                        <td className="n">{fmtBRL(a.saldoBruto)}</td>
                        <td className="n">{fmtBRL(a.ir)}</td>
                        <td className="n">{fmtBRL(a.saldoLiquido)}</td>
                        <td><button className="mlink" onClick={() => ver(a)}>p. {a.origem.pagina}</button></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr><td colSpan={7}>Total ({ativos.length})</td><td className="n">{fmtBRL(ativos.reduce((s, a) => s + a.saldoBruto, 0))}</td><td /><td className="n">{fmtBRL(ativos.reduce((s, a) => s + (a.saldoLiquido ?? 0), 0))}</td><td /></tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}

          {ext.naoPosicao.length > 0 && (
            <section className="mcard">
              <h2>5 · No extrato, mas não é ativo</h2>
              <div className="mtw">
                <table className="mtable">
                  <thead><tr><th>Item</th><th className="n">Valor</th><th>Tratamento</th></tr></thead>
                  <tbody>{ext.naoPosicao.map((n) => <tr key={n.descricao}><td>{n.descricao}</td><td className="n">{fmtBRL(n.valor)}</td><td>{n.tratamento}</td></tr>)}</tbody>
                </table>
              </div>
            </section>
          )}

          {doc && (
            <section className="mcard" ref={viewer}>
              <h2>6 · Documento original</h2>
              <div className="mrow">
                <button className="mbtn" disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>‹</button>
                <span>Página <b>{pagina}</b> de {doc.numPages}</span>
                <button className="mbtn" disabled={pagina >= doc.numPages} onClick={() => setPagina((p) => p + 1)}>›</button>
                {sel && <span className="mmut">Destacado: {sel.nome}</span>}
              </div>
              <PdfPage doc={doc} numero={pagina} destaque={sel && sel.origem.pagina === pagina ? sel.origem : null} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** Desenha uma página do PDF e, se houver, um retângulo sobre o trecho de onde o ativo foi lido. */
function PdfPage({ doc, numero, destaque }: { doc: PdfDoc; numero: number; destaque: { y: number; y2: number } | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [alturaPt, setAlturaPt] = useState(842);
  useEffect(() => {
    let cancel = false;
    let task: { cancel(): void; promise: Promise<unknown> } | null = null;
    (async () => {
      const page = await doc.getPage(numero);
      if (cancel || !canvas.current) return;
      const base = page.getViewport({ scale: 1 });
      setAlturaPt(base.height);
      const scale = Math.min(2.5, ((canvas.current.parentElement?.clientWidth ?? 800) / base.width) * (window.devicePixelRatio || 1));
      const vp = page.getViewport({ scale });
      canvas.current.width = Math.floor(vp.width);
      canvas.current.height = Math.floor(vp.height);
      task = page.render({ canvasContext: canvas.current.getContext("2d")!, viewport: vp, canvas: canvas.current });
      await task.promise.catch(() => {});
    })();
    return () => {
      cancel = true;
      task?.cancel();
    };
  }, [doc, numero]);
  return (
    <div className="mpdf">
      <canvas ref={canvas} aria-label={`Página ${numero} do PDF`} />
      {destaque && <div className="mhl" style={{ top: `${(destaque.y / alturaPt) * 100}%`, height: `${((destaque.y2 - destaque.y) / alturaPt) * 100}%` }} />}
    </div>
  );
}
