/* Teste no navegador (Chromium) do app React publicado: celular e computador. Pré-requisito: npm run build. */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const DIST = path.join(__dirname, "..", "dist");
const BASE = "http://localhost:5396";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".pdf": "application/pdf", ".md": "text/markdown", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp" };
let server, browser;

before(async () => {
  server = http.createServer((req, res) => {
    const p = path.join(DIST, decodeURIComponent(new URL(req.url, BASE).pathname));
    const file = p.startsWith(DIST) && fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(DIST, "index.html"); // = rewrite da Vercel
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  }).listen(5396);
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

for (const [nome, device] of [["celular", devices["Pixel 7"]], ["computador", devices["Desktop Chrome"]]]) {
  test(`${nome}: lê o extrato BTG, confere e destaca no PDF`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/");
    await page.waitForURL(/\/consolidador\/leitura$/);
    await page.click("text=Abrir o extrato BTG de exemplo");
    await page.waitForSelector("text=4 · Ativos reconhecidos", { timeout: 60000 });
    assert.match(await page.textContent(".mbig"), /BTG Pactual/);
    const linhas = await page.$$eval("table.assets tbody tr", (r) => r.length);
    assert.equal(linhas, 16);
    assert.match(await page.textContent("table.assets tfoot"), /1\.505\.583,25/); // soma dos 16 ativos (saldo bruto)
    const conf = await page.$$eval(".mtable tbody tr .mst", (s) => s.map((x) => x.textContent));
    assert.deepEqual(conf.slice(0, 6), Array(6).fill("✓ fecha"));
    // filtro e busca
    await page.click("button:has-text('COE (1)')");
    assert.equal(await page.$$eval("table.assets tbody tr", (r) => r.length), 1);
    await page.click("table.assets >> text=p. 23");
    await page.waitForSelector(".mhl");
    await page.waitForFunction(() => { const c = document.querySelector(".mpdf canvas"); return c && c.width > 100; });
    assert.match(await page.textContent("section.mcard:last-of-type"), /Página 23 de 40/);
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consolidador do Futuro e telas pendentes navegáveis`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/futuro");
    await page.waitForSelector("h1:has-text('Consolidador do Futuro')");
    await page.selectOption("#assetSel", "a3");
    await page.waitForSelector(".hlog >> text=reclassificada para Fundos");
    await page.click(".lstage >> text=Envio à Gorila");
    await page.waitForSelector(".ldetail >> text=Snapshot");
    await page.click("text=Simular divergência na re-extração");
    await page.waitForSelector(".warnbox >> text=Divergência detectada");
    await page.click("text=Gerar relatório (pós-Gorila) e comparar");
    await page.click("text=Simular erro de imputação");
    await page.waitForSelector(".summ.bad");
    await page.click("text=Restaurar >> nth=0");
    await page.click(".seg >> text=Somatório geral");
    await page.waitForSelector(".bignum");
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    for (const [aba, texto] of [["Consultor", "Muitos extratos entram"], ["Consolidador", "Ler um extrato em PDF"]]) {
      await page.click(`.modnav >> text=${aba}`);
      await page.waitForSelector(`text=${texto}`);
    }
    await page.click(".modnav >> text=Insights");
    await page.waitForURL(/\/insights\/visao$/);
    await page.frameLocator("iframe.v6frame").locator("h1:has-text('Visão Geral')").waitFor({ timeout: 60000 });
    // recarregar numa rota interna continua funcionando
    await page.reload();
    await page.frameLocator("iframe.v6frame").locator("h1:has-text('Visão Geral')").waitFor({ timeout: 60000 });
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consolidador e Insights da V6 (todas as telas, sem o número da conta)`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consolidador/fila");
    const fr = page.frameLocator("iframe.v6frame");
    await fr.locator("text=Fluxo iniciado por agregação >> visible=true").first().waitFor({ timeout: 60000 });
    await fr.locator("text=Marina A. Coutinho >> visible=true").first().waitFor();
    // aba do app → tela da página
    await page.click(".subtabs >> text=Detalhe da consolidação");
    await fr.locator("text=CS-24081 · Marina A. Coutinho >> visible=true").first().waitFor();
    // a conferência de ativos do Detalhe vem do Consultor da V6 (quadro oculto, como na V6)
    await fr.locator("#conf >> text=Ativos extraídos").first().waitFor({ timeout: 60000 });
    // navegação dentro da página → rota do app
    await page.evaluate(() => { document.querySelector("iframe.v6frame").contentWindow.location.hash = "#/revisao"; });
    await page.waitForURL(/\/consolidador\/revisao$/);
    await fr.locator("text=Revisão lado a lado das pendências >> visible=true").first().waitFor();
    // Atividades, Teste de classificação e Document Manager são sub-páginas em quadros, como na V6
    for (const [aba, texto, sub] of [["Classificação - Regra", "Classificação - Regra"], ["Score - Regra", "Score - Regra V2"], ["Equalizer", "Equalizar clientes"], ["Atividades", "Cronograma", "#atvFrame"], ["Teste de classificação", "Insira um ou mais PDFs de extrato", "#classFrame"], ["Document Manager", "Document Manager", "#docFrame #v1"]]) {
      await page.click(`.subtabs >> text=${aba}`);
      await (sub ? sub.split(" ").reduce((l, x) => l.frameLocator(x), fr) : fr).locator(`text=${texto} >> visible=true`).first().waitFor({ timeout: 60000 });
    }
    // o extrato de exemplo é entregue à página quando ela pede (REFDOC), com o nome sem número de conta
    const arq = await page.evaluate(async () => { const w = document.querySelector("iframe.v6frame").contentDocument.getElementById("classFrame").contentWindow; const fl = await w.REFDOC.file(); return [fl.name, fl.size]; });
    assert.equal(arq[0], "btg-posicao-consolidada-exemplo.pdf");
    assert.ok(arq[1] > 100000);
    // nenhum quadro traz número de conta do extrato real (o número em si não fica no repositório: confere-se o formato)
    for (const x of page.frames()) {
      const html = await x.evaluate(() => document.documentElement.outerHTML).catch(() => "");
      assert.ok(!/conta \d{6,}|Consolidada - \d{6,}/.test(html), "número de conta em " + x.url());
    }
    // Insights
    await page.click(".modnav >> text=Insights");
    await fr.locator("h1:has-text('Visão Geral')").waitFor({ timeout: 60000 });
    await page.click(".subtabs >> text=OKR");
    await fr.locator("h1:has-text('OKR')").waitFor();
    await page.click(".subtabs >> text=Qualidade da IA");
    await fr.locator("text=Leitura sem toque >> visible=true").first().waitFor();
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consultor — Início, Meus casos, tabelas, guias, automações e assistente`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consultor");
    await page.waitForURL(/\/consultor\/inicio$/);
    const kpi = await page.$$eval(".ckpi.ini .ck b", (b) => b.map((x) => x.textContent));
    assert.deepEqual(kpi, ["14", "R$ 245,1 mi", "3", "3,7 dias"]);
    await page.click("#npIns summary");
    await page.waitForSelector(".ins.alta >> text=R$ 46,2 mi parados aguardando você");
    assert.equal(await page.$$eval(".slist li", (l) => l.length), 4);
    await page.click(".ins.alta >> text=Ver casos");
    await page.waitForURL(/\/consultor\/casos$/);
    assert.match(await page.textContent(".chip.on"), /Precisa de mim/);
    assert.equal(await page.$$eval(".grp tbody tr.click", (r) => r.length), 3);
    await page.click(".chip >> text=Todos");
    assert.equal(await page.$$eval(".grp tbody tr.click", (r) => r.length), 10);
    // mês de referência
    await page.selectOption("#mesSel", "2026-09");
    assert.equal(await page.textContent(".ckpi .ck:first-child b"), "4");
    await page.selectOption("#mesSel", "2026-10");
    // filtro por coluna, ordenação e seleção múltipla (primeira tabela: E0)
    const t0 = page.locator(".grp").first();
    await t0.locator("input[aria-label='Pesquisar em Cliente']").fill("paula");
    assert.equal(await t0.locator("tbody tr.click").count(), 1);
    await t0.locator("input[aria-label='Pesquisar em Cliente']").fill("zzz");
    await t0.locator("text=Limpar filtros").click();
    assert.equal(await t0.locator("tbody tr.click").count(), 3);
    await t0.locator("button[aria-label='Ordenar por Prazo']").click();
    await t0.locator("button[aria-label='Ordenar por Prazo']").click();
    assert.equal(await t0.locator("tbody tr.click td[data-oc='0']").first().textContent(), "C1-2448");
    await t0.locator("button[aria-label^='Filtrar Status']").click();
    await page.locator(".stmp:not([hidden]) label:has-text('Aguardando consultor') input").check();
    assert.equal(await t0.locator("tbody tr.click").count(), 1);
    await page.locator(".stmp:not([hidden]) >> text=Limpar seleção").click();
    // abrir um caso pela tabela
    await t0.locator("tbody tr.click").first().click();
    await page.waitForURL(/\/consultor\/caso\//);
    // guias e automações
    await page.goto(BASE + "/consultor/guias");
    assert.equal(await page.$$eval("section.guide", (s) => s.length), 10);
    await page.goto(BASE + "/consultor/automacoes");
    await page.click("button[aria-label='Renovação de consentimento OPIN']");
    await page.waitForSelector(".toast.show >> text=Rotina ligada");
    // relatório consolidado e moeda de apresentação
    await page.goto(BASE + "/consultor/relatorio");
    assert.equal(await page.textContent(".paper .kpis b"), "R$ 33.389.000");
    await page.selectOption("#moedaSel", "USD");
    assert.equal(await page.textContent(".paper .kpis b"), "US$ 6.048.732");
    assert.equal(await page.$$eval(".inst-sec", (s) => s.length), 5);
    // assistente
    await page.click("#fab");
    await page.click("#sug >> text=Quais casos estão em risco?");
    await page.waitForSelector("#msgs >> text=caso(s) com 80% ou mais do prazo consumido");
    await page.keyboard.press("Escape");
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consultor — Início: Nova proposta, Hub e Desenho Arquitetural`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consultor/inicio");
    await page.waitForSelector("#iniDock");
    assert.equal(await page.locator("#arqBtn").count(), 0);
    // Hub: Home Consultoria com a carteira de clientes
    await page.click("#iniDock .idt[data-m='hub']");
    await page.waitForSelector(".hubwrap h1:has-text('Home Consultoria')");
    assert.equal(await page.textContent("#ttl"), "Hub");
    await page.waitForFunction(() => { const h = document.querySelector(".hubwrap > *"); return h?.shadowRoot?.querySelectorAll("#ct tbody tr").length > 5; });
    const kpis = await page.evaluate(() => document.querySelector(".hubwrap > *").shadowRoot.querySelectorAll("#kpis > *").length);
    assert.ok(kpis > 0, "indicadores do Hub");
    // mapa de integração: liga e desliga a marcação
    const mapa = () => page.evaluate(() => document.querySelector(".hubwrap > *").shadowRoot.getElementById("mapToggle").checked);
    assert.equal(await mapa(), true);
    await page.click("#iniDock .idt.map");
    await page.click("#mapPop .mtg");
    assert.equal(await mapa(), false);
    await page.click("#mapPop .mtg");
    assert.equal(await mapa(), true);
    await page.click("#mapPop .mlx");
    // Desenho Arquitetural
    await page.click("#arqBtn");
    await page.waitForSelector("#arqOv .arqpg >> text=Da tela do consultor até o");
    await page.keyboard.press("Escape");
    await page.waitForSelector("#arqOv", { state: "detached" });
    // Nova proposta: início + Home Consultoria ao final
    await page.click("#iniDock .idt[data-m='prop']");
    await page.waitForSelector(".npwrap .propsec h1:has-text('Home Consultoria')");
    assert.equal(await page.textContent("#ttl"), "Nova proposta");
    let w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    // volta ao início
    await page.click("#iniDock .idt[data-m='prop']");
    await page.waitForSelector(".npwrap", { state: "detached" });
    assert.equal(await page.locator("#arqBtn").count(), 0);
    w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consultor — Caso 360 com a conferência de ativos`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consultor/caso");
    await page.waitForSelector("#atCount", { state: "attached" });
    assert.equal(await page.textContent("#atCount"), "Mostrando 29 de 29 ativo(s)");
    // filtro por instituição
    await page.locator("#atInst button", { hasText: "BTG" }).click();
    assert.equal(await page.textContent("#atCount"), "Mostrando 4 de 29 ativo(s)");
    assert.equal(await page.locator("#atBody tr[data-aid]").count(), 4);
    await page.locator("#atInst button", { hasText: "BTG" }).click();
    // agrupar por instituição: grupos fechados, abrir um
    await page.click(".grpbar button:has-text('Instituição') >> nth=0");
    const grupos = await page.locator("#atBody tr.grow").count();
    assert.ok(grupos >= 5, `grupos: ${grupos}`);
    assert.equal(await page.locator("#atBody tr[data-aid]").count(), 0);
    await page.locator("#atBody tr.grow button").first().dispatchEvent("click"); // botão "sticky": o Playwright o vê sempre se mexendo
    assert.ok((await page.locator("#atBody tr[data-aid]").count()) > 0);
    await page.click(".grpbar button:has-text('Sem agrupar')");
    // ordenar por valor total e filtrar por coluna
    await page.click("th[data-col='total'] .sortb");
    assert.equal(await page.getAttribute("th[data-col='total']", "aria-sort"), "ascending");
    // trocar o documento original
    await page.click(".pvpick button[aria-label='Próximo documento']");
    await page.waitForSelector(".pvhead >> text=2 de");
    await page.click(".mdbtn");
    await page.waitForSelector("#mdDlg >> text=não passou pelo OCR");
    await page.click("#mdDlg .mdx");
    // PDF gerado pela plataforma
    await page.click("button:has-text('Abrir relatório')");
    await page.waitForSelector("#genReport");
    // outro caso pelo seletor
    await page.selectOption(".selcase", "C1-2445");
    await page.waitForURL(/\/consultor\/caso\/C1-2445$/);
    await page.waitForSelector("#atCount", { state: "attached" });
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consultor — Caso 360: fluxograma da jornada (Consolidador da V6)`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consultor/caso/C1-2432");
    const jr = page.frameLocator("#emb23 iframe");
    await jr.locator("text=Linha do tempo >> visible=true").first().waitFor({ timeout: 60000 });
    assert.equal(await page.evaluate(() => document.querySelector("#emb23 iframe").contentWindow.location.hash), "#/detalhe/CS-24081");
    // fica sobre o lugar reservado abaixo da Visão geral da carteira
    const [a, b] = await page.evaluate(() => [document.getElementById("emb23").getBoundingClientRect().top, document.getElementById("emb23ph").getBoundingClientRect().top]);
    assert.ok(Math.abs(a - b) < 2, `posição ${a} × ${b}`);
    if (nome === "computador") {
      // destaques ao passar o mouse: legenda ↔ fatia da pizza 3D, dica com o valor e coluna da tabela de ativos
      const pr = page.locator(".pleg .plrow >> visible=true").first();
      await pr.scrollIntoViewIfNeeded();
      await pr.hover();
      assert.equal(await page.locator("svg.hl .d3seg.on").count(), 1);
      const seg = page.locator(".d3seg >> visible=true").first();
      const bb = await seg.boundingBox();
      await page.mouse.move(bb.x + 3, bb.y + bb.height / 2);
      await page.waitForSelector(".c1tip:not([hidden])");
      // a tabela rola dentro da própria área: o "mouse em cima" é disparado numa célula de ativo
      await page.evaluate(() => document.querySelector("#atWrap tbody tr:not(.grow) td:nth-child(4)").dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
      await page.waitForFunction(() => document.querySelectorAll("#atWrap .colhl").length > 5);
    }
    // outro caso: o mesmo quadro muda de consolidação (mesma regra da V6)
    await page.selectOption(".selcase", "C1-2426");
    await page.waitForFunction(() => document.querySelector("#emb23 iframe").contentWindow.location.hash === "#/detalhe/CS-24099");
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consultor — Novo caso: cliente e envio em lote`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consultor/nova");
    // prospect sem dados: não avança e aponta o que falta
    await page.click(".wfoot button:has-text('Continuar')");
    await page.waitForSelector("#toast.show >> text=Complete os dados do prospect");
    assert.ok((await page.locator(".pbad").count()) > 0);
    // cliente da consultoria XP
    await page.click("button:has-text('Consultoria XP') >> nth=0");
    await page.fill("#clientq", "marina");
    await page.click("#clist button >> nth=0");
    await page.click(".wfoot button:has-text('Continuar')");
    await page.waitForSelector("h2:has-text('Arquivos do cliente')");
    assert.match(await page.textContent(".ready"), /25%/);
    // simulação do lote
    await page.click("button.simbtn");
    await page.waitForSelector("#toast.show >> text=Processamento de arquivos em lote concluído", { timeout: 20000 });
    const nums = await page.$$eval(".bres .sumgrid b", (b) => b.map((x) => x.firstChild.textContent.trim()));
    assert.deepEqual(nums, ["18", "7", "3", "8"]);
    await page.click(".bs-c .bf-err");
    assert.equal(await page.locator(".bsec .bs-body > .tscroll tbody tr").count(), 8);
    await page.click(".bs-c .bf-err"); // clicar de novo volta para todos
    assert.equal(await page.locator(".bsec .bs-body > .tscroll tbody tr").count(), 19);
    // arquivo de verdade: o extrato BTG de exemplo, lido no navegador
    await page.click("button:has-text('Limpar lote')");
    await page.click(".refc-b");
    await page.waitForSelector(".uplist li.st-ok", { timeout: 30000 });
    assert.match(await page.textContent(".ichips"), /BTG Pactual · 1/);
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consultor — Novo caso: conferência de ativos e envio`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consultor/nova");
    await page.click("button:has-text('Consultoria XP') >> nth=0");
    await page.fill("#clientq", "marina");
    await page.click("#clist button >> nth=0");
    await page.click(".wfoot button:has-text('Continuar')");
    await page.click("button.simbtn");
    await page.waitForSelector("#toast.show >> text=Processamento de arquivos em lote concluído", { timeout: 20000 });
    await page.click("[data-act=bulk-apply]");
    await page.waitForSelector("#atBody tr[data-aid]");
    // mesmos ativos e regras da V6_23: 18 dos extratos + 8 das contas XP (travadas)
    assert.equal(await page.locator("#atBody tr[data-aid]").count(), 26);
    assert.equal(await page.locator("#atBody tr.locked").count(), 8);
    assert.equal(await page.textContent("#lowN"), "7");
    assert.match(await page.textContent(".mxsum summary"), /26 com obrigatório faltando.*1 lacuna/);
    assert.equal(await page.getAttribute("#atBody tr[data-aid=a3] td.lowc input[data-f=vlCo]", "value"), "R$ 14.102,50");
    assert.equal(await page.locator("#atBody tr.locked input[data-f=nome]").first().evaluate((i) => i.readOnly), true);
    // visão geral da carteira: tocar numa instituição filtra a tabela
    assert.match(await page.textContent("#pctSec .ovk"), /R\$ 32\.865\.353,34/);
    await page.click("#pctSec .ovif[data-v='Safra']");
    assert.equal(await page.locator("#atBody tr[data-aid]").count(), 3);
    await page.click("#atInst button.on");
    // edição: corrigir a quantidade tira o destaque e recalcula o total
    await page.fill("#atBody tr[data-aid=a13] input[data-f=qtd]", "100");
    assert.equal(await page.inputValue("#atBody tr[data-aid=a13] input[data-f=total]"), "R$ 321,00");
    assert.equal(await page.textContent("#lowN"), "6");
    assert.match(await page.textContent("#saveState"), /não salvas/);
    // inclusão: "+ Adicionar ativo" leva à linha nova, que pede os campos obrigatórios
    await page.click("[data-act=add-asset1]");
    await page.locator("#draft1 .rowbtn.add").dispatchEvent("click");
    await page.waitForSelector("#toast.show >> text=Complete a linha");
    await page.selectOption("#draft1 select[data-draft=inst]", "safra");
    await page.fill("#draft1 input[data-draft=cod]", "TESTE1");
    await page.fill("#draft1 input[data-draft=nome]", "CDB Teste 100% CDI · 2030");
    await page.selectOption("#draft1 select[data-draft=classe]", "Renda fixa");
    await page.fill("#draft1 input[data-draft=qtd]", "10");
    await page.fill("#draft1 input[data-draft=preco]", "1000");
    await page.click("[data-act=add-asset1]");
    await page.locator("#draft1 .rowbtn.add").dispatchEvent("click");
    await page.waitForSelector("#toast.show >> text=Ativo incluído");
    assert.equal(await page.locator("#atBody tr[data-aid]").count(), 27);
    await page.locator("#atBody tr[data-aid=a1] .rsel").dispatchEvent("click");
    await page.click("[data-act=assets-save]");
    assert.match(await page.textContent("#saveState"), /Salvo às/);
    // envio
    await page.click("ol.stepper button[data-s='6']");
    const env = await page.textContent("section.envio");
    assert.match(env, /18 de 19 ativos dos extratos não foram marcados como revisados/);
    assert.match(env, /Ativos editados\s*1/);
    assert.match(env, /Ativos incluídos manualmente\s*1/);
    await page.click("[data-act=send-agg]");
    await page.waitForSelector(".sentov .num");
    const id = (await page.textContent(".sentov .num")).trim();
    assert.match(id, /^C1-\d+$/);
    await page.click(".sentov [data-sx=close]");
    const row = page.locator("tr.flash");
    assert.match(await row.textContent(), /Marina Duarte.*Em consolidação.*Julia Domeles/);
    await row.click();
    await page.waitForSelector("#atBody tr[data-aid]");
    assert.equal(await page.locator("#atBody tr[data-aid]").count(), 27);
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consultor — Novo caso: relatório de agregação`, async () => {
    const ctx = await browser.newContext({ ...device, acceptDownloads: true });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consultor/nova");
    await page.click("button:has-text('Consultoria XP') >> nth=0");
    await page.fill("#clientq", "marina");
    await page.click("#clist button >> nth=0");
    await page.click(".wfoot button:has-text('Continuar')");
    await page.click("button.simbtn");
    await page.waitForSelector("#toast.show >> text=Processamento de arquivos em lote concluído", { timeout: 20000 });
    await page.click("[data-act=bulk-apply]");
    await page.waitForSelector("#atBody tr[data-aid]");
    await page.click("[data-act=go-agg]");
    await page.waitForSelector("#stratSec .deck");
    // insights: o card abre a explicação
    assert.ok(await page.locator("#insSec .inscard").count() >= 3);
    await page.click("#insSec .inscard >> nth=0");
    assert.match(await page.textContent("#insModal .insmodal-card h3"), /Cenário global/);
    await page.click("#insModal .insmodal-x");
    assert.equal(await page.locator("#insModal").count(), 0);
    // Markowitz: escolher objetivo e aplicar como alvo do rebalanceamento
    await page.click("#mkFold summary");
    assert.match(await page.textContent("#mkSec .mkhero"), /Eficiência da carteira/);
    await page.click("#mkSec [data-mkobj=less]");
    await page.waitForFunction(() => document.querySelector("#mkSec [data-mkobj=less]")?.getAttribute("aria-checked") === "true");
    await page.click("#mkSec .mkwhat [data-mkapply=ch]");
    await page.waitForFunction(() => [...document.querySelectorAll("#rebTbl .tgd")].some((x) => x.textContent !== "0,0 p.p."));
    assert.equal(await page.textContent("#tgSum"), "Soma dos alvos: 100,0%");
    // alvo arrastável: o grupo muda e os outros compensam
    await page.click("[data-act=tg-reset]");
    await page.locator("#rebTbl .tgr[data-tg='2']").fill("30");
    assert.equal(await page.textContent("#rebTbl tr[data-g='2'] .tgv"), "30,0%");
    assert.equal(await page.textContent("#tgSum"), "Soma dos alvos: 100,0%");
    // Manter trava o grupo na posição atual
    await page.check("#rebTbl input[data-keep='0']");
    assert.equal(await page.locator("#rebTbl tr[data-g='0'].keep .tgr[disabled]").count(), 1);
    assert.equal(await page.textContent("#rebTbl tr[data-g='0'] .tga"), "Manter");
    // relatório estratégico: navegação entre slides
    const n0 = await page.textContent("#dkN");
    assert.match(n0, /^1 \/ \d+$/);
    await page.click("[data-act=dk-next]");
    assert.match(await page.textContent("#dkN"), /^2 \//);
    // tabela "incluir e excluir linhas": 26 ativos, contas XP também editáveis
    assert.equal(await page.locator("#mgBody tr[data-aid]").count(), 26);
    assert.equal(await page.locator("#mgBody input[readonly]").count(), 0);
    assert.equal(await page.textContent("#mgTotal"), "R$ 32.865.353,34");
    // sugestões do grupo entram na tabela e são confirmadas com OK
    await page.click("#rebTbl [data-act=sg-open][data-sugg='0']");
    assert.match(await page.textContent("#sgModal h3"), /Sugestões para Renda fixa/);
    await page.click("#sgModal [data-act=sg-add]");
    assert.equal(await page.locator("#mgBody tr.suggrow").count(), 6);
    await page.locator("#mgBody tr.suggrow .sugok").first().dispatchEvent("click");
    assert.equal(await page.locator("#mgBody tr.suggrow").count(), 5);
    assert.equal(await page.locator("#mgBody tr[data-aid]").count(), 32);
    // excluir uma linha
    await page.locator("#mgBody tr[data-aid=xa884512_0] .rowbtn.del").dispatchEvent("click");
    await page.waitForSelector("#toast.show >> text=Linha excluída");
    assert.equal(await page.locator("#mgBody tr[data-aid]").count(), 31);
    // download do relatório
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("[data-act=rep-dl]")]);
    assert.match(dl.suggestedFilename(), /^Relatorio_Estrategico_Marina_Duarte_\d{8}\.html$/);
    const html = fs.readFileSync(await dl.path(), "utf8");
    assert.match(html, /Relatório Estratégico/);
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
    // segue para o Envio
    await page.click("[data-act=w-goto][data-s='6']");
    await page.waitForSelector("section.envio");
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test(`${nome}: Consultor — Novo caso: extrato real na conferência`, async () => {
    const ctx = await browser.newContext({ ...device });
    const page = await ctx.newPage();
    const erros = [];
    page.on("pageerror", (e) => erros.push(e.message));
    await page.goto(BASE + "/consultor/nova");
    await page.click("button:has-text('Consultoria XP') >> nth=0");
    await page.fill("#clientq", "marina");
    await page.click("#clist button >> nth=0");
    await page.click(".wfoot button:has-text('Continuar')");
    await page.click(".refc-b");
    await page.waitForSelector(".uplist li.st-ok", { timeout: 30000 });
    await page.click("[data-act=bulk-apply]");
    await page.waitForSelector("#atBody tr[data-aid]", { timeout: 30000 });
    // só o que o leitor de PDF encontrou, sem ativos de demonstração; as contas XP continuam
    const btg = await page.locator("#atBody tr[data-aid^=m]").count();
    assert.ok(btg > 0, "nenhum ativo lido do extrato");
    assert.equal(await page.locator("#atBody tr[data-aid^=a]").count(), 0);
    assert.equal(await page.locator("#atBody tr[data-aid^=m] td.lowc").count(), 0);
    assert.equal(await page.locator("#pvBody object.pvobj").count(), 1);
    assert.deepEqual(erros, []);
    await ctx.close();
  });
}
