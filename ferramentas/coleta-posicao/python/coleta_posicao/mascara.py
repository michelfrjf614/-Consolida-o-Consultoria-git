"""Mascaramento de dados sensíveis: a conta nunca sai inteira (últimos 2 dígitos viram XX)."""
from __future__ import annotations

import re


def mascarar_conta(conta: str | None) -> str | None:
    """'1234567' -> '12345XX'; '12345-6' -> '1234XX'. Com até 2 dígitos, mascara tudo."""
    if conta is None:
        return None
    digitos = re.sub(r"\D", "", conta)
    if not digitos:
        return None
    if len(digitos) <= 2:
        return "X" * len(digitos)
    return digitos[:-2] + "XX"


def remover_conta(texto: str | None, conta: str | None) -> str | None:
    """Substitui ocorrências da conta (com ou sem separadores) pelo valor mascarado."""
    if texto is None or not conta:
        return texto
    digitos = re.sub(r"\D", "", conta)
    if len(digitos) < 3:
        return texto
    # Aceita separadores (., -, espaço, /) entre os dígitos da conta.
    padrao = r"(?<!\d)" + r"[\s./-]?".join(re.escape(d) for d in digitos) + r"(?!\d)"
    return re.sub(padrao, mascarar_conta(digitos) or "", texto)
