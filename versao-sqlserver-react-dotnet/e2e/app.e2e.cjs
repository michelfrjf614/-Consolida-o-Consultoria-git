/*
 * Teste ponta a ponta da versão SQL Server + React + .NET:
 * API publicada (dotnet publish) + SQL Server real + portal React + página V6 de verdade,
 * num Chromium simulando um celular Android e um computador.
 *
 * Variáveis:
 *   E2E_SQLSERVER   conexão com o servidor (sem banco), ex.: Server=localhost,1433;User Id=sa;Password=...;TrustServerCertificate=True
 *   E2E_APP_HTML    página real (padrão: ../app-html/app.html). Sem ela, o teste é pulado.
 *   E2E_API_DLL     padrão: ../backend/out/Consolidacao.Api.dll (gerado por "dotnet publish -c Release -o out")
 */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const ROOT = path.join(__dirname, "..");
const HTML = process.env.E2E_APP_HTML || path.join(ROOT, "app-html", "app.html");
const DLL = process.env.E2E_API_DLL || path.join(ROOT, "backend", "out", "Consolidacao.Api.dll");
const SERVER = process.env.E2E_SQLSERVER;
const PORT = 5399, FAKE_AI = 5397;
const BASE = `http://localhost:${PORT}`;
const USER = "admin", PASS = "senha-e2e-123";
const skip = (!fs.existsSync(HTML) && `página não encontrada em ${HTML}`) || (!SERVER && "E2E_SQLSERVER não definido") || (!fs.existsSync(DLL) && `API não publicada em ${DLL}`);
const DB = `consolidacao_e2e_${Date.now()}`;

let api, browser, fake, log = "";
const aiCalls = [];

function sql(query) {
  // usa o sqlcmd de dentro do container do SQL Server se existir; senão o sqlcmd local
  const container = process.env.E2E_SQLCMD_CONTAINER;
  const pw = /Password=([^;]+)/i.exec(SERVER)[1];
  const args = ["-C", "-S", "localhost", "-U", "sa", "-P", pw, "-b", "-Q", query];
  return container
    ? execFileSync("docker", ["exec", container, "/opt/mssql-tools18/bin/sqlcmd", ...args]).toString()
    : execFileSync("sqlcmd", args).toString();
}

async function waitFor(fn, ms = 15000, msg = "tempo esgotado") {
  const t0 = Date.now();
  for (;;) {
    try { const v = await fn(); if (v) return v; } catch (_) {}
    if (Date.now() - t0 > ms) throw new Error(msg);
    await new Promise((r) => setTimeout(r, 250));
  }
}

function startApi() {
  api = spawn("dotnet", [DLL], {
    cwd: path.dirname(DLL),
    env: { ...process.env, ASPNETCORE_ENVIRONMENT: "Production", PORT: String(PORT),
      DATABASE_CONNECTION: `${SERVER.replace(/;?$/, ";")}Database=${DB}`, ADMIN_PASSWORD: PASS, APP_HTML_PATH: HTML,
      ANTHROPIC_API_KEY: "sk-fake", ANTHROPIC_BASE_URL: `http://localhost:${FAKE_AI}`, Logging__LogLevel__Default: "Warning" },
  });
  api.stdout.on("data", (d) => (log += d));
  api.stderr.on("data", (d) => (log += d));
  return waitFor(async () => (await fetch(BASE + "/healthz").catch(() => null))?.ok, 60000, "API não subiu:\n" + log);
}
async function stopApi() {
  if (!api) return;
  api.kill("SIGTERM");
  await new Promise((r) => api.once("exit", r));
  api = null;
}

/** Imita a API de Messages da Anthropic (resposta JSON, sem custo e sem chave real). */
function startFakeAi() {
  fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body);
      aiCalls.push({ url: req.url, headers: req.headers, body: j });
      const text = JSON.stringify({ markdown: "# Extrato\n| Ativo | Valor |\n|---|---|\n| CDB | 1.000,00 |", imagens: j.messages[0].content.filter((c) => c.type === "image").length });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "msg_fake", type: "message", role: "assistant", model: j.model, content: [{ type: "text", text }],
        stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 12, output_tokens: 30 } }));
    });
  }).listen(FAKE_AI);
}

async function newSession(device) {
  const ctx = await browser.newContext({ ...device, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "/");
  await page.waitForURL(/\/login/);
  await page.fill("#u", USER);
  await page.fill("#p", PASS);
  await page.click("#entrar");
  await page.waitForSelector("text=Abrir aplicação");
  return { ctx, page, errors };
}

async function openApp(page) {
  await Promise.all([page.waitForURL(/\/app$/), page.click(".hero >> text=Abrir aplicação")]);
  return frameOf(page, "consultor");
}

async function frameOf(page, pane) {
  const h = await page.waitForSelector(`#pane-${pane} iframe`, { state: "attached", timeout: 30000 });
  const f = await h.contentFrame();
  await f.waitForLoadState("domcontentloaded");
  return f;
}

const kvOnServer = (page) => page.request.get(BASE + "/api/kv").then((r) => r.json()).then((j) => j.entries);
const favPages = async (page) => { const v = (await kvOnServer(page))["catch1-soma-fav"]; return v ? JSON.parse(v).pages : []; };
const toggleFav = (frame, k) => frame.evaluate((key) => ACT["fav-page"]({ dataset: { k: key } }), k);

before(async () => {
  if (skip) return;
  sql(`CREATE DATABASE [${DB}]`);
  startFakeAi();
  await startApi();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await stopApi();
  fake?.close();
  if (!skip) try { sql(`ALTER DATABASE [${DB}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${DB}]`); } catch (_) {}
});

test("celular: login no portal React, painel e aplicação V6 com o bridge", { skip }, async () => {
  const s = await newSession(devices["Pixel 7"]);
  await s.page.waitForSelector(".stat >> text=SQL Server");
  const txt = await s.page.textContent("main");
  assert.match(txt, /SQL Server/);
  assert.match(txt, /Importada na inicialização/);
  const w = await s.page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(w[0] <= w[1], `rolagem lateral no portal: ${w}`);
  const f = await openApp(s.page);
  await f.waitForFunction(() => typeof ACT !== "undefined", null, { timeout: 30000 });
  const rt = await s.page.evaluate(async () => [!!(await window.claude.use("sample")), typeof (await window.claude.use("downloads")).save]);
  assert.deepEqual(rt, [true, "function"]);
  assert.deepEqual(s.errors, []);
  await s.ctx.close();
});

test("favorito vai para o SQL Server e volta em outro aparelho", { skip }, async () => {
  const phone = await newSession(devices["Pixel 7"]);
  const f = await openApp(phone.page);
  await f.waitForFunction(() => typeof ACT !== "undefined", null, { timeout: 30000 });
  await toggleFav(f, "casos");
  await waitFor(async () => (await favPages(phone.page)).includes("casos"), 10000, "favorito não chegou ao servidor");
  await phone.ctx.close();

  const mac = await newSession(devices["Desktop Chrome"]);
  const f2 = await openApp(mac.page);
  await f2.waitForFunction(() => typeof ACT !== "undefined", null, { timeout: 30000 });
  assert.match(await f2.evaluate(() => localStorage.getItem("catch1-soma-fav")), /casos/);
  await toggleFav(f2, "guias");
  await waitFor(async () => { const p = await favPages(mac.page); return p.includes("guias") && p.includes("casos"); }, 10000, "a página não usou o dado restaurado");
  await mac.ctx.close();
});

test("caso enviado do Consultor: salvo, listado no portal React e reexibido no Consolidador", { skip }, async () => {
  const s = await newSession(devices["Pixel 7"]);
  const f = await openApp(s.page);
  await f.waitForFunction(() => typeof window.__seedPayload === "function", null, { timeout: 30000 });
  await f.evaluate(() => {
    const p = JSON.parse(window.__seedPayload());
    p.id = "C1-9001"; p.cli = "Cliente E2E";
    window.parent.postMessage({ type: "c1-case", payload: p }, "*");
  });
  await waitFor(async () => (await (await s.page.request.get(BASE + "/api/cases")).json()).cases.some((c) => c.id === "C1-9001"), 10000, "caso não chegou ao servidor");
  // portal React: lista e detalhe
  await s.page.goto(BASE + "/casos");
  await s.page.fill('input[type="search"]', "e2e");
  await s.page.click("text=C1-9001");
  await s.page.waitForSelector("h2:has-text('Cliente E2E')");
  await s.ctx.close();

  const d = await newSession(devices["Desktop Chrome"]);
  await openApp(d.page);
  await d.page.click("#tab-consolidador");
  const c = await frameOf(d.page, "consolidador");
  await c.waitForFunction(() => /C1-9001|Cliente E2E/i.test(document.body.innerText), null, { timeout: 30000 });
  await d.ctx.close();
});

test("IA: página → bridge → API .NET → SDK da Anthropic → JSON de volta (servidor de IA simulado)", { skip }, async () => {
  const s = await newSession(devices["Desktop Chrome"]);
  await openApp(s.page);
  const out = await s.page.evaluate(async () => {
    const smp = await window.claude.use("sample");
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    return smp.json('Faça OCR. Responda só JSON: {"markdown":"..."}', { images: [new Blob([png], { type: "image/png" })] });
  });
  assert.equal(out.imagens, 1);
  assert.match(out.markdown, /\| CDB \| 1\.000,00 \|/);
  const req = aiCalls.at(-1);
  assert.match(req.url, /^\/v1\/messages/);
  assert.ok(req.headers["x-api-key"] === "sk-fake" || req.headers.authorization === "Bearer sk-fake", "chave não enviada pelo servidor");
  assert.equal(req.body.model, "claude-opus-5-5");
  assert.equal(req.body.fallbacks, "default");
  assert.deepEqual(req.body.messages[0].content.map((c) => c.type), ["image", "text"]);
  assert.ok(!(await s.page.content()).includes("sk-fake"), "a chave apareceu na página");
  await s.ctx.close();
});

test("portal React no celular: versões, dados e integrações", { skip }, async () => {
  const s = await newSession(devices["Pixel 7"]);
  await s.page.click("nav >> text=Versões da página");
  await s.page.waitForSelector("td:has-text('Importada na inicialização')");
  await s.page.click("nav >> text=Integrações");
  await s.page.waitForSelector("td:has-text('gorila')");
  assert.match(await s.page.textContent("main"), /desativada/);
  await s.page.click("nav >> text=Dados");
  const exp = await (await s.page.request.get(BASE + "/api/export")).json();
  assert.equal(exp.format, "consolidacao-export");
  assert.ok(exp.cases.some((c) => c.id === "C1-9001"));
  const w = await s.page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(w[0] <= w[1], `rolagem lateral: ${w}`);
  await s.ctx.close();
});

test("dados e sessão sobrevivem a reinício do servidor (SQL Server + chaves no banco)", { skip }, async () => {
  const s = await newSession(devices["Pixel 7"]);
  await stopApi();
  await startApi();
  // mesmo cookie de antes do reinício continua válido
  const me = await s.page.request.get(BASE + "/api/auth/me");
  assert.equal(me.status(), 200);
  assert.ok((await favPages(s.page)).includes("casos"));
  assert.ok((await (await s.page.request.get(BASE + "/api/cases")).json()).cases.some((c) => c.id === "C1-9001"));
  await s.ctx.close();
});
