"""Leitura e validação do arquivo de configuração (URLs e seletores do portal; nunca credenciais)."""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .erros import ErroParametros

_ACOES = {"clicar", "aguardar", "navegar"}
_PROIBIDAS = {"usuario", "senha", "password", "user", "login", "token"}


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
    url: str | None = None


@dataclass
class ConfigRelatorio:
    tabelas: str
    conta: str | None = None
    data_referencia: str | None = None
    colunas: dict[str, str] = field(default_factory=dict)
    colunas_numericas: list[str] = field(default_factory=list)


@dataclass
class Config:
    url_login: str
    seletores_login: SeletoresLogin
    relatorio: ConfigRelatorio
    url_relatorio: str | None = None
    passos_ate_relatorio: list[Passo] = field(default_factory=list)
    tempo_limite_ms: int = 30000


def _exigir(d: dict[str, Any], chave: str, onde: str) -> Any:
    valor = d.get(chave)
    if valor in (None, ""):
        raise ErroParametros(f"configuração: '{onde}{chave}' é obrigatório")
    return valor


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
        raise ErroParametros("credenciais não podem ficar no arquivo de configuração; use parâmetros ou variáveis de ambiente")
    url_login = _exigir(bruto, "url_login", "")
    if not str(url_login).startswith(("https://", "http://localhost", "http://127.0.0.1", "file://")):
        raise ErroParametros("url_login deve usar https:// (http só para localhost em testes)")

    sl = _exigir(bruto, "seletores_login", "")
    seletores = SeletoresLogin(
        usuario=_exigir(sl, "usuario", "seletores_login."),
        senha=_exigir(sl, "senha", "seletores_login."),
        entrar=_exigir(sl, "entrar", "seletores_login."),
        login_ok=_exigir(sl, "login_ok", "seletores_login."),
        erro_login=sl.get("erro_login"),
        codigo_mfa=sl.get("codigo_mfa"),
        confirmar_mfa=sl.get("confirmar_mfa"),
    )

    passos = []
    for i, ps in enumerate(bruto.get("passos_ate_relatorio") or []):
        acao = ps.get("acao")
        if acao not in _ACOES:
            raise ErroParametros(f"passos_ate_relatorio[{i}].acao deve ser um de {sorted(_ACOES)}")
        if acao == "navegar" and not ps.get("url"):
            raise ErroParametros(f"passos_ate_relatorio[{i}] (navegar) exige 'url'")
        if acao != "navegar" and not ps.get("seletor"):
            raise ErroParametros(f"passos_ate_relatorio[{i}] ({acao}) exige 'seletor'")
        passos.append(Passo(acao=acao, seletor=ps.get("seletor"), url=ps.get("url")))

    rel = _exigir(bruto, "relatorio", "")
    relatorio = ConfigRelatorio(
        tabelas=_exigir(rel, "tabelas", "relatorio."),
        conta=rel.get("conta"),
        data_referencia=rel.get("data_referencia"),
        colunas=dict(rel.get("colunas") or {}),
        colunas_numericas=list(rel.get("colunas_numericas") or []),
    )
    tempo = int(bruto.get("tempo_limite_ms") or 30000)
    if not 1000 <= tempo <= 300000:
        raise ErroParametros("tempo_limite_ms deve estar entre 1000 e 300000")
    return Config(
        url_login=url_login,
        seletores_login=seletores,
        relatorio=relatorio,
        url_relatorio=bruto.get("url_relatorio"),
        passos_ate_relatorio=passos,
        tempo_limite_ms=tempo,
    )
