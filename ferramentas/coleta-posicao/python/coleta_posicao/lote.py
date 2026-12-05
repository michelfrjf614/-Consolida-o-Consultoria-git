"""Execução de um lote: um login, várias contas; cada conta gera PDF, HTML, Markdown, JSON e CSV."""
from __future__ import annotations

import json
import time
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Callable

from . import FORMATO_LOTE
from .coletor import Credenciais, OpcoesNavegador, Sessao
from .config import Config
from .contas import EntradaConta
from .erros import ErroColeta
from .log import LogJson
from .paginas import markdown_posicao, pagina_conta, pagina_indice
from .saida import documento_conta, gravar_json_csv
from .transformacao import transformar


def agora() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def novo_resumo(execucao_id: str, contas: list[EntradaConta], data: date) -> dict[str, Any]:
    return {
        "formato": FORMATO_LOTE, "versao": 1, "id": execucao_id, "estado": "aguardando",
        "criado_em": agora(), "concluido_em": None, "data_referencia": data.isoformat(),
        "total_contas": len(contas), "erro": None, "codigo_saida": None,
        "contas": [{"indice": c.indice, "conta": c.mascarada, "pasta": c.pasta, "grupo": c.grupo, "estado": "pendente",
                    "erro": None, "linhas": None, "paginas": None, "arquivos": [], "duracao_ms": None} for c in contas],
    }


def gravar_resumo(resumo: dict[str, Any], pasta: Path) -> None:
    pasta.mkdir(parents=True, exist_ok=True)
    tmp = pasta / "resumo.json.tmp"
    tmp.write_text(json.dumps(resumo, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(pasta / "resumo.json")
    (pasta / "indice.html").write_text(pagina_indice(resumo), encoding="utf-8")


def executar_lote(cfg: Config, contas: list[EntradaConta], data: date, pasta: Path, log: LogJson,
                  opcoes: OpcoesNavegador, cred: Credenciais | None = None, login_manual_s: int | None = None,
                  resumo: dict[str, Any] | None = None,
                  ao_atualizar: Callable[[dict[str, Any]], None] | None = None) -> dict[str, Any]:
    resumo = resumo or novo_resumo(log.execucao_id, contas, data)
    log.proteger(*[c.conta for c in contas], *[c.digitos for c in contas])
    inicio_lote = time.monotonic()

    def salvar() -> None:
        gravar_resumo(resumo, pasta)
        if ao_atualizar:
            ao_atualizar(resumo)

    resumo["estado"] = "executando"
    salvar()
    log.info("lote.inicio", "coleta iniciada", total_contas=len(contas), data_referencia=data.isoformat())
    try:
        with Sessao(cfg, opcoes, log) as sessao:
            try:
                if login_manual_s:
                    sessao.login_manual(login_manual_s)
                else:
                    sessao.login(cred)
            except Exception:
                sessao.evidencia("login")
                raise
            for entrada, item in zip(contas, resumo["contas"]):
                _uma_conta(sessao, cfg, entrada, item, data, pasta, log, [c.conta for c in contas])
                salvar()
    except ErroColeta as exc:
        resumo["erro"], resumo["codigo_saida"] = str(exc), exc.codigo_saida
        log.erro("lote.falha", str(exc), tipo_erro=exc.tipo, codigo_saida=exc.codigo_saida)
    except Exception as exc:  # noqa: BLE001
        resumo["erro"], resumo["codigo_saida"] = f"erro inesperado: {type(exc).__name__}", 1
        log.erro("lote.falha", resumo["erro"], tipo_erro="erro_inesperado")

    for item in resumo["contas"]:
        if item["estado"] in ("pendente", "executando"):
            item["estado"], item["erro"] = "erro", f"não executada: {resumo['erro'] or 'interrompida'}"
    estados = {c["estado"] for c in resumo["contas"]}
    if resumo["erro"] and not estados & {"sucesso", "sem_dados"}:
        resumo["estado"] = "falha"
    elif "erro" in estados:
        resumo["estado"] = "concluida_com_erros"
    else:
        resumo["estado"] = "concluida"
    resumo["codigo_saida"] = {"concluida": 0, "concluida_com_erros": 6}.get(resumo["estado"], resumo.get("codigo_saida") or 1)
    resumo["concluido_em"] = agora()
    salvar()
    contagem = {e: sum(1 for c in resumo["contas"] if c["estado"] == e) for e in ("sucesso", "sem_dados", "erro")}
    log.info("lote.concluido", "coleta finalizada", estado=resumo["estado"], total_contas=len(contas),
             contas_sucesso=contagem["sucesso"], contas_sem_dados=contagem["sem_dados"], contas_erro=contagem["erro"],
             data_referencia=data.isoformat(), duracao_ms=round((time.monotonic() - inicio_lote) * 1000))
    return resumo


def _uma_conta(sessao: Sessao, cfg: Config, entrada: EntradaConta, item: dict[str, Any], data: date,
               pasta_lote: Path, log: LogJson, todas: list[str]) -> None:
    inicio = time.monotonic()
    pasta = pasta_lote / entrada.pasta
    pasta.mkdir(parents=True, exist_ok=True)
    item["estado"] = "executando"
    log.info("conta.inicio", "coletando conta", conta=entrada.mascarada, indice=entrada.indice)
    try:
        coleta = sessao.coletar_conta(entrada, data, pasta)
        res = transformar(coleta.tabelas, cfg.relatorio, todas)
        for aviso in res.avisos:
            log.aviso("extracao.valor_invalido", aviso, conta=entrada.mascarada)
        estado = "sem_dados" if coleta.sem_dados else "sucesso"
        coletado_em = agora()
        data_br = data.strftime("%d/%m/%Y")
        arquivos = []
        if coleta.pdf:
            arquivos.append("posicao.pdf")
        (pasta / "posicao.html").write_text(
            pagina_conta(entrada.mascarada, data_br, coletado_em, estado, bool(coleta.pdf), coleta.paginas, res,
                         coleta.sem_dados), encoding="utf-8")
        (pasta / "posicao.md").write_text(markdown_posicao(entrada.mascarada, data_br, coletado_em, res, coleta.sem_dados),
                                          encoding="utf-8")
        arquivos += ["posicao.html", "posicao.md"]
        arquivos += gravar_json_csv(documento_conta(log.execucao_id, coletado_em, entrada.mascarada, data.isoformat(),
                                                    estado, len(coleta.paginas), res), pasta)
        item.update(estado=estado, linhas=len(res.linhas), paginas=len(coleta.paginas), arquivos=arquivos)
        log.info("conta.concluida", "conta coletada", conta=entrada.mascarada, estado=estado, linhas=len(res.linhas),
                 paginas=len(coleta.paginas), pdf=bool(coleta.pdf), secoes_excluidas=len(res.secoes_excluidas),
                 valores_invalidos=res.valores_invalidos, duracao_ms=round((time.monotonic() - inicio) * 1000))
    except Exception as exc:  # noqa: BLE001 — uma conta com erro não interrompe as demais
        sessao.evidencia(entrada.pasta)
        msg = str(exc) if isinstance(exc, ErroColeta) else f"erro inesperado: {type(exc).__name__}"
        item.update(estado="erro", erro=msg)
        log.erro("conta.falha", msg, conta=entrada.mascarada, tipo_erro=getattr(exc, "tipo", "erro_inesperado"),
                 duracao_ms=round((time.monotonic() - inicio) * 1000))
    item["duracao_ms"] = round((time.monotonic() - inicio) * 1000)
    if item["estado"] != "erro":
        item["erro"] = None
