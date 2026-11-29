/*
 * IA ponta a ponta sem custo: a página chama window.claude.use("sample").json(...)
 * → bridge → POST /api/ai/json → SDK da Anthropic (streaming) → um servidor FALSO local
 * que imita a API de Messages. Prova a cadeia inteira sem chave real e sem gastar.
 */
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const PORT = 3398, FAKE = 3397;
const received = [];
let fake, server, browser, log = "";

function sse(res, events) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
  for (const e of events) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
  res.end();
}

before(async () => {
  fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const j = JSON.parse(body);
      received.push({ url: req.url, headers: req.headers, body: j });
      const text = JSON.stringify({ markdown: "# Extrato\n| Ativo | Valor |\n|---|---|\n| CDB | 1.000,00 |", imagens: j.messages[0].content.filter((c) => c.type === "image").length });
      sse(res, [
        { type: "message_start", message: { id: "msg_fake", type: "message", role: "assistant", model: j.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 12, output_tokens: 1 } } },
        { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: text.slice(0, 20) } },
        { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: text.slice(20) } },
        { type: "content_block_stop", index: 0 },
        { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 30 } },
        { type: "message_stop" },
      ]);
    });
  }).listen(FAKE);

  server = spawn(process.execPath, [path.join(ROOT, "dist", "main.js")], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: "development", PORT: String(PORT), DATABASE_URL: "", APP_HTML_PATH: "nao-existe.html",
      ADMIN_PASSWORD: "x", ANTHROPIC_API_KEY: "sk-fake", ANTHROPIC_BASE_URL: `http://localhost:${FAKE}`, LOG_LEVEL: "warn" },
  });
  server.stdout.on("data", (d) => (log += d));
  server.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 120; i++) {
    if ((await fetch(`http://localhost:${PORT}/healthz`).catch(() => null))?.ok) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server?.kill("SIGTERM");
  fake?.close();
});

test("página → bridge → servidor → API de IA (streaming) → JSON de volta na página", async () => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  // envia uma página mínima e entra nela
  await page.goto(`http://localhost:${PORT}/login`);
  await page.fill("#u", "admin");
  await page.fill("#p", "x");
  await Promise.all([page.waitForURL(/\/(app|admin)/), page.click("#b")]);
  const up = await page.request.put(`http://localhost:${PORT}/api/app-versions?filename=t.html`, {
    headers: { "content-type": "text/html", "x-app-csrf": "1" },
    data: "<!doctype html><html><head></head><body>ok</body></html>",
  });
  assert.equal(up.status(), 201, log);
  await page.goto(`http://localhost:${PORT}/app`);

  const out = await page.evaluate(async () => {
    const s = await window.claude.use("sample");
    const lim = await s.limits();
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
    const r = await s.json("Faça OCR. Responda só JSON: {\"markdown\":\"...\"}", { images: [new Blob([png], { type: "image/png" })], modelTier: "default" });
    return { lim, r };
  });
  assert.equal(out.lim.images.maxCount, 20);
  assert.equal(out.r.imagens, 1);
  assert.match(out.r.markdown, /\| CDB \| 1\.000,00 \|/);

  const req = received.at(-1);
  assert.match(req.url, /^\/v1\/messages/);
  // a chave sai do SERVIDOR, nunca do navegador (o SDK pode usar x-api-key ou Authorization)
  assert.ok(req.headers["x-api-key"] === "sk-fake" || req.headers.authorization === "Bearer sk-fake", "chave não enviada pelo servidor");
  assert.equal(req.body.model, "claude-opus-5-5");
  assert.equal(req.body.stream, true);
  assert.equal(req.body.fallbacks, "default");
  assert.deepEqual(req.body.messages[0].content.map((c) => c.type), ["image", "text"]);
  assert.equal(req.body.messages[0].content[0].source.media_type, "image/png");
  // a chave nunca aparece na página
  assert.ok(!(await page.content()).includes("sk-fake"));
  await ctx.close();
});
