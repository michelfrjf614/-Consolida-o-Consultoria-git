"""Executa a coleta real (Chromium + Playwright) contra o portal fictício de teste."""
import functools
import json
import os
import subprocess
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]
PORTAL = RAIZ / "teste" / "portal-ficticio"
PYTHON = Path(__file__).resolve().parents[1]


class _Silencioso(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@pytest.fixture(scope="module")
def portal():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Silencioso, directory=str(PORTAL)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()


@pytest.fixture
def config(portal, tmp_path):
    cfg = json.loads((RAIZ / "config.exemplo.json").read_text(encoding="utf-8"))
    cfg["url_login"] = f"{portal}/login.html"
    cfg["tempo_limite_ms"] = 5000
    caminho = tmp_path / "config.json"
    caminho.write_text(json.dumps(cfg), encoding="utf-8")
    return caminho


def _rodar(config, tmp_path, usuario, senha, *extra):
    env = {**os.environ, "PORTAL_USUARIO": usuario, "PORTAL_SENHA": senha}
    if Path("/opt/pw-browsers/chromium").exists():
        env.setdefault("CHROMIUM_PATH", "/opt/pw-browsers/chromium")
    return subprocess.run([sys.executable, "-m", "coleta_posicao", "--config", str(config),
                           "--saida", str(tmp_path / "saida"), *extra],
                          cwd=PYTHON, env=env, capture_output=True, text=True, timeout=120)


def test_coleta_com_sucesso(config, tmp_path):
    r = _rodar(config, tmp_path, "usuario-teste", "senha-teste")
    assert r.returncode == 0, r.stderr
    arquivos = sorted((tmp_path / "saida").iterdir())
    assert [a.suffix for a in arquivos] == [".csv", ".json"]
    doc = json.loads(arquivos[1].read_text(encoding="utf-8"))
    assert doc["conta"] == "12345XX"
    assert doc["data_referencia"] == "2026-11-28"
    assert doc["total_linhas"] == 4
    assert doc["linhas"][0] == {"secao": "Renda Fixa", "ativo": "CDB EXEMPLO 2028", "quantidade": 10, "preco": 1050.25,
                                "valor_bruto": 10502.5, "percentual_carteira": 41.2, "observacao": "Conta 12345XX"}
    assert doc["linhas"][3]["valor_bruto"] == -1.5 and doc["linhas"][3]["quantidade"] == 1000
    csv = arquivos[0].read_text(encoding="utf-8-sig")
    assert "1050,25" in csv
    todo = r.stdout + r.stderr + csv + arquivos[1].read_text(encoding="utf-8")
    for proibido in ("1234567", "senha-teste", "usuario-teste"):
        assert proibido not in todo
    eventos = [json.loads(l)["evento"] for l in r.stderr.splitlines()]
    assert eventos[-1] == "coleta.concluida"


def test_senha_pela_stdin_e_saida_padrao(config, tmp_path):
    env = {**os.environ, "CHROMIUM_PATH": os.environ.get("CHROMIUM_PATH", "/opt/pw-browsers/chromium")}
    env.pop("PORTAL_SENHA", None)
    r = subprocess.run([sys.executable, "-m", "coleta_posicao", "--config", str(config), "--usuario", "usuario-teste",
                        "--senha-stdin", "--stdout"], cwd=PYTHON, env=env, input="senha-teste\n",
                       capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout)["total_linhas"] == 4


def test_senha_errada_retorna_codigo_3(config, tmp_path):
    r = _rodar(config, tmp_path, "usuario-teste", "errada")
    assert r.returncode == 3
    assert "autenticacao" in r.stderr and "errada" not in r.stderr


def test_mfa_sem_codigo_e_com_codigo(config, tmp_path):
    assert _rodar(config, tmp_path, "usuario-mfa", "senha-teste").returncode == 3
    r = _rodar(config, tmp_path, "usuario-mfa", "senha-teste", "--codigo-mfa", "123456", "--stdout")
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout)["conta"] == "12345XX"


def test_sem_config_retorna_codigo_2(tmp_path):
    r = _rodar(tmp_path / "nao-existe.json", tmp_path, "u", "s")
    assert r.returncode == 2
