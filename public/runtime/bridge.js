/*
 * Bridge entre a página (Product Setup) e o servidor.
 * Carregado antes de qualquer script da página. Faz três coisas:
 *
 * 1. window.claude.use(...)  — a página foi feita para rodar dentro do Claude.
 *    Aqui "sample" (IA) passa a chamar POST /api/ai/json no servidor, onde fica a chave,
 *    e "downloads" baixa o arquivo direto no navegador.
 * 2. localStorage → banco    — tudo o que a página grava no navegador é copiado para
 *    o servidor (PUT /api/kv) e restaurado ao abrir, em qualquer aparelho.
 * 3. Casos "c1-case"         — casos enviados do Consultor para o Consolidador são salvos
 *    (PUT /api/cases/:id) e reaparecem na fila ao reabrir a página.
 *
 * Nenhum segredo passa por aqui: a sessão é um cookie HttpOnly.
 */
(function () {
  "use strict";
  if (window.__bridgeLoaded) return;
  window.__bridgeLoaded = true;

  var BOOT = window.__APP_BOOT__ || { kv: {}, cases: [], features: { ai: false, aiMaxImages: 0 }, user: {} };
  var HDR = { "Content-Type": "application/json", "X-App-Csrf": "1" };
  var ls = null;
  try { ls = window.localStorage; } catch (e) { ls = null; }

  /* ---------------- aviso discreto de status ---------------- */
  var badge = null, badgeTimer = null;
  function notify(text, kind) {
    try {
      if (!badge) {
        badge = document.createElement("div");
        badge.setAttribute("role", "status");
        badge.style.cssText = "position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:2147483600;" +
          "max-width:min(92vw,360px);padding:8px 12px;border-radius:10px;font:600 12.5px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;" +
          "box-shadow:0 6px 20px rgba(0,0,0,.18);transition:opacity .3s;pointer-events:none";
        (document.body || document.documentElement).appendChild(badge);
      }
      badge.textContent = text;
      badge.style.background = kind === "err" ? "#fdecec" : "#e7f6ee";
      badge.style.color = kind === "err" ? "#8a1c1c" : "#17603a";
      badge.style.border = "1px solid " + (kind === "err" ? "#f5c6c2" : "#bfe6cf");
      badge.style.opacity = "1";
      clearTimeout(badgeTimer);
      if (kind !== "err") badgeTimer = setTimeout(function () { badge.style.opacity = "0"; }, 2500);
    } catch (e) { /* sem DOM ainda */ }
  }

  function api(method, url, body, opts) {
    return fetch(url, Object.assign({
      method: method, headers: HDR, credentials: "same-origin",
      body: body === undefined ? undefined : JSON.stringify(body)
    }, opts || {})).then(function (r) {
      if (r.status === 401) { location.href = "/login?next=" + encodeURIComponent(location.pathname + location.hash); throw { code: "unauthorized" }; }
      return r.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) { data = { message: t }; }
        if (!r.ok) {
          var err = new Error((data && data.message) || ("HTTP " + r.status));
          err.code = (data && data.code) || "error";
          err.status = r.status;
          throw err;
        }
        return data;
      });
    });
  }

  /* ==================================================================
   * 1. Runtime window.claude
   * ================================================================== */
  function blobToBase64(b) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result); res(s.slice(s.indexOf(",") + 1)); };
      fr.onerror = function () { rej(fr.error); };
      fr.readAsDataURL(b);
    });
  }
  var sample = {
    limits: function () {
      return Promise.resolve({ images: { maxCount: BOOT.features.aiMaxImages || 0 } });
    },
    json: function (prompt, o) {
      o = o || {};
      var imgs = Array.isArray(o.images) ? o.images : [];
      return Promise.all(imgs.map(function (b) {
        return blobToBase64(b).then(function (data) { return { type: b.type || "image/jpeg", data: data }; });
      })).then(function (images) {
        return api("POST", "/api/ai/json", { prompt: String(prompt), images: images, tier: o.modelTier || "default" });
      }).then(function (r) { return r.value; }, function (e) {
        // Códigos que a página já sabe tratar: "unavailable" e "not_granted".
        var err = new Error(e.message || "IA indisponível");
        err.code = e.status === 503 ? "unavailable" : (e.code || "error");
        throw err;
      });
    }
  };
  var downloads = {
    save: function (o) {
      return new Promise(function (res) {
        var data = o && o.data;
        var blob = data instanceof Blob ? data : new Blob([data == null ? "" : data], { type: (o && o.type) || "application/octet-stream" });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = (o && o.filename) || "arquivo";
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); res(); }, 1000);
      });
    }
  };
  window.claude = {
    use: function (name) {
      if (name === "sample") return Promise.resolve(BOOT.features.ai ? sample : null);
      if (name === "downloads") return Promise.resolve(downloads);
      return Promise.resolve(null);
    }
  };

  /* ==================================================================
   * 2. localStorage ↔ servidor
   * ================================================================== */
  var pending = {};        // chave -> valor (null = apagar)
  var flushTimer = null, retryMs = 2000, flushing = false;
  var IGNORE = /^__bridge/;

  function queue(key, value) {
    if (key == null || IGNORE.test(key)) return;
    pending[key] = value;
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flush, 600);
  }
  function flush(useBeacon) {
    var keys = Object.keys(pending);
    if (!keys.length || flushing) return Promise.resolve();
    var batch = keys.map(function (k) { return { key: k, value: pending[k] }; });
    pending = {};
    if (useBeacon) {
      try { fetch("/api/kv", { method: "PUT", headers: HDR, credentials: "same-origin", keepalive: true, body: JSON.stringify({ changes: batch }) }); } catch (e) {}
      return Promise.resolve();
    }
    flushing = true;
    return api("PUT", "/api/kv", { changes: batch }).then(function () {
      flushing = false; retryMs = 2000;
      notify("Alterações salvas no servidor", "ok");
    }, function (e) {
      flushing = false;
      if (e && e.code === "unauthorized") return;
      batch.forEach(function (c) { if (!(c.key in pending)) pending[c.key] = c.value; });
      notify("Sem conexão com o servidor — tentando salvar de novo…", "err");
      clearTimeout(flushTimer);
      flushTimer = setTimeout(flush, retryMs);
      retryMs = Math.min(retryMs * 2, 60000);
    });
  }

  if (ls) {
    // a) restaura o que está no servidor (fonte da verdade) antes da página ler
    var serverKv = BOOT.kv || {};
    var proto = Object.getPrototypeOf(ls);
    var rawSet = proto.setItem, rawRemove = proto.removeItem, rawClear = proto.clear;
    Object.keys(serverKv).forEach(function (k) {
      try { rawSet.call(ls, k, serverKv[k]); } catch (e) { /* cota do navegador cheia */ }
    });
    // b) o que só existe neste navegador (uso anterior, offline) sobe para o servidor
    try {
      for (var i = 0; i < ls.length; i++) {
        var k = ls.key(i);
        if (k != null && !(k in serverKv) && !IGNORE.test(k)) queue(k, ls.getItem(k));
      }
    } catch (e) {}

    // c) gravações feitas nesta janela (casca)
    proto.setItem = function (k, v) { rawSet.call(this, k, v); if (this === ls) queue(String(k), String(v)); };
    proto.removeItem = function (k) { rawRemove.call(this, k); if (this === ls) queue(String(k), null); };
    proto.clear = function () {
      if (this === ls) { for (var j = 0; j < ls.length; j++) queue(ls.key(j), null); }
      rawClear.call(this);
    };
    // d) gravações feitas pelos módulos (iframes do mesmo site): o navegador avisa com o evento "storage"
    window.addEventListener("storage", function (e) {
      if (e.storageArea !== ls) return;
      if (e.key === null) { /* clear() num iframe */ for (var j = 0; j < ls.length; j++) queue(ls.key(j), null); return; }
      queue(e.key, e.newValue);
    });
    // e) ao sair da página, envia o que faltar
    window.addEventListener("pagehide", function () { flush(true); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(true); });
  }

  /* ==================================================================
   * 3. Casos enviados do Consultor para o Consolidador
   * ================================================================== */
  var savedCases = {};
  (BOOT.cases || []).forEach(function (c) { savedCases[c.id] = true; });

  window.addEventListener("message", function (e) {
    var d = e.data;
    if (!d || d.type !== "c1-case" || e.source === window || !d.payload || !d.payload.id) return;
    var id = String(d.payload.id);
    api("PUT", "/api/cases/" + encodeURIComponent(id), { payload: d.payload }).then(function (r) {
      savedCases[id] = true;
      notify(r && r.created ? "Caso " + id + " salvo no servidor" : "Caso " + id + " atualizado no servidor", "ok");
    }, function (err) {
      if (err && err.code === "unauthorized") return;
      notify("Não foi possível salvar o caso " + id + " no servidor: " + (err.message || "erro"), "err");
    });
  });

  // Reenvia os casos salvos para a casca da página, que os repassa ao Consolidador
  // (inclusive quando a aba do Consolidador for aberta depois).
  function replayCases() {
    (BOOT.cases || []).forEach(function (c) {
      try { window.postMessage({ type: "c1-case", payload: c.payload, replay: true }, location.origin === "null" ? "*" : location.origin); } catch (e) {}
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", replayCases);
  else replayCases();

  /* ---------------- API pública para a tela de administração/depuração ---------------- */
  window.__bridge = {
    flush: function () { return flush(false); },
    pendingCount: function () { return Object.keys(pending).length; },
    boot: { user: BOOT.user, version: BOOT.version, features: BOOT.features }
  };
})();
