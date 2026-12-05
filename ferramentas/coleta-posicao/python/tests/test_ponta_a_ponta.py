"""Lote real (Chromium + Playwright) contra o portal fictício: menu, formulário, paginação, PDF, HTML e Markdown."""
import json
import subprocess
import sys

from conftest import PYTHON

PROIBIDOS = ("1234567", "7654321", "senha-teste", "usuario-teste")


def _rodar(config, tmp_path, ambiente, usuario, senha, *extra, entrada=None):
    env = {**ambiente, "PORTAL_USUARIO": usuario, "PORTAL_SENHA": senha}
    return subprocess.run([sys.executable, "-m", "coleta_posicao", "--config", str(config), "--saida", str(tmp_path / "saida"),
                           *extra], cwd=PYTHON, env=env, capture_output=True, text=True, timeout=180, input=entrada)


def test_lote_completo(config, tmp_path, ambiente):
    r = _rodar(config, tmp_path, ambiente, "usuario-teste", "senha-teste",
               "--contas", "1234567,765.432-1;Grupo B,9999999", "--data", "30/11/2026")
    assert r.returncode == 0, r.stderr
    pasta = next((tmp_path / "saida").iterdir())
    assert pasta.name.startswith("2026-11-30_")
    resumo = json.loads((pasta / "resumo.json").read_text(encoding="utf-8"))
    assert resumo["estado"] == "concluida" and resumo["data_referencia"] == "2026-11-30"
    assert [(c["conta"], c["estado"], c["linhas"]) for c in resumo["contas"]] == [
        ("12345XX", "sucesso", 4), ("76543XX", "sucesso", 4), ("99999XX", "sem_dados", 0)]

    conta1 = pasta / "01_12345XX"
    assert (conta1 / "posicao.pdf").read_bytes().startswith(b"%PDF")
    html = (conta1 / "posicao.html").read_text(encoding="utf-8")
    completa, posicao = html.split('<div class="corte">')
    assert completa.count('class="pagina"') == 2 and "data:image/png;base64," in completa
    assert "Rentabilidade" in completa and "30/11/2026" in completa       # cópia fiel, inclusive a data usada no filtro
    assert "Moeda: Real" in completa and "Segredo: Sim" in completa and "Grupo: Grupo A" in completa
    assert "<h3 class=\"classe\">AÇÕES</h3>" in posicao and "RENDA FIXA" in posicao
    assert "Evolução Patrimonial</h3>" not in posicao and "Seções retiradas desta visão: Rentabilidade; Evolução Patrimonial" in posicao

    md = (conta1 / "posicao.md").read_text(encoding="utf-8")
    assert "## FUNDOS IMOBILIÁRIOS" in md and "| IJKL11 | FUNDO IMOBILIÁRIO EXEMPLO | 10 |" in md and "| 11/2026 |" not in md and "CDI" not in md
    doc = json.loads((conta1 / "posicao.json").read_text(encoding="utf-8"))
    assert doc["linhas"][0]["classe_ativo"] == "AÇÕES" and doc["linhas"][0]["quantidade"] == 6700
    assert doc["linhas"][1]["resultado"] == -100.0 and doc["linhas"][1]["percentual_resultado"] == -10.0
    assert "Grupo: Grupo B" in (pasta / "02_76543XX" / "posicao.html").read_text(encoding="utf-8")
    assert not (pasta / "03_99999XX" / "posicao.pdf").exists()

    gerados = r.stdout + r.stderr + md + json.dumps(doc) + (pasta / "resumo.json").read_text() + (pasta / "indice.html").read_text()
    for proibido in PROIBIDOS:
        assert proibido not in gerados
    eventos = [json.loads(l)["evento"] for l in r.stderr.splitlines()]
    assert eventos.count("conta.concluida") == 3 and eventos[-1] == "lote.concluido"


def test_senha_errada_nao_coleta_e_retorna_3(config, tmp_path, ambiente):
    r = _rodar(config, tmp_path, ambiente, "usuario-teste", "errada", "--contas", "1234567")
    assert r.returncode == 3
    resumo = json.loads(next((tmp_path / "saida").iterdir()).joinpath("resumo.json").read_text(encoding="utf-8"))
    assert resumo["estado"] == "falha" and resumo["contas"][0]["estado"] == "erro"
    assert "errada" not in r.stderr


def test_mfa_e_senha_pela_entrada_padrao(config, tmp_path, ambiente):
    env = {**ambiente}
    r = subprocess.run([sys.executable, "-m", "coleta_posicao", "--config", str(config), "--saida", str(tmp_path / "s"),
                        "--usuario", "usuario-mfa", "--senha-stdin", "--codigo-mfa", "123456", "--contas", "1234567",
                        "--data", "2026-11-30"], cwd=PYTHON, env=env, input="senha-teste\n", capture_output=True, text=True,
                       timeout=180)
    assert r.returncode == 0, r.stderr


def test_conta_de_exemplo_e_config_ausente(config, tmp_path, ambiente):
    assert _rodar(config, tmp_path, ambiente, "u", "s", "--contas", "70241XX").returncode == 2
    assert _rodar(tmp_path / "nao-existe.json", tmp_path, ambiente, "u", "s", "--contas", "1234567").returncode == 2
