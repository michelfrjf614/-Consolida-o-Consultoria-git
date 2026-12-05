"""Transforma as tabelas lidas do relatório em linhas de posição (função pura, sem navegador)."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any

from .config import ConfigRelatorio
from .mascara import remover_conta
from .numeros import converter_numero

COLUNAS_FIXAS = ["secao", "classe_ativo"]
_ZERO_A_ESQUERDA = re.compile(r"^0\d")  # códigos como "0123" continuam texto


@dataclass
class LinhaBruta:
    celulas: list[str]
    grupo: bool = False


@dataclass
class TabelaBruta:
    secao: str | None
    cabecalhos: list[str]
    linhas: list[LinhaBruta]


@dataclass
class ResultadoTransformacao:
    linhas: list[dict[str, Any]] = field(default_factory=list)   # valores (números convertidos)
    textos: list[dict[str, Any]] = field(default_factory=list)   # texto exatamente como no relatório
    colunas: list[str] = field(default_factory=list)             # colunas de dados, na ordem do relatório
    rotulos: dict[str, str] = field(default_factory=dict)        # coluna -> cabeçalho original
    numericas: list[str] = field(default_factory=list)
    secoes_excluidas: list[str] = field(default_factory=list)
    valores_invalidos: int = 0
    avisos: list[str] = field(default_factory=list)


def _espacos(t: str | None) -> str:
    return re.sub(r"\s+", " ", t or "").strip()


def chave_coluna(cabecalho: str) -> str:
    """'Preço Médio' -> 'preco_medio'; '% Resultado' -> 'percentual_resultado'."""
    sem_acento = unicodedata.normalize("NFKD", cabecalho.replace("%", " percentual ")).encode("ascii", "ignore").decode()
    chave = re.sub(r"[^a-z0-9]+", "_", sem_acento.lower()).strip("_")
    return chave or "coluna"


def _mapear(cabecalho: str, colunas: dict[str, str]) -> str:
    c = _espacos(cabecalho)
    if c in colunas:
        return colunas[c]
    for origem, destino in colunas.items():
        if _espacos(origem).casefold() == c.casefold():
            return destino
    return chave_coluna(c)


def _mascarar(texto: str, contas: list[str]) -> str:
    for c in contas:
        texto = remover_conta(texto, c) or ""
    return texto


def transformar(tabelas: list[TabelaBruta], rel: ConfigRelatorio, contas: list[str]) -> ResultadoTransformacao:
    res = ResultadoTransformacao()
    padroes = [re.compile(p, re.IGNORECASE) for p in rel.secoes_fora_da_posicao]

    def fora(t: str | None) -> bool:
        return bool(t) and any(p.search(t) for p in padroes)

    def excluir(nome: str) -> None:
        if nome not in res.secoes_excluidas:
            res.secoes_excluidas.append(nome)

    cab_anterior: list[str] | None = None
    classe: str | None = None
    for tab in tabelas:
        secao = _mascarar(_espacos(tab.secao), contas) or None
        if fora(secao):
            excluir(secao)
            continue
        chaves: list[str] = []
        for h in tab.cabecalhos:
            k = base = _mapear(h, rel.colunas)
            n = 2
            while k in chaves or k in COLUNAS_FIXAS:
                k, n = f"{base}_{n}", n + 1
            chaves.append(k)
            res.rotulos.setdefault(k, _espacos(h))
        if tab.cabecalhos != cab_anterior:
            classe = None  # tabela nova: a classe não continua da anterior
        cab_anterior = tab.cabecalhos
        grupo_fora = False
        for linha in tab.linhas:
            textos = [_mascarar(_espacos(c), contas) for c in linha.celulas]
            if linha.grupo:
                nome = textos[0] if textos else ""
                grupo_fora = fora(nome)
                if grupo_fora:
                    excluir(nome)
                else:
                    classe = nome or classe
                continue
            if grupo_fora or not any(textos):
                continue
            d: dict[str, Any] = {"secao": secao, "classe_ativo": classe or secao}
            for ci, t in enumerate(textos):
                k = chaves[ci] if ci < len(chaves) else f"coluna_{ci + 1}"
                res.rotulos.setdefault(k, k)
                d[k] = t or None
                if k not in res.colunas:
                    res.colunas.append(k)
            res.textos.append(d)

    numericas = [c for c in res.colunas if c in rel.colunas_numericas]
    if rel.detectar_numeros:
        for c in res.colunas:
            if c in numericas:
                continue
            valores = [l[c] for l in res.textos if l.get(c)]
            if valores and not any(_ZERO_A_ESQUERDA.match(v) for v in valores) and all(_numero_ok(v) for v in valores):
                numericas.append(c)
    res.numericas = [c for c in res.colunas if c in numericas]

    for i, t in enumerate(res.textos):
        v: dict[str, Any] = dict(t)
        for c in res.numericas:
            if t.get(c) is None:
                continue
            try:
                v[c] = converter_numero(t[c])
            except ValueError:
                res.valores_invalidos += 1
                res.avisos.append(f"linha {i + 1}, coluna '{c}': valor não numérico")
                v[c] = None
        res.linhas.append(v)
    return res


def _numero_ok(v: str) -> bool:
    try:
        converter_numero(v)
        return True
    except ValueError:
        return False


def decimal_para_texto(v: Decimal) -> str:
    return format(v, "f")
