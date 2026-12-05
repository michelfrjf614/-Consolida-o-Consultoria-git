"""Leitura e validação do config.json (URLs, seletores e regras de navegação; nunca credenciais)."""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any

from .erros import ErroParametros

ACOES = {"clicar", "preencher", "selecionar", "marcar", "desmarcar", "pressionar", "aguardar", "navegar", "baixar"}
_PRECISA_VALOR = {"preencher", "selecionar", "pressionar"}
_PROIBIDAS = {"usuario", "senha", "password", "user", "login", "token", "contas"}


@dataclass
class SeletoresLogin:
    usuario: str
    senha: str
    entrar: str
    login_ok: str
    erro_login: str | None = None
    codigo_mfa: str | None = None
    confirmar_mfa: str | None = None


@dataclass
class Passo:
    acao: str
    seletor: str | None = None
    valor: str | None = None
    url: str | None = None
    campo: str | None = None


@dataclass
class ConfigRelatorio:
    tabelas: str
    aguardar: str
    frame: str | None = None
    sem_dados: str | None = None
    titulos: str = "h1, h2, h3, h4"
    proxima_pagina: str | None = None
    max_paginas: int = 50
    secoes_fora_da_posicao: list[str] = field(default_factory=list)
    colunas: dict[str, str] = field(default_factory=dict)
    colunas_numericas: list[str] = field(default_factory=list)
    detectar_numeros: bool = True


@dataclass
class Config:
    url_login: str
    seletores_login: SeletoresLogin
    formulario: list[Passo]
    relatorio: ConfigRelatorio
    navegacao_ate_formulario: list[Passo] = field(default_factory=list)
    baixar_pdf: list[Passo] = field(default_factory=list)
    tempo_limite_ms: int = 30000
    dias_uteis_atras: int = 5
    feriados_extras: list[date] = field(default_factory=list)
    grupo_padrao: str | None = None


def _exigir(d: dict[str, Any], chave: str, onde: str) -> Any:
    valor = d.get(chave)
    if valor in (None, ""):
        raise ErroParametros(f"configuração: '{onde}{chave}' é obrigatório")
    return valor


def _passos(lista: Any, nome: str) -> list[Passo]:
    passos = []
    for i, ps in enumerate(lista or []):
        acao = ps.get("acao")
        onde = f"{nome}[{i}]"
        if acao not in ACOES:
            raise ErroParametros(f"{onde}.acao deve ser um de {sorted(ACOES)}")
        if acao == "navegar" and not ps.get("url"):
            raise ErroParametros(f"{onde} (navegar) exige 'url'")
        if acao != "navegar" and not ps.get("seletor"):
            raise ErroParametros(f"{onde} ({acao}) exige 'seletor'")
        if acao in _PRECISA_VALOR and ps.get("valor") is None:
            raise ErroParametros(f"{onde} ({acao}) exige 'valor'")
        passos.append(Passo(acao, ps.get("seletor"), ps.get("valor"), ps.get("url"), ps.get("campo")))
    return passos


def carregar_config(caminho: str | Path) -> Config:
    p = Path(caminho)
    if not p.is_file():
        raise ErroParametros(f"arquivo de configuração não encontrado: {p}")
    try:
        bruto = json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ErroParametros(f"configuração não é um JSON válido: {exc}") from exc
    return config_de_dict(bruto)


def config_de_dict(bruto: dict[str, Any]) -> Config:
    if _PROIBIDAS & {k.lower() for k in bruto}:
        raise ErroParametros("credenciais e contas não ficam no arquivo de configuração; use parâmetros, variáveis de ambiente ou a página")
    url_login = _exigir(bruto, "url_login", "")
    if not str(url_login).startswith(("https://", "http://localhost", "http://127.0.0.1")):
        raise ErroParametros("url_login deve usar https:// (http só para localhost em testes)")

    sl = _exigir(bruto, "seletores_login", "")
    seletores = SeletoresLogin(
        usuario=_exigir(sl, "usuario", "seletores_login."), senha=_exigir(sl, "senha", "seletores_login."),
        entrar=_exigir(sl, "entrar", "seletores_login."), login_ok=_exigir(sl, "login_ok", "seletores_login."),
        erro_login=sl.get("erro_login"), codigo_mfa=sl.get("codigo_mfa"), confirmar_mfa=sl.get("confirmar_mfa"),
    )
    formulario = _passos(_exigir(bruto, "formulario", ""), "formulario")

    rel = _exigir(bruto, "relatorio", "")
    for padrao in rel.get("secoes_fora_da_posicao") or []:
        try:
            re.compile(padrao)
        except re.error as exc:
            raise ErroParametros(f"relatorio.secoes_fora_da_posicao: expressão inválida '{padrao}'") from exc
    relatorio = ConfigRelatorio(
        tabelas=_exigir(rel, "tabelas", "relatorio."),
        aguardar=rel.get("aguardar") or rel["tabelas"],
        frame=rel.get("frame"),
        sem_dados=rel.get("sem_dados"),
        titulos=rel.get("titulos") or "h1, h2, h3, h4",
        proxima_pagina=rel.get("proxima_pagina"),
        max_paginas=int(rel.get("max_paginas") or 50),
        secoes_fora_da_posicao=list(rel.get("secoes_fora_da_posicao") or []),
        colunas=dict(rel.get("colunas") or {}),
        colunas_numericas=list(rel.get("colunas_numericas") or []),
        detectar_numeros=bool(rel.get("detectar_numeros", True)),
    )
    if not 1 <= relatorio.max_paginas <= 500:
        raise ErroParametros("relatorio.max_paginas deve estar entre 1 e 500")

    tempo = int(bruto.get("tempo_limite_ms") or 30000)
    if not 1000 <= tempo <= 300000:
        raise ErroParametros("tempo_limite_ms deve estar entre 1000 e 300000")
    cal = bruto.get("calendario") or {}
    dias = int(cal.get("dias_uteis_atras", 5))
    if not 0 <= dias <= 60:
        raise ErroParametros("calendario.dias_uteis_atras deve estar entre 0 e 60")
    try:
        extras = [date.fromisoformat(d) for d in cal.get("feriados_extras") or []]
    except ValueError as exc:
        raise ErroParametros("calendario.feriados_extras: use datas AAAA-MM-DD") from exc
    baixar = _passos(bruto.get("baixar_pdf"), "baixar_pdf")
    if baixar and not any(p.acao == "baixar" for p in baixar):
        raise ErroParametros("baixar_pdf precisa de um passo com acao 'baixar'")
    return Config(
        url_login=url_login, seletores_login=seletores, formulario=formulario, relatorio=relatorio,
        navegacao_ate_formulario=_passos(bruto.get("navegacao_ate_formulario"), "navegacao_ate_formulario"),
        baixar_pdf=baixar, tempo_limite_ms=tempo, dias_uteis_atras=dias, feriados_extras=extras,
        grupo_padrao=(bruto.get("parametros_padrao") or {}).get("grupo"),
    )
