"""Transforma as tabelas lidas da página em linhas normalizadas (função pura, sem navegador)."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Any

from .config import ConfigRelatorio
from .mascara import remover_conta
from .numeros import converter_numero


@dataclass
class TabelaBruta:
    secao: str | None
    cabecalhos: list[str]
    linhas: list[list[str]]


@dataclass
class ResultadoTransformacao:
    linhas: list[dict[str, Any]] = field(default_factory=list)
    colunas: list[str] = field(default_factory=list)
    valores_invalidos: int = 0
    avisos: list[str] = field(default_factory=list)


def _espacos(t: str) -> str:
    return re.sub(r"\s+", " ", t or "").strip()


def chave_coluna(cabecalho: str) -> str:
    """'% da carteira' -> 'da_carteira'; 'Preço Médio' -> 'preco_medio'."""
    sem_acento = unicodedata.normalize("NFKD", cabecalho).encode("ascii", "ignore").decode()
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


def data_iso(texto: str | None) -> str | None:
    """'28/11/2026' -> '2026-11-28'. Se não reconhecer, devolve o texto limpo."""
    if not texto:
        return None
    t = _espacos(texto)
    m = re.search(r"(\d{2})/(\d{2})/(\d{4})", t)
    if m:
        try:
            return datetime.strptime(m.group(0), "%d/%m/%Y").date().isoformat()
        except ValueError:
            pass
    m = re.search(r"\d{4}-\d{2}-\d{2}", t)
    return m.group(0) if m else t


def transformar(tabelas: list[TabelaBruta], rel: ConfigRelatorio, conta_bruta: str | None) -> ResultadoTransformacao:
    res = ResultadoTransformacao()
    numericas = set(rel.colunas_numericas)
    vistas: dict[str, None] = {"secao": None}
    for ti, tab in enumerate(tabelas):
        chaves: list[str] = []
        for h in tab.cabecalhos:
            k = _mapear(h, rel.colunas)
            base, n = k, 2
            while k in chaves:  # cabeçalhos repetidos
                k, n = f"{base}_{n}", n + 1
            chaves.append(k)
        for li, celulas in enumerate(tab.linhas):
            if not any(_espacos(c) for c in celulas):
                continue
            linha: dict[str, Any] = {"secao": remover_conta(_espacos(tab.secao), conta_bruta) if tab.secao else None}
            for ci, bruto in enumerate(celulas):
                k = chaves[ci] if ci < len(chaves) else f"coluna_{ci + 1}"
                texto = remover_conta(_espacos(bruto), conta_bruta)
                valor: Any = texto if texto != "" else None
                if k in numericas:
                    try:
                        valor = converter_numero(texto)
                    except ValueError:
                        res.valores_invalidos += 1
                        res.avisos.append(f"tabela {ti + 1}, linha {li + 1}, coluna '{k}': valor não numérico")
                        valor = None
                linha[k] = valor
                vistas.setdefault(k, None)
            res.linhas.append(linha)
    res.colunas = list(vistas)
    return res


def decimal_para_texto(v: Decimal) -> str:
    return format(v, "f")
