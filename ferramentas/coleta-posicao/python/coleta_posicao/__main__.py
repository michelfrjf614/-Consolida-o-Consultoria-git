"""Linha de comando: python -m coleta_posicao --config config.json --usuario U [--senha-stdin]"""
from __future__ import annotations

import argparse
import getpass
import os
import sys
import time
import uuid
from datetime import datetime, timezone

from .config import carregar_config
from .erros import ErroColeta, ErroParametros
from .log import LogJson
from .mascara import mascarar_conta
from .saida import gravar, montar_documento, para_json
from .transformacao import data_iso, transformar


def _argumentos(argv: list[str] | None) -> argparse.Namespace:
    p = argparse.ArgumentParser(prog="coleta_posicao", description="Coleta o relatório de posição de um portal web autenticado.")
    p.add_argument("--config", default=os.environ.get("COLETA_CONFIG", "config.json"), help="arquivo JSON com URLs e seletores")
    p.add_argument("--usuario", default=os.environ.get("PORTAL_USUARIO"), help="usuário (ou PORTAL_USUARIO)")
    p.add_argument("--senha", help="senha (evite: fica visível no histórico; prefira PORTAL_SENHA ou --senha-stdin)")
    p.add_argument("--senha-stdin", action="store_true", help="lê a senha da entrada padrão (primeira linha)")
    p.add_argument("--codigo-mfa", default=os.environ.get("PORTAL_CODIGO_MFA"), help="código de verificação, se o portal pedir")
    p.add_argument("--saida", default=os.environ.get("COLETA_SAIDA", "saida"), help="pasta dos arquivos gerados")
    p.add_argument("--formato", choices=["json", "csv", "ambos"], default="ambos")
    p.add_argument("--stdout", action="store_true", help="escreve o JSON na saída padrão em vez de gravar arquivos")
    p.add_argument("--visivel", action="store_true", help="abre o navegador com janela (depuração)")
    p.add_argument("--chromium", default=os.environ.get("CHROMIUM_PATH"), help="caminho do executável do Chromium")
    p.add_argument("--evidencia-erro", metavar="PASTA", help="salva captura de tela quando falhar (contém dados sensíveis)")
    return p.parse_args(argv)


def _senha(args: argparse.Namespace, log: LogJson) -> str:
    if args.senha:
        log.aviso("parametro.senha_linha_comando", "senha recebida pela linha de comando; prefira PORTAL_SENHA ou --senha-stdin")
        return args.senha
    if args.senha_stdin:
        return sys.stdin.readline().rstrip("\r\n")
    if os.environ.get("PORTAL_SENHA"):
        return os.environ["PORTAL_SENHA"]
    if sys.stdin.isatty():
        return getpass.getpass("Senha: ")
    raise ErroParametros("informe a senha por PORTAL_SENHA, --senha-stdin ou --senha")


def executar(argv: list[str] | None = None) -> int:
    from .coletor import Credenciais, OpcoesNavegador, coletar_pagina  # importa Playwright só aqui

    args = _argumentos(argv)
    execucao_id = str(uuid.uuid4())
    log = LogJson(execucao_id)
    inicio = time.monotonic()
    coletado_em = datetime.now(timezone.utc).isoformat(timespec="seconds")
    try:
        cfg = carregar_config(args.config)
        if not args.usuario:
            raise ErroParametros("informe o usuário por --usuario ou PORTAL_USUARIO")
        senha = _senha(args, log)
        if not senha:
            raise ErroParametros("senha vazia")
        log.proteger(args.usuario, senha, args.codigo_mfa)
        log.info("coleta.inicio", "coleta iniciada")

        cred = Credenciais(args.usuario, senha, args.codigo_mfa)
        opcoes = OpcoesNavegador(args.visivel, args.chromium, args.evidencia_erro)
        pagina = coletar_pagina(cfg, cred, opcoes, log)
        log.proteger(pagina.conta_bruta)

        res = transformar(pagina.tabelas, cfg.relatorio, pagina.conta_bruta)
        for aviso in res.avisos:
            log.aviso("extracao.valor_invalido", aviso)
        if not res.linhas:
            log.aviso("extracao.vazia", "relatório sem linhas")
        doc = montar_documento(execucao_id, coletado_em, mascarar_conta(pagina.conta_bruta),
                               data_iso(pagina.data_referencia_bruta), res.colunas, res.linhas)
        if args.stdout:
            print(para_json(doc))
            arquivos = []
        else:
            arquivos = gravar(doc, args.saida, args.formato)
            for a in arquivos:
                print(a)
        log.info("coleta.concluida", "coleta concluída", status="sucesso", conta=doc["conta"],
                 data_referencia=doc["data_referencia"], linhas=len(res.linhas), tabelas=len(pagina.tabelas),
                 valores_invalidos=res.valores_invalidos, arquivos=[str(a) for a in arquivos],
                 duracao_ms=round((time.monotonic() - inicio) * 1000))
        return 0
    except ErroColeta as exc:
        log.erro("coleta.falha", str(exc), status="falha", tipo_erro=exc.tipo, codigo_saida=exc.codigo_saida,
                 duracao_ms=round((time.monotonic() - inicio) * 1000))
        return exc.codigo_saida
    except Exception as exc:  # noqa: BLE001 — registra e devolve código genérico
        log.erro("coleta.falha", f"erro inesperado: {type(exc).__name__}", status="falha", tipo_erro="erro_inesperado",
                 codigo_saida=1, duracao_ms=round((time.monotonic() - inicio) * 1000))
        return 1


if __name__ == "__main__":
    sys.exit(executar())
