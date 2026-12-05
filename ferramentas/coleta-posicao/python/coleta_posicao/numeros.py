"""Conversão de números no formato brasileiro (e variações) para Decimal."""
from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation

_VAZIOS = {"", "-", "--", "—", "n/a", "n/d", "nd"}


def converter_numero(texto: str | None) -> Decimal | None:
    """'R$ 1.234,56' -> 1234.56; '(1,50)' -> -1.50; '12,5%' -> 12.5; '-' -> None.

    Regra de separadores: com '.' e ',' presentes, o último é o decimal; só ',' é decimal;
    só '.' é milhar quando o formato é 1.234.567, senão é decimal.
    Levanta ValueError quando o texto não é um número.
    """
    if texto is None:
        return None
    t = texto.strip().replace(" ", " ")
    if t.lower() in _VAZIOS:
        return None
    negativo = False
    if t.startswith("(") and t.endswith(")"):
        negativo, t = True, t[1:-1]
    t = re.sub(r"(?i)r\$|us\$|\$|%|\s", "", t)
    if t.startswith("-"):
        negativo, t = (not negativo), t[1:]
    elif t.startswith("+"):
        t = t[1:]
    if t.endswith("-"):  # alguns relatórios usam 1.234,56-
        negativo, t = (not negativo), t[:-1]
    if not t or not re.fullmatch(r"[\d.,]+", t):
        raise ValueError(f"valor não numérico: {texto!r}")
    if "," in t and "." in t:
        decimal_sep = "," if t.rfind(",") > t.rfind(".") else "."
        milhar = "." if decimal_sep == "," else ","
        t = t.replace(milhar, "").replace(decimal_sep, ".")
    elif "," in t:
        if t.count(",") > 1:
            raise ValueError(f"valor não numérico: {texto!r}")
        t = t.replace(",", ".")
    elif "." in t and re.fullmatch(r"\d{1,3}(\.\d{3})+", t):
        t = t.replace(".", "")
    elif t.count(".") > 1:
        raise ValueError(f"valor não numérico: {texto!r}")
    try:
        valor = Decimal(t)
    except InvalidOperation as exc:
        raise ValueError(f"valor não numérico: {texto!r}") from exc
    return -valor if negativo else valor
