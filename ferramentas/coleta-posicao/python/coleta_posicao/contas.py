"""Lista de contas de entrada: 'conta' ou 'conta;grupo' por linha."""
from __future__ import annotations

import re
from dataclasses import dataclass

from .erros import ErroParametros
from .mascara import mascarar_conta


@dataclass(frozen=True)
class EntradaConta:
    indice: int
    conta: str          # como informada (sem espaços nas pontas)
    grupo: str | None

    @property
    def digitos(self) -> str:
        return re.sub(r"\D", "", self.conta)

    @property
    def mascarada(self) -> str:
        return mascarar_conta(self.conta) or "conta"

    @property
    def pasta(self) -> str:
        return f"{self.indice:02d}_{self.mascarada}"


def ler_contas(linhas: list[str], grupo_padrao: str | None = None) -> list[EntradaConta]:
    contas: list[EntradaConta] = []
    for bruta in linhas:
        linha = bruta.strip()
        if not linha or linha.startswith("#"):
            continue
        conta, _, grupo = (p.strip() for p in linha.partition(";"))
        if re.search(r"[xX]", conta):
            raise ErroParametros(f"'{conta}' é a conta de exemplo (mascarada): informe o número real")
        if not re.fullmatch(r"[\d.\-/ ]+", conta) or not 3 <= len(re.sub(r"\D", "", conta)) <= 20:
            raise ErroParametros(f"conta inválida na linha {len(contas) + 1}: use apenas números (e . - /)")
        contas.append(EntradaConta(len(contas) + 1, conta, grupo or grupo_padrao))
    if not contas:
        raise ErroParametros("informe ao menos uma conta")
    if len(contas) > 200:
        raise ErroParametros("no máximo 200 contas por execução")
    return contas
