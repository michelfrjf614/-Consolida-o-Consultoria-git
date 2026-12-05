"""Servidor web real (uvicorn) + coleta real contra o portal fictício."""
import io
import json
import socket
import subprocess
import sys
import time
import zipfile

import httpx
import pytest

from conftest import PYTHON

AUTH = ("operador", "senha-web-teste")


@pytest.fixture
def servidor(config, tmp_path, ambiente):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        porta = s.getsockname()[1]
    env = {**ambiente, "WEB_USUARIO": AUTH[0], "WEB_SENHA": AUTH[1], "PORTAL_USUARIO": "usuario-teste",
           "PORTAL_SENHA": "senha-teste"}
    proc = subprocess.Popen([sys.executable, "-m", "coleta_posicao", "servidor", "--porta", str(porta), "--config", str(config),
                             "--saida", str(tmp_path / "web")], cwd=PYTHON, env=env, stdout=subprocess.PIPE,
                            stderr=subprocess.PIPE, text=True)
    url = f"http://127.0.0.1:{porta}"
    for _ in range(100):
        try:
            if httpx.get(f"{url}/saude").status_code == 200:
                break
        except httpx.HTTPError:
            time.sleep(0.1)
    yield url
    proc.terminate()
    _, erros = proc.communicate(timeout=10)
    for proibido in ("senha-teste", "usuario-teste", "1234567", AUTH[1]):
        assert proibido not in erros


def test_sem_credenciais_nao_sobe(tmp_path, ambiente):
    r = subprocess.run([sys.executable, "-m", "coleta_posicao", "servidor", "--porta", "1"], cwd=PYTHON, env=ambiente,
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 2 and "WEB_USUARIO" in r.stderr


def test_fluxo_web(servidor):
    assert httpx.get(f"{servidor}/saude").json()["status"] == "ok"
    assert httpx.get(f"{servidor}/").status_code == 401
    assert httpx.get(f"{servidor}/", auth=("operador", "errada")).status_code == 401
    c = httpx.Client(base_url=servidor, auth=AUTH, timeout=30)
    assert "Coleta de posição" in c.get("/").text
    cfg = c.get("/api/configuracao").json()
    assert cfg["dias_uteis_atras"] == 5 and cfg["grupo_padrao"] == "Grupo A" and len(cfg["data_referencia"]) == 10

    assert c.post("/api/execucoes", json={"contas": ["70241XX"]}).status_code == 400
    assert c.post("/api/execucoes", json={"contas": "1234567"}).status_code == 400
    r = c.post("/api/execucoes", json={"contas": ["1234567", "9999999"], "data": "2026-11-30"})
    assert r.status_code == 202, r.text
    eid = r.json()["id"]
    assert c.post("/api/execucoes", json={"contas": ["1234567"]}).status_code == 409
    for _ in range(300):
        res = c.get(f"/api/execucoes/{eid}").json()
        if res["estado"] not in ("aguardando", "executando"):
            break
        time.sleep(0.2)
    assert res["estado"] == "concluida", res
    assert [x["estado"] for x in res["contas"]] == ["sucesso", "sem_dados"]
    assert "1234567" not in json.dumps(res)

    pdf = c.get(f"/api/execucoes/{eid}/arquivos/01_12345XX/posicao.pdf")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    html = c.get(f"/api/execucoes/{eid}/arquivos/01_12345XX/posicao.html")
    assert "SOMENTE A POSIÇÃO" in html.text and "default-src 'none'" in html.headers["content-security-policy"]
    assert c.get(f"/api/execucoes/{eid}/arquivos/../../config.json").status_code == 404
    assert c.get(f"/api/execucoes/{eid}/arquivos/01_12345XX/outro.txt").status_code == 404
    assert c.get("/api/execucoes/nao-e-um-id").status_code == 404

    z = zipfile.ZipFile(io.BytesIO(c.get(f"/api/execucoes/{eid}/zip").content))
    assert {"indice.html", "resumo.json", "01_12345XX/posicao.pdf", "01_12345XX/posicao.md", "02_99999XX/posicao.html"} <= set(z.namelist())
    assert [e["id"] for e in c.get("/api/execucoes").json()] == [eid]
