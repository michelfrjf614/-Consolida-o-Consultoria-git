"""Gravação do resultado em JSON e CSV (CSV em pt-BR: ';' e vírgula decimal, UTF-8 com BOM)."""
from __future__ import annotations

import csv
import json
from decimal import Decimal
from pathlib import Path
from typing import Any

from . import FORMATO, VERSAO_FORMATO
from .transformacao import decimal_para_texto


def montar_documento(execucao_id: str, coletado_em: str, conta: str | None, data_ref: str | None,
                     colunas: list[str], linhas: list[dict[str, Any]]) -> dict[str, Any]:
    return {
        "formato": FORMATO,
        "versao": VERSAO_FORMATO,
        "execucao_id": execucao_id,
        "coletado_em": coletado_em,
        "conta": conta,
        "data_referencia": data_ref,
        "total_linhas": len(linhas),
        "colunas": colunas,
        "linhas": linhas,
    }


def _json_padrao(v: Any) -> Any:
    if isinstance(v, Decimal):
        return float(v)
    raise TypeError(type(v).__name__)


def para_json(doc: dict[str, Any]) -> str:
    return json.dumps(doc, ensure_ascii=False, indent=2, default=_json_padrao)


def _celula_csv(v: Any) -> str:
    if v is None:
        return ""
    if isinstance(v, Decimal):
        return decimal_para_texto(v).replace(".", ",")
    return str(v)


def gravar(doc: dict[str, Any], pasta: str | Path, formato: str) -> list[Path]:
    pasta = Path(pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    base = f"posicao_{doc['data_referencia'] or doc['coletado_em'][:10]}_{doc['execucao_id'][:8]}"
    arquivos: list[Path] = []
    if formato in ("json", "ambos"):
        caminho = pasta / f"{base}.json"
        caminho.write_text(para_json(doc), encoding="utf-8")
        arquivos.append(caminho)
    if formato in ("csv", "ambos"):
        caminho = pasta / f"{base}.csv"
        fixas = ["execucao_id", "coletado_em", "conta", "data_referencia"]
        with caminho.open("w", encoding="utf-8-sig", newline="") as f:
            w = csv.writer(f, delimiter=";")
            w.writerow(fixas + doc["colunas"])
            for linha in doc["linhas"]:
                w.writerow([_celula_csv(doc[c]) for c in fixas] + [_celula_csv(linha.get(c)) for c in doc["colunas"]])
        arquivos.append(caminho)
    return arquivos
