from decimal import Decimal

import pytest

from coleta_posicao.config import config_de_dict
from coleta_posicao.erros import ErroParametros
from coleta_posicao.mascara import mascarar_conta, remover_conta
from coleta_posicao.numeros import converter_numero
from coleta_posicao.transformacao import ConfigRelatorio, TabelaBruta, data_iso, transformar


@pytest.mark.parametrize("entrada,esperado", [
    ("1234567", "12345XX"), ("12345-6", "1234XX"), (" 98.765-4 ", "9876XX"),
    ("123", "1XX"), ("12", "XX"), ("", None), (None, None), ("abc", None),
])
def test_mascarar_conta(entrada, esperado):
    assert mascarar_conta(entrada) == esperado


def test_remover_conta_em_texto():
    assert remover_conta("Conta 1234567 ativa", "1234567") == "Conta 12345XX ativa"
    assert remover_conta("Conta 12345-67", "1234567") == "Conta 12345XX"
    assert remover_conta("11234567", "1234567") == "11234567"  # não mascara número maior


@pytest.mark.parametrize("entrada,esperado", [
    ("R$ 1.234,56", Decimal("1234.56")), ("1.234.567", Decimal("1234567")), ("1,234.56", Decimal("1234.56")),
    ("(R$ 1,50)", Decimal("-1.50")), ("-10,5%", Decimal("-10.5")), ("1.234,56-", Decimal("-1234.56")),
    ("12.5", Decimal("12.5")), ("0,00", Decimal("0.00")), ("-", None), ("", None), (None, None),
])
def test_converter_numero(entrada, esperado):
    assert converter_numero(entrada) == esperado


@pytest.mark.parametrize("entrada", ["abc", "1,2,3", "1.2.3", "R$"])
def test_converter_numero_invalido(entrada):
    with pytest.raises(ValueError):
        converter_numero(entrada)


def test_data_iso():
    assert data_iso("Posição em 28/11/2026") == "2026-11-28"
    assert data_iso("2026-11-28") == "2026-11-28"
    assert data_iso(None) is None


def test_transformar_mapeia_converte_e_mascara():
    rel = ConfigRelatorio(tabelas="table", colunas={"Ativo": "ativo", "Valor bruto": "valor_bruto"},
                          colunas_numericas=["valor_bruto"])
    tabs = [TabelaBruta("RF", ["Ativo", "Valor  bruto", "Preço Médio", "Ativo"],
                        [["CDB X", "R$ 10,00", "1", "dup"], ["", "", "", ""], ["Conta 1234567", "abc", "2", ""]])]
    r = transformar(tabs, rel, "1234567")
    assert r.colunas == ["secao", "ativo", "valor_bruto", "preco_medio", "ativo_2"]
    assert r.linhas[0] == {"secao": "RF", "ativo": "CDB X", "valor_bruto": Decimal("10.00"), "preco_medio": "1", "ativo_2": "dup"}
    assert len(r.linhas) == 2
    assert r.linhas[1]["ativo"] == "Conta 12345XX" and r.linhas[1]["valor_bruto"] is None
    assert r.valores_invalidos == 1


def _cfg(**extra):
    base = {"url_login": "https://portal.exemplo.com.br/login",
            "seletores_login": {"usuario": "#u", "senha": "#s", "entrar": "#e", "login_ok": "#ok"},
            "relatorio": {"tabelas": "table"}}
    base.update(extra)
    return base


def test_config_valida():
    assert config_de_dict(_cfg()).tempo_limite_ms == 30000


@pytest.mark.parametrize("extra", [
    {"senha": "x"}, {"url_login": "http://portal.exemplo.com.br"}, {"tempo_limite_ms": 10},
    {"passos_ate_relatorio": [{"acao": "apagar", "seletor": "#x"}]},
])
def test_config_invalida(extra):
    with pytest.raises(ErroParametros):
        config_de_dict(_cfg(**extra))
