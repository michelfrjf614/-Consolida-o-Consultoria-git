/*
 * Teste ponta a ponta: servidor real (dist/) + PostgreSQL real + a página V6 de verdade
 * num navegador Chromium, simulando um celular Android e um computador.
 *
 * Requisitos: `npm run build`, PostgreSQL acessível em E2E_DATABASE_URL e a página em
 * E2E_APP_HTML (padrão: app-html/app.html). Sem a página, o teste é pulado.
 */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { chromium, devices } = require("playwright");

const ROOT = path.join(__dirname, "..");
const HTML = process.env.E2E_APP_HTML || path.join(ROOT, "app-html", "app.html");
const DB = process.env.E2E_DATABASE_URL || "postgres://app:app@localhost:5432/consolidacao_e2e";
const PORT = Number(process.env.E2E_PORT || 3399);
const BASE = `http://localhost:${PORT}`;
const USER = "admin";
const PASS = "senha-e2e-123";
const skip = !fs.existsSync(HTML) && `página não encontrada em ${HTML}`;

let server, browser, serverLog = "";

async function resetDb() {
  const { Client } = require("pg");
  const c = new Client({ connectionString: DB });
  await c.connect();
  await c.query("DROP TABLE IF EXISTS app_versions, kv_entries, cases, ai_requests, integration_logs, schema_migrations CASCADE");
  await c.end();
}

function startServer() {
  server = spawn(process.execPath, [path.join(ROOT, "dist", "main.js")], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: "production", PORT: String(PORT), DATABASE_URL: DB, DATABASE_SSL: "disable",
      ADMIN_PASSWORD: PASS, SESSION_SECRET: "e".repeat(48), APP_HTML_PATH: HTML, ANTHROPIC_API_KEY: "", LOG_LEVEL: "warn" },
  });
  server.stdout.on("data", (d) => (serverLog += d));
  server.stderr.on("data", (d) => (serverLog += d));
  return waitFor(async () => (await fetch(BASE + "/healthz").catch(() => null))?.ok, 30000, "servidor não subiu:\n" + serverLog);
}
async function stopServer() {
  if (!server) return;
  server.kill("SIGTERM");
  await new Promise((r) => server.once("exit", r));
  server = null;
}

async function waitFor(fn, ms = 15000, msg = "tempo esgotado") {
  const t0 = Date.now();
  for (;;) {
    try { const v = await fn(); if (v) return v; } catch (_) {}
    if (Date.now() - t0 > ms) throw new Error(msg);
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function newSession(device) {
  const ctx = await browser.newContext({ ...device, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "/");
  assert.match(page.url(), /\/login/);
  await page.fill("#u", USER);
  await page.fill("#p", PASS);
  await Promise.all([page.waitForURL(/\/app/), page.click("#b")]);
  return { ctx, page, errors };
}

async function frameOf(page, pane) {
  const h = await page.waitForSelector(`#pane-${pane} iframe`, { state: "attached", timeout: 30000 });
  const f = await h.contentFrame();
  await f.waitForLoadState("domcontentloaded");
  return f;
}

const kvOnServer = (page) => page.request.get(BASE + "/api/kv").then((r) => r.json()).then((j) => j.entries);
const casesOnServer = (page) => page.request.get(BASE + "/api/cases").then((r) => r.json()).then((j) => j.cases);

before(async () => {
  if (skip) return;
  await resetDb();
  await startServer();
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  await stopServer();
});

test("celular Android: login, página V6 carrega com o bridge, layout sem rolagem lateral", { skip }, async () => {
  const { ctx, page, errors } = await newSession(devices["Pixel 7"]);
  await page.waitForSelector("#tab-consultor");
  const tabs = await page.$$eval("nav[role=tablist] button", (b) => b.map((x) => x.textContent.trim()));
  assert.ok(tabs.includes("Consultor") && tabs.includes("Consolidador"), "abas: " + tabs.join(","));
  const f = await frameOf(page, "consultor");
  await f.waitForFunction(() => typeof ACT !== "undefined", null, { timeout: 30000 });
  const width = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(width[0] <= width[1], `rolagem lateral: ${width}`);
  // runtime substituído: IA desativada (sem chave) e downloads disponível
  const rt = await page.evaluate(async () => [await window.claude.use("sample"), typeof (await window.claude.use("downloads")).save]);
  assert.deepEqual(rt, [null, "function"]);
  // o iframe recebeu o mesmo runtime pela casca da página
  assert.equal(await f.evaluate(async () => typeof window.claude.use), "function");
  assert.deepEqual(errors, [], "erros de JavaScript na página");
  await ctx.close();
});

const favPages = async (page) => {
  const v = (await kvOnServer(page))["catch1-soma-fav"];
  return v ? JSON.parse(v).pages : [];
};
const toggleFav = (frame, k) => frame.evaluate((key) => ACT["fav-page"]({ dataset: { k: key } }), k);

test("dado gravado pela página (favorito) vai para o banco e volta em outro aparelho", { skip }, async () => {
  const phone = await newSession(devices["Pixel 7"]);
  const f = await frameOf(phone.page, "consultor");
  await f.waitForFunction(() => typeof ACT !== "undefined", null, { timeout: 30000 });
  // ação original da página (estrela de favorito em "Meus casos"), que grava no localStorage do módulo
  await toggleFav(f, "casos");
  await waitFor(async () => (await favPages(phone.page)).includes("casos"), 10000, "favorito não chegou ao servidor");

  // "fechar e reabrir o navegador": nova página no mesmo aparelho
  await phone.page.close();
  const again = await phone.ctx.newPage();
  await again.goto(BASE + "/app");
  const f2 = await frameOf(again, "consultor");
  await f2.waitForFunction(() => typeof ACT !== "undefined", null, { timeout: 30000 });
  assert.match(await f2.evaluate(() => localStorage.getItem("catch1-soma-fav")), /casos/);
  await phone.ctx.close();

  // outro aparelho (computador, navegador limpo): o dado vem do servidor e a página o usa
  const mac = await newSession(devices["Desktop Chrome"]);
  const f3 = await frameOf(mac.page, "consultor");
  await f3.waitForFunction(() => typeof ACT !== "undefined", null, { timeout: 30000 });
  assert.match(await f3.evaluate(() => localStorage.getItem("catch1-soma-fav")), /casos/, "não restaurou no outro aparelho");
  // Se a página não tivesse carregado "casos" do armazenamento restaurado, ao salvar outro favorito ele sumiria.
  await toggleFav(f3, "guias");
  await waitFor(async () => {
    const p = await favPages(mac.page);
    return p.includes("guias") && p.includes("casos");
  }, 10000, "a página não usou o dado restaurado");
  assert.deepEqual(mac.errors, []);
  await mac.ctx.close();
});

test("caso enviado do Consultor fica salvo e aparece no Consolidador depois de reabrir", { skip }, async () => {
  const s = await newSession(devices["Pixel 7"]);
  const f = await frameOf(s.page, "consultor");
  await f.waitForFunction(() => typeof window.__seedPayload === "function", null, { timeout: 30000 });
  // usa o próprio gerador de payload da página e envia como o botão "Enviar para consolidação" faz
  await f.evaluate(() => {
    const p = JSON.parse(window.__seedPayload());
    p.id = "C1-9001"; p.cli = "Cliente E2E";
    window.parent.postMessage({ type: "c1-case", payload: p }, "*");
  });
  const list = await waitFor(async () => {
    const c = await casesOnServer(s.page);
    return c.find((x) => x.id === "C1-9001") && c;
  }, 10000, "caso não chegou ao servidor");
  assert.equal(list.find((x) => x.id === "C1-9001").clientName, "Cliente E2E");
  await s.ctx.close();

  const s2 = await newSession(devices["Desktop Chrome"]);
  await s2.page.click("#tab-consolidador");
  const c = await frameOf(s2.page, "consolidador");
  // o caso salvo é reenviado pelo bridge e aparece na tela do Consolidador
  await c.waitForFunction(() => /C1-9001|Cliente E2E/i.test(document.body.innerText), null, { timeout: 30000 });
  await s2.ctx.close();
});

test("servidor indisponível: a página avisa e salva quando a conexão volta", { skip }, async () => {
  const s = await newSession(devices["Pixel 7"]);
  const f = await frameOf(s.page, "consultor");
  await f.waitForFunction(() => typeof ACT !== "undefined", null, { timeout: 30000 });
  await s.page.route("**/api/kv", (r) => r.abort("connectionrefused"));
  await toggleFav(f, "inicio");
  await s.page.waitForSelector("text=Sem conexão com o servidor", { timeout: 10000 });
  assert.ok(!(await favPages(s.page)).includes("inicio"));
  await s.page.unroute("**/api/kv");
  await waitFor(async () => (await favPages(s.page)).includes("inicio"), 20000, "não salvou depois que a conexão voltou");
  await s.ctx.close();
});

test("tela de administração no celular mostra a versão ativa e as integrações", { skip }, async () => {
  const s = await newSession(devices["Pixel 7"]);
  await s.page.goto(BASE + "/admin");
  await s.page.waitForSelector("#vers tr");
  const txt = await s.page.textContent("main");
  assert.match(txt, /Importada na inicialização/);
  assert.match(txt, /gorila/);
  assert.match(txt, /desativada/);
  const width = await s.page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(width[0] <= width[1], `rolagem lateral no admin: ${width}`);
  // exportar funciona
  const exp = await s.page.request.get(BASE + "/api/export");
  const file = await exp.json();
  assert.equal(file.format, "consolidacao-export");
  assert.ok(file.cases.some((c) => c.id === "C1-9001"));
  await s.ctx.close();
});

test("dados sobrevivem a reinício do servidor (persistência no PostgreSQL)", { skip }, async () => {
  await stopServer();
  await startServer();
  const s = await newSession(devices["Pixel 7"]);
  assert.ok((await favPages(s.page)).includes("casos"));
  assert.ok((await casesOnServer(s.page)).some((c) => c.id === "C1-9001"));
  await s.ctx.close();
});
