"""Servidor web: página para informar as contas, execução em segundo plano e download dos arquivos.

Credenciais do portal (PORTAL_USUARIO/PORTAL_SENHA) e de acesso à página (WEB_USUARIO/WEB_SENHA)
vêm de variáveis de ambiente — no Azure, de segredos do Key Vault referenciados pelo Container Apps/App Service.
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import secrets
import shutil
import threading
import time
import uuid
import zipfile
from datetime import date
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.security import HTTPBasic, HTTPBasicCredentials

from . import recursos
from .calendario import data_referencia, ler_data
from .config import carregar_config
from .contas import ler_contas
from .erros import ErroColeta
from .log import LogJson

_ID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_ARQUIVO = re.compile(r"^(indice\.html|resumo\.json|\d{2}_[0-9X]+/posicao\.(pdf|html|md|json|csv))$")
_TIPOS = {".pdf": "application/pdf", ".html": "text/html; charset=utf-8", ".md": "text/markdown; charset=utf-8",
          ".json": "application/json", ".csv": "text/csv; charset=utf-8"}
CSP_ARQUIVOS = "default-src 'none'; img-src data:; style-src 'unsafe-inline'"


def _erro(status: int, mensagem: str) -> JSONResponse:
    return JSONResponse({"erro": mensagem}, status_code=status)


class Servico:
    def __init__(self, config: str, saida: str, chromium: str | None, retencao_horas: float,
                 usuario_web: str, senha_web: str, usuario_portal: str, senha_portal: str):
        self.config, self.saida, self.chromium = config, Path(saida), chromium
        self.retencao_s = retencao_horas * 3600
        self._web = (usuario_web, senha_web)
        self._portal = (usuario_portal, senha_portal)
        self._trava = threading.Lock()
        self.em_andamento: str | None = None
        self.log = LogJson("servidor")
        self.log.proteger(senha_web, usuario_portal, senha_portal)

    def autorizado(self, cred: HTTPBasicCredentials) -> bool:
        u = secrets.compare_digest(cred.username.encode(), self._web[0].encode())
        s = secrets.compare_digest(cred.password.encode(), self._web[1].encode())
        return u and s

    def limpar_antigas(self) -> None:
        if not self.saida.is_dir():
            return
        limite = time.time() - self.retencao_s
        for d in self.saida.iterdir():
            r = d / "resumo.json"
            if d.is_dir() and _ID.match(d.name) and r.is_file() and r.stat().st_mtime < limite and d.name != self.em_andamento:
                shutil.rmtree(d, ignore_errors=True)
                self.log.info("retencao.removida", "execução antiga removida", execucao=d.name[:8])

    def iniciar(self, corpo: dict[str, Any]) -> tuple[int, dict[str, Any]]:
        from .coletor import Credenciais, OpcoesNavegador
        from .lote import executar_lote, gravar_resumo, novo_resumo

        cfg = carregar_config(self.config)
        brutas = corpo.get("contas")
        if not isinstance(brutas, list) or not all(isinstance(c, str) for c in brutas):
            return 400, {"erro": "'contas' deve ser uma lista de textos"}
        contas = ler_contas(brutas, (corpo.get("grupo") or None) or cfg.grupo_padrao)
        try:
            data = ler_data(corpo["data"]) if corpo.get("data") else data_referencia(date.today(), cfg.dias_uteis_atras, cfg.feriados_extras)
        except ValueError as exc:
            return 400, {"erro": str(exc)}
        with self._trava:
            if self.em_andamento:
                return 409, {"erro": "já existe uma coleta em andamento; aguarde terminar"}
            execucao_id = str(uuid.uuid4())
            self.em_andamento = execucao_id
        self.limpar_antigas()
        pasta = self.saida / execucao_id
        log = LogJson(execucao_id)
        resumo = novo_resumo(execucao_id, contas, data)
        gravar_resumo(resumo, pasta)
        cred = Credenciais(self._portal[0], self._portal[1], corpo.get("codigo_mfa") or None)
        log.proteger(self._portal[0], self._portal[1], cred.codigo_mfa)

        def rodar() -> None:
            try:
                executar_lote(cfg, contas, data, pasta, log, OpcoesNavegador(chromium=self.chromium), cred, resumo=resumo)
            finally:
                with self._trava:
                    self.em_andamento = None

        threading.Thread(target=rodar, name=f"coleta-{execucao_id[:8]}", daemon=True).start()
        return 202, {"id": execucao_id}

    def resumo(self, execucao_id: str) -> dict[str, Any] | None:
        r = self.saida / execucao_id / "resumo.json"
        if not _ID.match(execucao_id) or not r.is_file():
            return None
        for _ in range(3):  # o arquivo é trocado de forma atômica; nova leitura cobre a corrida rara
            try:
                return json.loads(r.read_text(encoding="utf-8"))
            except (json.JSONDecodeError, OSError):
                time.sleep(0.05)
        return None

    def listar(self, limite: int = 20) -> list[dict[str, Any]]:
        if not self.saida.is_dir():
            return []
        itens = []
        for d in self.saida.iterdir():
            if d.is_dir() and _ID.match(d.name) and (res := self.resumo(d.name)):
                itens.append({k: res.get(k) for k in ("id", "estado", "data_referencia", "total_contas", "criado_em")})
        return sorted(itens, key=lambda x: x["criado_em"] or "", reverse=True)[:limite]


def criar_app(servico: Servico) -> FastAPI:
    app = FastAPI(title="Coleta de posição", version="2", docs_url="/api/docs", redoc_url=None)
    basico = HTTPBasic(realm="Coleta de posicao", auto_error=False)

    def exigir_login(cred: HTTPBasicCredentials | None = Depends(basico)) -> None:
        if cred is None or not servico.autorizado(cred):
            raise _NaoAutorizado()

    @app.exception_handler(Exception)
    async def _tratar(request: Request, exc: Exception):  # noqa: ANN202
        if isinstance(exc, _NaoAutorizado):
            return Response(status_code=401, headers={"WWW-Authenticate": 'Basic realm="Coleta de posicao"'})
        if isinstance(exc, ErroColeta):
            return _erro(400 if exc.codigo_saida == 2 else 500, str(exc))
        servico.log.erro("http.erro", f"erro inesperado: {type(exc).__name__}", caminho=request.url.path)
        return _erro(500, "erro interno")

    app.add_exception_handler(_NaoAutorizado, _tratar)
    app.add_exception_handler(ErroColeta, _tratar)

    @app.middleware("http")
    async def _registrar(request: Request, chamar):  # noqa: ANN202
        inicio = time.monotonic()
        resposta = await chamar(request)
        resposta.headers["X-Content-Type-Options"] = "nosniff"
        resposta.headers["Referrer-Policy"] = "no-referrer"
        resposta.headers["Cache-Control"] = "no-store"
        if request.url.path != "/saude":
            servico.log.info("http.requisicao", "requisição atendida", metodo=request.method, caminho=_rota(request.url.path),
                             status=resposta.status_code, duracao_ms=round((time.monotonic() - inicio) * 1000))
        return resposta

    @app.get("/saude")
    def saude() -> dict[str, Any]:
        return {"status": "ok", "executando": servico.em_andamento is not None}

    @app.get("/", dependencies=[Depends(exigir_login)])
    def pagina() -> Response:
        return Response(recursos.texto("web/index.html"), media_type="text/html; charset=utf-8")

    @app.get("/api/configuracao", dependencies=[Depends(exigir_login)])
    def configuracao() -> dict[str, Any]:
        cfg = carregar_config(servico.config)
        return {"data_referencia": data_referencia(date.today(), cfg.dias_uteis_atras, cfg.feriados_extras).isoformat(),
                "dias_uteis_atras": cfg.dias_uteis_atras, "grupo_padrao": cfg.grupo_padrao}

    @app.post("/api/execucoes", dependencies=[Depends(exigir_login)])
    async def criar(request: Request) -> JSONResponse:
        try:
            corpo = await request.json()
        except ValueError:
            return _erro(400, "corpo deve ser JSON")
        if not isinstance(corpo, dict):
            return _erro(400, "corpo deve ser um objeto JSON")
        status, resposta = servico.iniciar(corpo)
        return JSONResponse(resposta, status_code=status)

    @app.get("/api/execucoes", dependencies=[Depends(exigir_login)])
    def listar() -> list[dict[str, Any]]:
        return servico.listar()

    @app.get("/api/execucoes/{execucao_id}", dependencies=[Depends(exigir_login)])
    def obter(execucao_id: str) -> Any:
        return servico.resumo(execucao_id) or _erro(404, "execução não encontrada")

    @app.get("/api/execucoes/{execucao_id}/arquivos/{caminho:path}", dependencies=[Depends(exigir_login)])
    def arquivo(execucao_id: str, caminho: str) -> Response:
        alvo = servico.saida / execucao_id / caminho
        if not _ID.match(execucao_id) or not _ARQUIVO.match(caminho) or not alvo.is_file():
            return _erro(404, "arquivo não encontrado")
        tipo = _TIPOS.get(alvo.suffix, "application/octet-stream")
        cab = {"Content-Security-Policy": CSP_ARQUIVOS} if alvo.suffix == ".html" else {}
        if alvo.suffix == ".pdf":
            cab["Content-Disposition"] = f'inline; filename="{caminho.replace("/", "_")}"'
        return FileResponse(alvo, media_type=tipo, headers=cab)

    @app.get("/api/execucoes/{execucao_id}/zip", dependencies=[Depends(exigir_login)])
    def compactar(execucao_id: str) -> Response:
        res = servico.resumo(execucao_id)
        if not res:
            return _erro(404, "execução não encontrada")
        base = servico.saida / execucao_id
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
            for nome in ("indice.html", "resumo.json"):
                if (base / nome).is_file():
                    z.write(base / nome, nome)
            for c in res["contas"]:
                for a in c.get("arquivos") or []:
                    if (base / c["pasta"] / a).is_file():
                        z.write(base / c["pasta"] / a, f'{c["pasta"]}/{a}')
        nome = f'posicao_{res["data_referencia"]}_{execucao_id[:8]}.zip'
        return Response(buf.getvalue(), media_type="application/zip",
                        headers={"Content-Disposition": f'attachment; filename="{nome}"'})

    return app


class _NaoAutorizado(Exception):
    pass


def _rota(caminho: str) -> str:
    """Caminho sem identificadores, para métricas por rota."""
    return re.sub(r"/api/execucoes/[^/]+", "/api/execucoes/{id}", caminho).split("/arquivos/")[0]


def principal(argv: list[str]) -> int:
    import uvicorn

    p = argparse.ArgumentParser(prog="coleta_posicao servidor")
    p.add_argument("--host", default=os.environ.get("COLETA_HOST", "127.0.0.1"))
    p.add_argument("--porta", type=int, default=int(os.environ.get("PORT", os.environ.get("COLETA_PORTA", "8080"))))
    p.add_argument("--config", default=os.environ.get("COLETA_CONFIG", "config.json"))
    p.add_argument("--saida", default=os.environ.get("COLETA_SAIDA", "saida"))
    p.add_argument("--chromium", default=os.environ.get("CHROMIUM_PATH"))
    args = p.parse_args(argv)
    faltando = [v for v in ("WEB_USUARIO", "WEB_SENHA", "PORTAL_USUARIO", "PORTAL_SENHA") if not os.environ.get(v)]
    log = LogJson("servidor")
    if faltando:
        log.erro("servidor.configuracao", f"variáveis de ambiente obrigatórias ausentes: {', '.join(faltando)}")
        return 2
    try:
        carregar_config(args.config)
    except ErroColeta as exc:
        log.erro("servidor.configuracao", str(exc))
        return 2
    servico = Servico(args.config, args.saida, args.chromium, float(os.environ.get("RETENCAO_HORAS", "72")),
                      os.environ["WEB_USUARIO"], os.environ["WEB_SENHA"],
                      os.environ["PORTAL_USUARIO"], os.environ["PORTAL_SENHA"])
    log.info("servidor.inicio", "servidor iniciado", host=args.host, porta=args.porta)
    uvicorn.run(criar_app(servico), host=args.host, port=args.porta, access_log=False, log_level="warning")
    return 0
