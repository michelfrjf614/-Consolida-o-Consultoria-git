"""Linha de comando.

  Lote:     python -m coleta_posicao --config config.json --arquivo-contas contas.txt
  Servidor: python -m coleta_posicao servidor --porta 8080
"""
from __future__ import annotations

import argparse
import getpass
import os
import sys
import uuid
from datetime import date
from pathlib import Path

from .calendario import data_referencia, ler_data
from .config import carregar_config
from .contas import ler_contas
from .erros import ErroColeta, ErroParametros
from .log import LogJson


def _argumentos(argv: list[str] | None) -> argparse.Namespace:
    p = argparse.ArgumentParser(prog="coleta_posicao", description="Coleta a posição (Carteira Diária) de uma lista de contas.")
    p.add_argument("--config", default=os.environ.get("COLETA_CONFIG", "config.json"))
    p.add_argument("--contas", default=os.environ.get("COLETA_CONTAS"), help="contas separadas por vírgula (ou COLETA_CONTAS)")
    p.add_argument("--arquivo-contas", help="arquivo com uma conta por linha (opcional: conta;grupo)")
    p.add_argument("--grupo", help="grupo da carteira (padrão: parametros_padrao.grupo do config)")
    p.add_argument("--data", help="data de referência (AAAA-MM-DD ou DD/MM/AAAA); padrão: D-N dias úteis")
    p.add_argument("--usuario", default=os.environ.get("PORTAL_USUARIO"))
    p.add_argument("--senha", help="evite: fica no histórico; prefira PORTAL_SENHA ou --senha-stdin")
    p.add_argument("--senha-stdin", action="store_true")
    p.add_argument("--codigo-mfa", default=os.environ.get("PORTAL_CODIGO_MFA"))
    p.add_argument("--login-manual", type=int, nargs="?", const=300, metavar="SEGUNDOS",
                   help="abre o navegador e espera você fazer o login (padrão 300s)")
    p.add_argument("--saida", default=os.environ.get("COLETA_SAIDA", "saida"))
    p.add_argument("--visivel", action="store_true")
    p.add_argument("--chromium", default=os.environ.get("CHROMIUM_PATH"))
    p.add_argument("--evidencia-erro", metavar="PASTA", help="capturas de tela das falhas (contêm dados sensíveis)")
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
    from .coletor import Credenciais, OpcoesNavegador
    from .lote import executar_lote

    args = _argumentos(argv)
    log = LogJson(str(uuid.uuid4()))
    try:
        cfg = carregar_config(args.config)
        linhas: list[str] = []
        if args.arquivo_contas:
            try:
                linhas += Path(args.arquivo_contas).read_text(encoding="utf-8").splitlines()
            except OSError as exc:
                raise ErroParametros(f"não foi possível ler {args.arquivo_contas}") from exc
        if args.contas:
            linhas += args.contas.split(",")
        contas = ler_contas(linhas, args.grupo or cfg.grupo_padrao)
        try:
            data = ler_data(args.data) if args.data else data_referencia(date.today(), cfg.dias_uteis_atras, cfg.feriados_extras)
        except ValueError as exc:
            raise ErroParametros(str(exc)) from exc

        cred = None
        if not args.login_manual:
            if not args.usuario:
                raise ErroParametros("informe o usuário por --usuario ou PORTAL_USUARIO (ou use --login-manual)")
            senha = _senha(args, log)
            if not senha:
                raise ErroParametros("senha vazia")
            log.proteger(args.usuario, senha, args.codigo_mfa)
            cred = Credenciais(args.usuario, senha, args.codigo_mfa)
        opcoes = OpcoesNavegador(args.visivel or bool(args.login_manual), args.chromium, args.evidencia_erro)
        pasta = Path(args.saida) / f"{data.isoformat()}_{log.execucao_id[:8]}"
        resumo = executar_lote(cfg, contas, data, pasta, log, opcoes, cred, args.login_manual)
        print(pasta)
        print(pasta / "indice.html")
        return resumo["codigo_saida"]
    except ErroColeta as exc:
        log.erro("coleta.falha", str(exc), tipo_erro=exc.tipo, codigo_saida=exc.codigo_saida)
        return exc.codigo_saida


def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] == "servidor":
        from .web import principal
        return principal(sys.argv[2:])
    return executar()


if __name__ == "__main__":
    sys.exit(main())
