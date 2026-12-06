/*
 * Teste do MODO DEMONSTRAÇÃO (o build publicado na Vercel): sem servidor e sem banco.
 * Serve frontend/dist como a Vercel faz (arquivo estático ou index.html) e percorre todas as telas
 * num Chromium simulando um celular. Usa uma página de teste que imita a V6 (casca + módulo em iframe
 * que grava no localStorage e envia um caso ao Consolidador). Pré-requisito: npm run build:demo.
 */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const DIST = path.join(__dirname, "..", "frontend", "dist");
const PORT = 5398;
const BASE = `http://localhost:${PORT}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };

// Página que imita a V6: a casca repassa "c1-case" ao módulo; o módulo grava favoritos e lista os casos recebidos.
const MODULO = `<!doctype html><html><body><h1>Consultor</h1><ul id="recebidos"></ul>
<button id="fav" onclick="localStorage.setItem('catch1-soma-fav', JSON.stringify({pages:['casos']}));this.textContent='salvo'">Favoritar</button>
<button id="enviar" onclick="parent.postMessage({type:'c1-case',payload:{id:'C1-DEMO',cli:'Cliente Demo',assets:[1,2]}},'*')">Enviar caso</button>
<script>addEventListener('message',function(e){if(e.data&&e.data.type==='c1-case'){var li=document.createElement('li');li.textContent=e.data.payload.id;document.getElementById('recebidos').appendChild(li)}});</script></body></html>`;
const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Product Setup teste</title></head><body>
<nav><button id="tab">Consultor</button></nav><main id="m"></main>
<script>var Q=[];var f=document.createElement('iframe');f.srcdoc=${JSON.stringify(MODULO).replace(/<\//g, "<\\/")};document.getElementById('m').appendChild(f);
addEventListener('message',function(e){var d=e.data;if(!d||d.type!=='c1-case')return;Q.push(d);if(f.contentWindow!==e.source)try{f.contentWindow.postMessage(d,'*')}catch(_){}});
f.addEventListener('load',function(){Q.forEach(function(d){f.contentWindow.postMessage(d,'*')})});</script></body></html>`;

let server, browser;

before(async () => {
  assert.ok(fs.existsSync(path.join(DIST, "index.html")), "rode antes: npm run build:demo");
  server = http.createServer((req, res) => {
    const p = path.join(DIST, decodeURIComponent(new URL(req.url, BASE).pathname));
    const file = p.startsWith(DIST) && fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(DIST, "index.html"); // = rewrite da Vercel
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  }).listen(PORT);
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.close();
});

test("modo demonstração: todas as telas navegáveis sem servidor, página aberta e dados preservados", async () => {
  const ctx = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const semRolagem = async () => {
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    assert.ok(w[0] <= w[1], `rolagem lateral: ${w} em ${page.url()}`);
  };

  // sem login: qualquer rota leva ao login
  await page.goto(BASE + "/casos");
  await page.waitForURL(/\/login\?next=/);
  await page.waitForSelector("text=Modo demonstração");
  await page.fill("#u", "michel");
  await page.fill("#p", "qualquer");
  await page.click("#entrar");
  await page.waitForURL(/\/casos$/);

  // todas as telas do menu abrem
  for (const [menu, esperado] of [
    ["Painel", "Este navegador"],
    ["Versões da página", "Nenhuma versão enviada"],
    ["Casos", "Nenhum caso enviado ainda"],
    ["Dados", "Exportar (.json)"],
    ["Integrações", "gorila"],
  ]) {
    await page.click(`nav >> text=${menu}`);
    await page.waitForSelector(`text=${esperado}`);
    await semRolagem();
  }

  // abrir a aplicação sem página enviada: mensagem clara
  await page.goto(BASE + "/app");
  await page.waitForSelector("text=Nenhuma página enviada neste navegador");

  // enviar a página (fica só no navegador) e abrir
  await page.goto(BASE + "/versoes");
  await page.setInputFiles("#html", { name: "Product_Setup_teste.html", mimeType: "text/html", buffer: Buffer.from(PAGINA) });
  await page.fill('input[placeholder^="Nome da versão"]', "V6 teste");
  await page.click("text=Enviar e ativar");
  await page.waitForSelector("text=Versão enviada e ativada");
  await page.waitForSelector("td:has-text('V6 teste')");
  await page.goto(BASE + "/");
  await Promise.all([page.waitForURL(/\/app$/), page.click(".hero >> text=Abrir aplicação")]);
  await page.waitForSelector("#tab");
  assert.equal(await page.title(), "Product Setup teste");
  let mod = await (await page.waitForSelector("iframe")).contentFrame();
  await mod.click("#fav");
  await mod.click("#enviar");
  // o bridge local guardou o caso (no V6 quem recebe é o Consolidador, outro iframe; aqui conferimos o armazenamento)
  await page.waitForFunction(() => !!JSON.parse(localStorage.getItem("demo:cases") || "{}")["C1-DEMO"]);
  assert.equal(await page.evaluate(async () => (await window.claude.use("sample")) === null && typeof (await window.claude.use("downloads")).save), "function");

  // fechar e reabrir: favorito e caso continuam
  await page.goto(BASE + "/app");
  mod = await (await page.waitForSelector("iframe")).contentFrame();
  await mod.waitForSelector("#recebidos li:has-text('C1-DEMO')");
  assert.match(await mod.evaluate(() => localStorage.getItem("catch1-soma-fav")), /casos/);

  // o caso aparece no portal React, com detalhe
  await page.goto(BASE + "/casos");
  await page.click("text=C1-DEMO");
  await page.waitForSelector("h2:has-text('Cliente Demo')");

  // exportar e importar (mesmo formato das versões com servidor)
  const exp = await page.evaluate(async () => (await fetch("/api/export")).json());
  assert.equal(exp.format, "consolidacao-export");
  assert.ok(exp.cases.some((c) => c.id === "C1-DEMO"));
  assert.ok(exp.kv.some((e) => e.key === "catch1-soma-fav"));
  const ctx2 = await browser.newContext({ ...devices["Desktop Chrome"] });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + "/login");
  await p2.fill("#u", "outro");
  await p2.fill("#p", "x");
  await p2.click("#entrar");
  await p2.waitForSelector("text=Este navegador");
  await p2.goto(BASE + "/dados");
  await p2.setInputFiles('input[type="file"]', { name: "export.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(exp)) });
  await p2.click("text=Conferir antes");
  await p2.waitForSelector("text=Casos: 1 novos");
  await p2.click("button:has-text('Importar')");
  await p2.waitForSelector("text=Importação concluída");
  await p2.goto(BASE + "/casos");
  await p2.waitForSelector("text=C1-DEMO");
  await ctx2.close();

  // excluir caso e sair
  await page.goto(BASE + "/casos/C1-DEMO");
  await page.click("text=Excluir caso");
  await page.waitForURL(/\/casos$/);
  await page.waitForSelector("text=Nenhum caso enviado ainda");
  await page.click("text=Sair");
  await page.waitForURL(/\/login/);
  assert.deepEqual(errors, []);
  await ctx.close();
});
