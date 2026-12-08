/* Destaques ao passar o mouse (rodada 26 da V6_23): pizza 3D e legenda acendem juntas, a coluna da tabela de
 * ativos fica marcada e os gráficos com <title> mostram uma dica com o valor. O CSS está em consultor.css. */

function segHL(svg: Element | null | undefined, k: number | string | null) {
  if (!svg) return;
  svg.classList.toggle("hl", k != null);
  svg.querySelectorAll<SVGElement>(".d3seg").forEach((c) => c.classList.toggle("on", k != null && String(c.dataset.seg) === String(k)));
}

/** Liga os destaques dentro de `root`; devolve a função que os desliga. */
export function instalarDestaques(root: HTMLElement) {
  const over = (e: MouseEvent) => {
    const t = e.target as Element;
    if (!t.closest) return;
    const r = t.closest(".pleg .plrow");
    if (r) {
      const box = r.closest(".pcbox");
      const rows = [...r.parentNode!.querySelectorAll(".plrow")];
      segHL(box?.querySelector(".d3wrap svg"), rows.indexOf(r));
      return;
    }
    const lg = t.closest(".donut .legend > i,.donut .legend > span,.donut .legend > b");
    if (lg) {
      const kids = [...lg.parentNode!.children];
      segHL(lg.closest(".donut")?.querySelector("svg"), Math.floor(kids.indexOf(lg) / 3));
      return;
    }
    const sg = t.closest<SVGElement>(".d3seg");
    if (sg) {
      const svg = (sg as SVGGraphicsElement).ownerSVGElement;
      segHL(svg, sg.dataset.seg ?? null);
      const box = svg?.closest(".pcbox");
      box?.querySelectorAll(".plrow").forEach((x, i) => x.classList.toggle("hlon", String(i) === sg.dataset.seg));
    }
  };
  const out = (e: MouseEvent) => {
    const t = (e.target as Element).closest?.(".pleg .plrow,.donut .legend > *,.d3seg");
    if (!t) return;
    const rel = e.relatedTarget as Node | null;
    if (rel && t.contains(rel)) return;
    root.querySelectorAll("svg.hl").forEach((s) => segHL(s, null));
    root.querySelectorAll(".plrow.hlon").forEach((x) => x.classList.remove("hlon"));
  };

  // coluna em destaque na tabela de ativos
  let lastCol: string | null = null;
  const limparCol = () => root.querySelectorAll("#atWrap .colhl,#mgWrap .colhl").forEach((x) => x.classList.remove("colhl"));
  const col = (e: MouseEvent) => {
    const c = (e.target as Element).closest?.("#atWrap td,#atWrap th,#mgWrap td,#mgWrap th");
    const tr = c?.parentElement;
    const key = c && tr ? tr.children.length + ":" + [...tr.children].indexOf(c) : null;
    if (key === lastCol) return;
    lastCol = key;
    limparCol();
    if (!c || !tr || tr.classList.contains("grow")) return;
    const n = tr.children.length, i = [...tr.children].indexOf(c);
    c.closest("table")?.querySelectorAll("tr").forEach((x) => { if (x.children.length === n && x.children[i]) x.children[i]!.classList.add("colhl"); });
  };
  const sair = () => { lastCol = null; limparCol(); };

  // dica com o valor dos gráficos (elementos com <title>)
  const tip = document.createElement("div");
  tip.className = "c1tip";
  tip.hidden = true;
  root.appendChild(tip);
  const mover = (e: MouseEvent) => {
    const el = (e.target as Element).closest?.("svg circle, svg rect, svg path, svg polyline");
    const t = el && [...el.children].find((c) => c.tagName.toLowerCase() === "title");
    if (!t) { tip.hidden = true; return; }
    tip.textContent = "";
    const d = document.createElement("div");
    d.textContent = t.textContent;
    tip.appendChild(d);
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX + 14, y = e.clientY + 12;
    if (x + w > innerWidth - 8) x = e.clientX - w - 14;
    if (y + h > innerHeight - 8) y = e.clientY - h - 12;
    tip.style.left = x + "px";
    tip.style.top = y + "px";
  };

  root.addEventListener("mouseover", over);
  root.addEventListener("mouseout", out);
  root.addEventListener("mouseover", col);
  root.addEventListener("mouseleave", sair);
  root.addEventListener("mousemove", mover);
  return () => {
    root.removeEventListener("mouseover", over);
    root.removeEventListener("mouseout", out);
    root.removeEventListener("mouseover", col);
    root.removeEventListener("mouseleave", sair);
    root.removeEventListener("mousemove", mover);
    tip.remove();
  };
}
