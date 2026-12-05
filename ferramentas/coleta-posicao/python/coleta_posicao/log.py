"""Log estruturado em JSON (uma linha por evento, em stderr) — pronto para Dynatrace/OneAgent ou Data Lake."""
from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from typing import Any


class LogJson:
    def __init__(self, execucao_id: str, servico: str = "coleta-posicao", saida=None):
        self.execucao_id = execucao_id
        self.servico = servico
        self._saida = saida or sys.stderr
        self._segredos: list[str] = []

    def proteger(self, *valores: str | None) -> None:
        """Registra valores que nunca podem aparecer no log (senha, usuário, conta)."""
        self._segredos.extend(v for v in valores if v and len(v) >= 3)

    def _limpar(self, texto: str) -> str:
        for s in self._segredos:
            texto = texto.replace(s, "***")
        return texto

    def evento(self, nivel: str, evento: str, mensagem: str, **campos: Any) -> None:
        registro = {
            "timestamp": datetime.now(timezone.utc).isoformat(timespec="milliseconds"),
            "level": nivel,
            "service.name": self.servico,
            "execucao_id": self.execucao_id,
            "evento": evento,
            "content": mensagem,
            **campos,
        }
        linha = json.dumps(registro, ensure_ascii=False, default=str)
        print(self._limpar(linha), file=self._saida, flush=True)

    def info(self, evento: str, mensagem: str, **campos: Any) -> None:
        self.evento("INFO", evento, mensagem, **campos)

    def aviso(self, evento: str, mensagem: str, **campos: Any) -> None:
        self.evento("WARN", evento, mensagem, **campos)

    def erro(self, evento: str, mensagem: str, **campos: Any) -> None:
        self.evento("ERROR", evento, mensagem, **campos)
