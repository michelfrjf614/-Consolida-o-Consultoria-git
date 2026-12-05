"""Navegação no portal com Playwright: login, caminho até o relatório e leitura das tabelas."""
from __future__ import annotations

import time
from dataclasses import dataclass
from pathlib import Path

from playwright.sync_api import Error as ErroPlaywright
from playwright.sync_api import Page, sync_playwright

from .config import Config
from .erros import ErroAutenticacao, ErroExtracao, ErroNavegacao, ErroParametros
from .log import LogJson
from .transformacao import TabelaBruta

# Mesmo script na versão .NET: lê caption, cabeçalhos e células de cada tabela.
JS_LER_TABELAS = """
(tabelas) => tabelas.map(t => {
  const txt = el => ((el.innerText ?? el.textContent) || '').trim();
  const cap = t.querySelector('caption');
  let trs = Array.from(t.querySelectorAll('tr')).filter(r => r.closest('table') === t && !r.closest('tfoot'));
  let cab = [];
  const thead = t.querySelector('thead tr');
  if (thead) { cab = Array.from(thead.cells).map(txt); trs = trs.filter(r => !r.closest('thead')); }
  else if (trs.length && trs[0].querySelector('th')) { cab = Array.from(trs[0].cells).map(txt); trs = trs.slice(1); }
  return { secao: cap ? txt(cap) : null, cabecalhos: cab, linhas: trs.map(r => Array.from(r.cells).map(txt)) };
})
"""


@dataclass
class OpcoesNavegador:
    visivel: bool = False
    chromium: str | None = None
    pasta_evidencia: str | None = None


@dataclass
class Credenciais:
    usuario: str
    senha: str
    codigo_mfa: str | None = None


@dataclass
class PaginaLida:
    conta_bruta: str | None
    data_referencia_bruta: str | None
    tabelas: list[TabelaBruta]


def _visivel(page: Page, seletor: str | None) -> bool:
    if not seletor:
        return False
    try:
        return page.locator(seletor).first.is_visible()
    except ErroPlaywright:
        return False


def _aguardar_um(page: Page, candidatos: dict[str, str | None], tempo_ms: int) -> str | None:
    """Espera até um dos seletores ficar visível; devolve o nome do primeiro que aparecer."""
    limite = time.monotonic() + tempo_ms / 1000
    while time.monotonic() < limite:
        for nome, seletor in candidatos.items():
            if _visivel(page, seletor):
                return nome
        page.wait_for_timeout(200)
    return None


def _navegar(page: Page, url: str, log: LogJson, tentativas: int = 3) -> None:
    for t in range(1, tentativas + 1):
        try:
            page.goto(url, wait_until="domcontentloaded")
            return
        except ErroPlaywright as exc:
            log.aviso("navegacao.falha", "falha ao abrir página", tentativa=t, erro=type(exc).__name__)
            if t == tentativas:
                raise ErroNavegacao(f"portal indisponível após {tentativas} tentativas") from exc
            time.sleep(2 ** (t - 1))


def _login(page: Page, cfg: Config, cred: Credenciais, log: LogJson) -> None:
    s = cfg.seletores_login
    inicio = time.monotonic()
    try:
        page.locator(s.usuario).first.fill(cred.usuario)
        page.locator(s.senha).first.fill(cred.senha)
        page.locator(s.entrar).first.click()
    except ErroPlaywright as exc:
        raise ErroNavegacao("formulário de login não encontrado (verifique os seletores)") from exc

    candidatos = {"ok": s.login_ok, "erro": s.erro_login, "mfa": s.codigo_mfa}
    estado = _aguardar_um(page, candidatos, cfg.tempo_limite_ms)
    if estado == "mfa":
        if not cred.codigo_mfa:
            raise ErroAutenticacao("o portal pediu código de verificação; informe --codigo-mfa ou PORTAL_CODIGO_MFA")
        if not s.confirmar_mfa:
            raise ErroParametros("configure seletores_login.confirmar_mfa para concluir a verificação")
        log.info("login.mfa", "código de verificação solicitado")
        page.locator(s.codigo_mfa).first.fill(cred.codigo_mfa)
        page.locator(s.confirmar_mfa).first.click()
        estado = _aguardar_um(page, {"ok": s.login_ok, "erro": s.erro_login}, cfg.tempo_limite_ms)
    if estado == "erro":
        # Sem nova tentativa: repetir senha errada pode bloquear o usuário.
        raise ErroAutenticacao("login recusado pelo portal (usuário, senha ou código inválidos)")
    if estado != "ok":
        raise ErroAutenticacao("login não confirmado dentro do tempo limite")
    log.info("login.ok", "login concluído", duracao_ms=round((time.monotonic() - inicio) * 1000))


def _ate_relatorio(page: Page, cfg: Config, log: LogJson) -> None:
    if cfg.url_relatorio:
        _navegar(page, cfg.url_relatorio, log)
    for i, passo in enumerate(cfg.passos_ate_relatorio):
        try:
            if passo.acao == "navegar":
                _navegar(page, passo.url, log)
            elif passo.acao == "clicar":
                page.locator(passo.seletor).first.click()
            elif passo.acao == "aguardar":
                page.locator(passo.seletor).first.wait_for(state="visible")
        except ErroPlaywright as exc:
            raise ErroNavegacao(f"passo {i + 1} ({passo.acao}) falhou") from exc


def _texto(page: Page, seletor: str | None) -> str | None:
    if not seletor:
        return None
    loc = page.locator(seletor)
    if loc.count() == 0:
        return None
    return (loc.first.inner_text() or "").strip() or None


def _ler(page: Page, cfg: Config) -> PaginaLida:
    rel = cfg.relatorio
    try:
        page.locator(rel.tabelas).first.wait_for(state="attached")
    except ErroPlaywright as exc:
        raise ErroExtracao("nenhuma tabela encontrada com o seletor relatorio.tabelas") from exc
    brutas = page.locator(rel.tabelas).evaluate_all(JS_LER_TABELAS)
    tabelas = [TabelaBruta(b.get("secao"), b.get("cabecalhos") or [], b.get("linhas") or []) for b in brutas]
    return PaginaLida(_texto(page, rel.conta), _texto(page, rel.data_referencia), tabelas)


def coletar_pagina(cfg: Config, cred: Credenciais, opcoes: OpcoesNavegador, log: LogJson) -> PaginaLida:
    with sync_playwright() as p:
        navegador = p.chromium.launch(headless=not opcoes.visivel, executable_path=opcoes.chromium or None)
        # Contexto novo a cada execução: nenhum cookie/sessão fica salvo em disco.
        contexto = navegador.new_context(locale="pt-BR", timezone_id="America/Sao_Paulo")
        page = contexto.new_page()
        page.set_default_timeout(cfg.tempo_limite_ms)
        try:
            _navegar(page, cfg.url_login, log)
            _login(page, cfg, cred, log)
            _ate_relatorio(page, cfg, log)
            return _ler(page, cfg)
        except Exception:
            if opcoes.pasta_evidencia:
                pasta = Path(opcoes.pasta_evidencia)
                pasta.mkdir(parents=True, exist_ok=True)
                arquivo = pasta / f"erro_{log.execucao_id}.png"
                try:
                    page.screenshot(path=str(arquivo), full_page=True)
                    log.aviso("evidencia.salva", "captura de tela do erro salva (contém dados sensíveis)", arquivo=str(arquivo))
                except ErroPlaywright:
                    pass
            raise
        finally:
            contexto.close()
            navegador.close()
