"""Navegação no portal com Playwright: login, menu, formulário por conta, leitura paginada e download do PDF."""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any

from playwright.sync_api import Error as ErroPlaywright
from playwright.sync_api import Frame, Page, sync_playwright

from . import recursos
from .config import Config, Passo
from .contas import EntradaConta
from .erros import ErroAutenticacao, ErroExtracao, ErroNavegacao, ErroParametros
from .log import LogJson
from .transformacao import LinhaBruta, TabelaBruta

Escopo = Page | Frame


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
class PaginaCapturada:
    html: str
    png: bytes


@dataclass
class ColetaConta:
    sem_dados: bool
    paginas: list[PaginaCapturada] = field(default_factory=list)
    tabelas: list[TabelaBruta] = field(default_factory=list)
    pdf: Path | None = None


def variaveis(conta: EntradaConta, data: date) -> dict[str, str]:
    return {"conta": conta.conta, "conta_digitos": conta.digitos, "grupo": conta.grupo or "",
            "data_br": data.strftime("%d/%m/%Y"), "data_iso": data.isoformat()}


def aplicar(valor: str | None, vars_: dict[str, str]) -> str:
    v = valor or ""
    for k, x in vars_.items():
        v = v.replace("{" + k + "}", x)
    return v


class Sessao:
    """Uma sessão de navegador: um login e várias contas. Nada fica salvo em disco."""

    def __init__(self, cfg: Config, opcoes: OpcoesNavegador, log: LogJson):
        self.cfg, self.opcoes, self.log = cfg, opcoes, log
        self._pw = self._navegador = self._contexto = None
        self.page: Page | None = None

    def __enter__(self) -> "Sessao":
        self._pw = sync_playwright().start()
        self._navegador = self._pw.chromium.launch(headless=not self.opcoes.visivel,
                                                   executable_path=self.opcoes.chromium or None)
        self._contexto = self._navegador.new_context(locale="pt-BR", timezone_id="America/Sao_Paulo",
                                                     accept_downloads=True, viewport={"width": 1366, "height": 900})
        self.page = self._contexto.new_page()
        self.page.set_default_timeout(self.cfg.tempo_limite_ms)
        return self

    def __exit__(self, *exc: Any) -> None:
        for fechar in (self._contexto, self._navegador):
            try:
                if fechar:
                    fechar.close()
            except ErroPlaywright:
                pass
        if self._pw:
            self._pw.stop()

    # ---------- utilidades ----------
    def _ms(self) -> int:
        return self.cfg.tempo_limite_ms

    @staticmethod
    def _visivel(escopo: Escopo | None, seletor: str | None) -> bool:
        if escopo is None or not seletor:
            return False
        try:
            return escopo.locator(seletor).first.is_visible()
        except ErroPlaywright:
            return False

    def _aguardar_um(self, candidatos: dict[str, str | None], tempo_ms: int) -> str | None:
        limite = time.monotonic() + tempo_ms / 1000
        while time.monotonic() < limite:
            for nome, seletor in candidatos.items():
                if self._visivel(self.page, seletor):
                    return nome
            self.page.wait_for_timeout(200)
        return None

    def _navegar(self, url: str, tentativas: int = 3) -> None:
        for t in range(1, tentativas + 1):
            try:
                self.page.goto(url, wait_until="domcontentloaded")
                return
            except ErroPlaywright as exc:
                self.log.aviso("navegacao.falha", "falha ao abrir página", tentativa=t, erro=type(exc).__name__)
                if t == tentativas:
                    raise ErroNavegacao(f"portal indisponível após {tentativas} tentativas") from exc
                time.sleep(2 ** (t - 1))

    def evidencia(self, nome: str) -> None:
        if not self.opcoes.pasta_evidencia or not self.page:
            return
        pasta = Path(self.opcoes.pasta_evidencia)
        pasta.mkdir(parents=True, exist_ok=True)
        arquivo = pasta / f"erro_{self.log.execucao_id[:8]}_{nome}.png"
        try:
            self.page.screenshot(path=str(arquivo), full_page=True)
            self.log.aviso("evidencia.salva", "captura de tela do erro salva (contém dados sensíveis)", arquivo=str(arquivo))
        except ErroPlaywright:
            pass

    # ---------- login ----------
    def login(self, cred: Credenciais) -> None:
        s = self.cfg.seletores_login
        inicio = time.monotonic()
        self._navegar(self.cfg.url_login)
        try:
            self.page.locator(s.usuario).first.fill(cred.usuario)
            self.page.locator(s.senha).first.fill(cred.senha)
            self.page.locator(s.entrar).first.click()
        except ErroPlaywright as exc:
            raise ErroNavegacao("formulário de login não encontrado (verifique os seletores)") from exc
        estado = self._aguardar_um({"ok": s.login_ok, "erro": s.erro_login, "mfa": s.codigo_mfa}, self._ms())
        if estado == "mfa":
            if not cred.codigo_mfa:
                raise ErroAutenticacao("o portal pediu código de verificação; informe --codigo-mfa ou PORTAL_CODIGO_MFA")
            if not s.confirmar_mfa:
                raise ErroParametros("configure seletores_login.confirmar_mfa para concluir a verificação")
            self.log.info("login.mfa", "código de verificação solicitado")
            self.page.locator(s.codigo_mfa).first.fill(cred.codigo_mfa)
            self.page.locator(s.confirmar_mfa).first.click()
            estado = self._aguardar_um({"ok": s.login_ok, "erro": s.erro_login}, self._ms())
        if estado == "erro":
            # Sem nova tentativa: repetir senha errada pode bloquear o usuário.
            raise ErroAutenticacao("login recusado pelo portal (usuário, senha ou código inválidos)")
        if estado != "ok":
            raise ErroAutenticacao("login não confirmado dentro do tempo limite")
        self.log.info("login.ok", "login concluído", duracao_ms=round((time.monotonic() - inicio) * 1000))

    def login_manual(self, tempo_s: int) -> None:
        """Abre a página de login e espera a própria pessoa entrar (navegador visível)."""
        self._navegar(self.cfg.url_login)
        self.log.info("login.manual", f"faça o login no navegador; aguardando até {tempo_s}s")
        if self._aguardar_um({"ok": self.cfg.seletores_login.login_ok}, tempo_s * 1000) != "ok":
            raise ErroAutenticacao("login manual não concluído dentro do tempo")
        self.log.info("login.ok", "login manual concluído")

    # ---------- passos configuráveis ----------
    def _passos(self, escopo: Escopo, passos: list[Passo], vars_: dict[str, str], nome: str,
                destino_download: Path | None = None) -> Path | None:
        baixado = None
        for i, p in enumerate(passos):
            loc = escopo.locator(p.seletor).first if p.seletor else None
            try:
                if p.acao == "clicar":
                    loc.click()
                elif p.acao == "preencher":
                    loc.fill(aplicar(p.valor, vars_))
                elif p.acao == "selecionar":
                    valor = aplicar(p.valor, vars_)
                    try:
                        loc.select_option(label=valor, timeout=min(self._ms(), 5000))
                    except ErroPlaywright:
                        loc.select_option(value=valor)
                elif p.acao == "marcar":
                    loc.check()
                elif p.acao == "desmarcar":
                    loc.uncheck()
                elif p.acao == "pressionar":
                    loc.press(aplicar(p.valor, vars_))
                elif p.acao == "aguardar":
                    loc.wait_for(state="visible")
                elif p.acao == "navegar":
                    self._navegar(aplicar(p.url, vars_))
                elif p.acao == "baixar":
                    with self.page.expect_download(timeout=self._ms()) as info:
                        loc.click()
                    if destino_download is None:
                        raise ErroParametros("passo 'baixar' fora de baixar_pdf")
                    info.value.save_as(str(destino_download))
                    baixado = destino_download
            except ErroPlaywright as exc:
                campo = f" campo '{p.campo}'" if p.campo else ""
                raise ErroNavegacao(f"{nome}: passo {i + 1} ({p.acao}{campo}) falhou") from exc
        return baixado

    def _escopo_relatorio(self) -> Escopo | None:
        frame = self.cfg.relatorio.frame
        if not frame:
            return self.page
        try:
            el = self.page.locator(frame).first.element_handle(timeout=500)
            return el.content_frame() if el else None
        except ErroPlaywright:
            return None

    @staticmethod
    def _impressao(escopo: Escopo | None) -> str | None:
        if escopo is None:
            return None
        try:
            return escopo.evaluate("() => document.body ? document.body.innerText : ''")
        except ErroPlaywright:
            return None

    def _aguardar_relatorio_novo(self, antes: str | None, motivo: str) -> Escopo:
        """Espera o relatório mudar (conta nova ou página nova) e ficar pronto."""
        rel = self.cfg.relatorio
        limite = time.monotonic() + self._ms() / 1000
        while time.monotonic() < limite:
            esc = self._escopo_relatorio()
            atual = self._impressao(esc)
            if atual is not None and atual != antes and (self._visivel(esc, rel.aguardar) or self._visivel(esc, rel.sem_dados)):
                self.page.wait_for_timeout(300)  # deixa o restante da página terminar de desenhar
                return esc
            self.page.wait_for_timeout(200)
        raise ErroExtracao(f"o relatório não carregou dentro do tempo limite ({motivo})")

    def _garantir_formulario(self) -> None:
        primeiro = next((p.seletor for p in self.cfg.formulario if p.seletor), None)
        if primeiro and self._visivel(self.page, primeiro):
            return
        self._passos(self.page, self.cfg.navegacao_ate_formulario, {}, "navegacao_ate_formulario")

    def _capturar(self, escopo: Escopo) -> PaginaCapturada:
        html = escopo.evaluate(recursos.texto("recursos/copiar_pagina.js"))
        if self.cfg.relatorio.frame:
            png = self.page.locator(self.cfg.relatorio.frame).first.screenshot()
        else:
            png = self.page.screenshot(full_page=True)
        return PaginaCapturada(html, png)

    def _ler_tabelas(self, escopo: Escopo) -> list[TabelaBruta]:
        rel = self.cfg.relatorio
        brutas = escopo.locator(rel.tabelas).evaluate_all(recursos.texto("recursos/ler_tabelas.js"), {"titulos": rel.titulos})
        return [TabelaBruta(b.get("secao"), b.get("cabecalhos") or [],
                            [LinhaBruta(l.get("celulas") or [], bool(l.get("grupo"))) for l in b.get("linhas") or []])
                for b in brutas]

    # ---------- uma conta ----------
    def coletar_conta(self, conta: EntradaConta, data: date, pasta: Path) -> ColetaConta:
        rel = self.cfg.relatorio
        vars_ = variaveis(conta, data)
        self._garantir_formulario()
        antes = self._impressao(self._escopo_relatorio())
        self._passos(self.page, self.cfg.formulario, vars_, "formulario")
        escopo = self._aguardar_relatorio_novo(antes, "após gerar")

        if self._visivel(escopo, rel.sem_dados):
            return ColetaConta(sem_dados=True, paginas=[self._capturar(escopo)])

        coleta = ColetaConta(sem_dados=False)
        for n in range(1, rel.max_paginas + 1):
            coleta.paginas.append(self._capturar(escopo))
            coleta.tabelas.extend(self._ler_tabelas(escopo))
            if not rel.proxima_pagina or not self._visivel(escopo, rel.proxima_pagina):
                break
            if n == rel.max_paginas:
                self.log.aviso("relatorio.max_paginas", "limite de páginas atingido", max_paginas=rel.max_paginas)
                break
            antes = self._impressao(escopo)
            escopo.locator(rel.proxima_pagina).first.click()
            escopo = self._aguardar_relatorio_novo(antes, f"página {n + 1}")

        if self.cfg.baixar_pdf:
            coleta.pdf = self._passos(self._escopo_relatorio() or self.page, self.cfg.baixar_pdf, vars_,
                                      "baixar_pdf", pasta / "posicao.pdf")
        return coleta


def nova_sessao(cfg: Config, opcoes: OpcoesNavegador, log: LogJson) -> Sessao:
    return Sessao(cfg, opcoes, log)
