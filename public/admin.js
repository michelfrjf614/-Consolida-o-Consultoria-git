(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const mb = (n) => (n / 1048576).toFixed(1) + " MB";
  const when = (d) => (d ? new Date(d).toLocaleString("pt-BR") : "—");
  let me = null;

  async function api(method, url, body, headers) {
    const r = await fetch(url, {
      method, credentials: "same-origin",
      headers: Object.assign({ "X-App-Csrf": "1" }, body !== undefined && !(typeof body === "string") ? { "Content-Type": "application/json" } : {}, headers || {}),
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    if (r.status === 401) { location.href = "/login?next=/admin"; throw new Error("sessão expirada"); }
    const t = await r.text();
    let d = null; try { d = t ? JSON.parse(t) : null; } catch (_) { d = { message: t }; }
    if (!r.ok) { const e = new Error((d && d.message) || "HTTP " + r.status); e.details = d && d.details; throw e; }
    return d;
  }
  function show(el, kind, text) { el.className = "msg " + kind; el.textContent = text; }

  async function loadSystem() {
    const s = await api("GET", "/api/system");
    me = s.user;
    const v = s.activeVersion;
    $("sys").innerHTML = [
      ["Usuário", `${esc(s.user.username)} (${s.user.role === "admin" ? "administrador" : "usuário"})`],
      ["Banco de dados", s.persistent ? `${esc(s.database)} — dados salvos` : `<span class="pill bad">em memória</span> os dados somem ao reiniciar`],
      ["IA (leitura de PDF)", s.ai.enabled ? `<span class="pill on">ativa</span> ${esc(s.ai.model)}` : `<span class="pill off">desativada</span> defina ANTHROPIC_API_KEY para ativar`],
      ["Página ativa", v ? `${esc(v.label)} · ${esc(v.filename)} · ${mb(v.sizeBytes)} · ${when(v.uploadedAt)}` : "nenhuma"],
    ].map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join("");
    if (s.warnings.length) show($("sysWarn"), "warn", s.warnings.join("\n")); else $("sysWarn").className = "msg";
    if (!v) $("noPage").className = "msg warn"; else $("noPage").style.display = "none";
    const admin = me.role === "admin";
    ["up", "impGo", "impCheck"].forEach((id) => ($(id).disabled = !admin));
  }

  async function loadVersions() {
    const { versions } = await api("GET", "/api/app-versions");
    $("vers").innerHTML = versions.length ? versions.map((v) => `<tr>
      <td>${esc(v.label)} ${v.isActive ? '<span class="pill on">ativa</span>' : ""}</td>
      <td>${esc(v.filename)}</td><td>${mb(v.sizeBytes)}</td><td>${when(v.uploadedAt)}<br><small>${esc(v.uploadedBy)}</small></td>
      <td class="row">${v.isActive ? "" : `<button class="btn" data-act="${v.id}" type="button">Ativar</button>`}
        ${me && me.role === "admin" ? `<a class="btn" href="/api/app-versions/${v.id}/download">Baixar</a>` : ""}</td></tr>`).join("")
      : `<tr><td colspan="5">Nenhuma versão enviada.</td></tr>`;
  }

  async function loadIntegrations() {
    const { integrations } = await api("GET", "/api/integrations");
    $("ints").innerHTML = integrations.map((i) => {
      const st = !i.enabled ? '<span class="pill off">desativada</span>' : !i.configured ? '<span class="pill off">sem credencial</span>'
        : i.circuit === "open" ? '<span class="pill bad">fora do ar</span>' : '<span class="pill on">ativa</span>';
      return `<tr><td>${esc(i.name)}</td><td>${i.kind.toUpperCase()}</td><td>${st}</td>
        <td>${esc(i.note || i.lastError || "")}${i.lastCheckAt ? `<br><small>último teste: ${when(i.lastCheckAt)}</small>` : ""}</td>
        <td><button class="btn" data-check="${esc(i.name)}" type="button" ${i.enabled && i.configured && me.role === "admin" ? "" : "disabled"}>Testar</button></td></tr>`;
    }).join("") || `<tr><td colspan="5">Nenhuma integração registrada.</td></tr>`;
  }

  document.addEventListener("click", async (e) => {
    const act = e.target.closest("[data-act]");
    if (act) {
      act.disabled = true;
      try { await api("POST", `/api/app-versions/${act.dataset.act}/activate`); await Promise.all([loadVersions(), loadSystem()]); show($("upMsg"), "ok", "Versão ativada."); }
      catch (err) { show($("upMsg"), "err", err.message); act.disabled = false; }
      return;
    }
    const chk = e.target.closest("[data-check]");
    if (chk) {
      chk.disabled = true; const out = $("intOut"); out.hidden = false; out.textContent = "Testando " + chk.dataset.check + "…";
      try { const r = await api("POST", `/api/integrations/${encodeURIComponent(chk.dataset.check)}/check`); out.textContent = "OK em " + r.latencyMs + " ms\n" + JSON.stringify(r.detail, null, 2); }
      catch (err) { out.textContent = "Falhou: " + err.message; }
      finally { chk.disabled = false; loadIntegrations(); }
    }
  });

  $("up").addEventListener("click", async () => {
    const file = $("html").files[0];
    if (!file) return show($("upMsg"), "err", "Escolha o arquivo HTML.");
    $("up").disabled = true; show($("upMsg"), "ok", `Enviando ${file.name} (${mb(file.size)})…`);
    try {
      const html = await file.text();
      const q = new URLSearchParams({ filename: file.name, label: $("label").value.trim() });
      const r = await api("PUT", "/api/app-versions?" + q, html, { "Content-Type": "text/html; charset=utf-8" });
      show($("upMsg"), "ok", r.duplicate ? "Essa versão já existia; ela foi reativada." : "Versão enviada e ativada. Abra a aplicação para ver.");
      $("html").value = ""; $("label").value = "";
      await Promise.all([loadVersions(), loadSystem()]);
    } catch (err) { show($("upMsg"), "err", err.message); }
    finally { $("up").disabled = me.role !== "admin"; }
  });

  async function importFile(dry) {
    const file = $("imp").files[0];
    if (!file) return show($("impMsg"), "err", "Escolha o arquivo .json exportado.");
    let data; try { data = JSON.parse(await file.text()); } catch (_) { return show($("impMsg"), "err", "O arquivo não é um JSON válido."); }
    try {
      const r = await api("POST", "/api/import" + (dry ? "?dryRun=1" : ""), data);
      const t = `Dados da página: ${r.kv.new} novos, ${r.kv.updated} atualizados, ${r.kv.unchanged} iguais.\nCasos: ${r.cases.new} novos, ${r.cases.updated} atualizados, ${r.cases.unchanged} iguais.`;
      show($("impMsg"), "ok", (dry ? "Conferência (nada foi gravado):\n" : "Importação concluída:\n") + t);
    } catch (err) { show($("impMsg"), "err", err.message + (err.details ? "\n" + [].concat(err.details).join("\n") : "")); }
  }
  $("impCheck").addEventListener("click", () => importFile(true));
  $("impGo").addEventListener("click", () => importFile(false));
  $("logout").addEventListener("click", async () => { await api("POST", "/api/auth/logout").catch(() => {}); location.href = "/login"; });

  loadSystem().then(() => Promise.all([loadVersions(), loadIntegrations()])).catch((e) => show($("sysWarn"), "err", e.message));
})();
