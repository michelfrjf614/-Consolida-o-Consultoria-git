// Copia a página como está: HTML sem scripts, CSS embutido e imagens como data URL.
// Usado igual pelas versões Python e .NET. O resultado abre sem acesso ao portal.
async () => {
  const doc = document;
  const clone = doc.documentElement.cloneNode(true);
  const originais = doc.documentElement.querySelectorAll('input, select, textarea');
  clone.querySelectorAll('input, select, textarea').forEach((el, i) => {
    const o = originais[i];
    if (!o) return;
    if (el.tagName === 'SELECT') Array.from(el.options).forEach((op, j) => op.toggleAttribute('selected', o.options[j] && o.options[j].selected));
    else if (o.type === 'checkbox' || o.type === 'radio') el.toggleAttribute('checked', o.checked);
    else if (o.type !== 'password') el.setAttribute('value', o.value);
  });
  clone.querySelectorAll('script, noscript, iframe, link[rel="stylesheet"], style, input[type="password"]').forEach(e => e.remove());
  clone.querySelectorAll('*').forEach(e => {
    for (const a of Array.from(e.attributes)) if (/^on/i.test(a.name)) e.removeAttribute(a.name);
  });
  let css = '';
  for (const ss of Array.from(doc.styleSheets)) {
    try { for (const r of Array.from(ss.cssRules)) css += r.cssText + '\n'; } catch (e) { /* CSS de outro domínio */ }
  }
  let head = clone.querySelector('head');
  if (!head) { head = doc.createElement('head'); clone.insertBefore(head, clone.firstChild); }
  const estilo = doc.createElement('style');
  estilo.textContent = css;
  head.appendChild(estilo);
  for (const img of Array.from(clone.querySelectorAll('img'))) {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:')) continue;
    try {
      const r = await fetch(new URL(src, doc.baseURI).href, { credentials: 'include' });
      const b = await r.blob();
      img.setAttribute('src', await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }));
    } catch (e) { /* mantém o endereço original */ }
  }
  return '<!DOCTYPE html>\n' + clone.outerHTML;
}
