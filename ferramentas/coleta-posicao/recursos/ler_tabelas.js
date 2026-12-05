// Lê as tabelas do relatório. Usado igual pelas versões Python e .NET.
// Para cada tabela: título (caption ou último título antes dela), cabeçalhos e linhas.
// Linha com uma única célula numa tabela de várias colunas = linha de grupo (ex.: "AÇÕES").
(tabelas, opcoes) => {
  const txt = el => ((el.innerText ?? el.textContent) || '').replace(/\s+/g, ' ').trim();
  const titulos = Array.from(document.querySelectorAll((opcoes && opcoes.titulos) || 'h1,h2,h3,h4,h5,h6'));
  return tabelas.map(t => {
    const cap = t.querySelector(':scope > caption');
    let secao = cap ? txt(cap) : null;
    if (!secao) {
      for (const h of titulos)
        if (!h.contains(t) && (h.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING)) secao = txt(h) || secao;
    }
    let trs = Array.from(t.rows).filter(r => r.parentElement.tagName !== 'TFOOT');
    let cab = [];
    if (t.tHead && t.tHead.rows.length) {
      cab = Array.from(t.tHead.rows[t.tHead.rows.length - 1].cells).map(txt);
      trs = trs.filter(r => r.parentElement !== t.tHead);
    } else if (trs.length && trs[0].querySelector('th')) {
      cab = Array.from(trs[0].cells).map(txt);
      trs = trs.slice(1);
    }
    const linhas = trs.map(r => ({ celulas: Array.from(r.cells).map(txt), grupo: r.cells.length === 1 && cab.length > 1 }));
    return { secao, cabecalhos: cab, linhas };
  });
}
