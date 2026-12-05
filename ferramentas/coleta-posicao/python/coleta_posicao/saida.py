"""Arquivos por conta: JSON e CSV da posição (CSV pt-BR: ';' e vírgula decimal, UTF-8 com BOM)."""
from __future__ import annotations

import csv
import json
from decimal import Decimal
from pathlib import Path
from typing import Any

from . import FORMATO, VERSAO_FORMATO
from .transformacao import COLUNAS_FIXAS, ResultadoTransformacao, decimal_para_texto


def _json_padrao(v: Any) -> Any:
    if isinstance(v, Decimal):
        return int(v) if v.as_tuple().exponent >= 0 else float(v)
    raise TypeError(type(v).__name__)


def para_json(doc: Any) -> str:
    return json.dumps(doc, ensure_ascii=False, indent=2, default=_json_padrao)


def documento_conta(execucao_id: str, coletado_em: str, conta: str, data_iso: str, estado: str,
                    paginas: int, res: ResultadoTransformacao) -> dict[str, Any]:
    return {
        "formato": FORMATO, "versao": VERSAO_FORMATO, "execucao_id": execucao_id, "coletado_em": coletado_em,
        "conta": conta, "data_referencia": data_iso, "estado": estado, "paginas": paginas,
        "secoes_excluidas": res.secoes_excluidas, "total_linhas": len(res.linhas),
        "colunas": COLUNAS_FIXAS + res.colunas, "rotulos": res.rotulos, "colunas_numericas": res.numericas,
        "linhas": res.linhas,
    }


def _celula_csv(v: Any) -> str:
    if v is None:
        return ""
    if isinstance(v, Decimal):
        return decimal_para_texto(v).replace(".", ",")
    return str(v)


def gravar_json_csv(doc: dict[str, Any], pasta: Path) -> list[str]:
    (pasta / "posicao.json").write_text(para_json(doc), encoding="utf-8")
    fixas = ["execucao_id", "coletado_em", "conta", "data_referencia"]
    with (pasta / "posicao.csv").open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow(fixas + doc["colunas"])
        for linha in doc["linhas"]:
            w.writerow([_celula_csv(doc[c]) for c in fixas] + [_celula_csv(linha.get(c)) for c in doc["colunas"]])
    return ["posicao.json", "posicao.csv"]
