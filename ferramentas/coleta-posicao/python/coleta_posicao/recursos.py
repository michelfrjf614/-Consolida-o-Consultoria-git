"""Localiza os arquivos compartilhados com a versão .NET (scripts JS, modelos HTML e a página web)."""
from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def raiz() -> Path:
    if os.environ.get("COLETA_RECURSOS"):
        return Path(os.environ["COLETA_RECURSOS"])
    for p in Path(__file__).resolve().parents:
        if (p / "recursos" / "ler_tabelas.js").is_file():
            return p
    raise FileNotFoundError("pasta 'recursos' não encontrada (defina COLETA_RECURSOS)")


@lru_cache(maxsize=None)
def texto(relativo: str) -> str:
    return (raiz() / relativo).read_text(encoding="utf-8")
