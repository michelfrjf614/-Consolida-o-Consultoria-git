/* Teste no navegador (Chromium) do app React publicado: celular e computador. Pré-requisito: npm run build. */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const DIST = path.join(__dirname, "..", "dist");
const BASE = "http://localhost:5396";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".pdf": "application/pdf", ".md": "text/markdown" };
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
    for (const [aba, texto] of [["Consultor", "Meus casos"], ["Insights", "Qualidade da IA"], ["Consolidador", "Ler um extrato em PDF"]]) {
      await page.click(`.modnav >> text=${aba}`);
      await page.waitForSelector(`text=${texto}`);
    }
    await page.click(".subtabs >> text=Fila de Consolidação");
    await page.waitForSelector("h1:has-text('Fila de Consolidação')");
    // recarregar numa rota interna continua funcionando
    await page.reload();
    await page.waitForSelector("h1:has-text('Fila de Consolidação')");
    assert.deepEqual(erros, []);
    await ctx.close();
  });
}
