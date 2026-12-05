from datetime import date
from decimal import Decimal

import pytest

from coleta_posicao.calendario import dias_uteis_atras, feriados_nacionais, ler_data, pascoa
from coleta_posicao.config import config_de_dict
from coleta_posicao.contas import ler_contas
from coleta_posicao.erros import ErroParametros
from coleta_posicao.mascara import mascarar_conta, remover_conta
from coleta_posicao.numeros import converter_numero
from coleta_posicao.paginas import markdown_posicao, preencher_modelo
from coleta_posicao.transformacao import ConfigRelatorio, LinhaBruta, TabelaBruta, chave_coluna, transformar


# ---------- calendário (D-5 dias úteis) ----------
@pytest.mark.parametrize("hoje,n,esperado", [
    (date(2026, 12, 5), 5, date(2026, 11, 30)),   # sábado -> 4, 3, 2, 1, 30
    (date(2026, 12, 7), 5, date(2026, 11, 30)),   # segunda -> mesma data
    (date(2026, 12, 5), 1, date(2026, 12, 4)),    # D-1 a partir de sábado = sexta
    (date(2026, 12, 7), 1, date(2026, 12, 4)),    # D-1 a partir de segunda = sexta
    (date(2026, 11, 23), 1, date(2026, 11, 19)),  # 20/11 (sexta) é feriado
    (date(2026, 12, 28), 1, date(2026, 12, 24)),  # 25/12 feriado
    (date(2026, 12, 5), 0, date(2026, 12, 5)),
])
def test_dias_uteis_atras(hoje, n, esperado):
    assert dias_uteis_atras(hoje, n) == esperado


def test_feriados_moveis_2026():
    assert pascoa(2026) == date(2026, 4, 5)
    f = feriados_nacionais(2026)
    assert {date(2026, 2, 16), date(2026, 2, 17), date(2026, 4, 3), date(2026, 6, 4)} <= f
    assert date(2023, 11, 20) not in feriados_nacionais(2023)


def test_feriado_extra():
    assert dias_uteis_atras(date(2026, 12, 2), 1, [date(2026, 12, 1)]) == date(2026, 11, 30)


def test_ler_data():
    assert ler_data("30/11/2026") == ler_data("2026-11-30") == date(2026, 11, 30)
    with pytest.raises(ValueError):
        ler_data("31/02/2026")


# ---------- contas ----------
def test_ler_contas():
    cs = ler_contas(["# comentário", "123.456-7", "", "7654321;Grupo B"], "Grupo A")
    assert [(c.indice, c.digitos, c.grupo, c.pasta) for c in cs] == [(1, "1234567", "Grupo A", "01_12345XX"),
                                                                     (2, "7654321", "Grupo B", "02_76543XX")]


@pytest.mark.parametrize("linhas", [[], ["# só comentário"], ["70241XX"], ["abc"], ["12"]])
def test_ler_contas_invalidas(linhas):
    with pytest.raises(ErroParametros):
        ler_contas(linhas)


# ---------- máscara e números ----------
@pytest.mark.parametrize("entrada,esperado", [
    ("1234567", "12345XX"), ("12345-6", "1234XX"), ("123", "1XX"), ("12", "XX"), ("", None), (None, None),
])
def test_mascarar_conta(entrada, esperado):
    assert mascarar_conta(entrada) == esperado


def test_remover_conta_em_texto():
    assert remover_conta("Carteira 1234567", "1234567") == "Carteira 12345XX"
    assert remover_conta("Conta 12345-67", "1234567") == "Conta 12345XX"
    assert remover_conta("11234567", "1234567") == "11234567"


@pytest.mark.parametrize("entrada,esperado", [
    ("R$ 1.234,56", Decimal("1234.56")), ("1.234.567", Decimal("1234567")), ("(R$ 1,50)", Decimal("-1.50")),
    ("-10,5%", Decimal("-10.5")), ("1.234,56-", Decimal("-1234.56")), ("0,00", Decimal("0.00")), ("-", None),
])
def test_converter_numero(entrada, esperado):
    assert converter_numero(entrada) == esperado


@pytest.mark.parametrize("entrada", ["abc", "1,2,3", "1.2.3", "R$"])
def test_converter_numero_invalido(entrada):
    with pytest.raises(ValueError):
        converter_numero(entrada)


# ---------- transformação ----------
def _rel(**kw):
    base = dict(tabelas="table", aguardar="table", secoes_fora_da_posicao=["rentabilidade", "evolu[cç][aã]o patrimonial"])
    base.update(kw)
    return ConfigRelatorio(**base)


def test_chave_coluna():
    assert chave_coluna("Preço Médio") == "preco_medio"
    assert chave_coluna("% Resultado") == "percentual_resultado"


def test_transformar_classes_corte_e_numeros():
    cab = ["Código", "Quantidade", "Valor", "Conta"]
    tabelas = [
        TabelaBruta("Posição", cab, [LinhaBruta(["AÇÕES"], True), LinhaBruta(["ABCD3", "100", "R$ 1.000,00", "1234567"]),
                                     LinhaBruta(["", "", "", ""]), LinhaBruta(["FII"], True),
                                     LinhaBruta(["IJKL11", "10", "R$ 5,00", "-"])]),
        TabelaBruta("Posição (continuação)", cab, [LinhaBruta(["XPTO", "1", "R$ 2,00", "0123"])]),
        TabelaBruta("Rentabilidade", ["Mês", "Carteira"], [LinhaBruta(["11/2026", "1,0%"])]),
        TabelaBruta("Resumo", cab, [LinhaBruta(["Evolução patrimonial"], True), LinhaBruta(["x", "1", "2", "3"])]),
    ]
    r = transformar(tabelas, _rel(), ["1234567"])
    assert r.secoes_excluidas == ["Rentabilidade", "Evolução patrimonial"]
    assert [l["classe_ativo"] for l in r.textos] == ["AÇÕES", "FII", "FII"]  # mesma tabela continua a classe
    assert r.numericas == ["quantidade", "valor"]                          # 'conta' tem "-"/"0123": fica texto
    assert r.linhas[0]["quantidade"] == Decimal("100") and r.linhas[0]["valor"] == Decimal("1000.00")
    assert r.textos[0]["conta"] == "12345XX"
    assert r.rotulos["valor"] == "Valor"


def test_transformar_coluna_numerica_explicita_com_valor_invalido():
    t = [TabelaBruta(None, ["A", "B"], [LinhaBruta(["x", "abc"]), LinhaBruta(["y", "1,0"])])]
    r = transformar(t, _rel(colunas_numericas=["b"]), [])
    assert r.valores_invalidos == 1 and r.linhas[0]["b"] is None and r.linhas[1]["b"] == Decimal("1.0")


def test_markdown_escapa_barra_vertical():
    t = [TabelaBruta("P", ["Nome"], [LinhaBruta(["A|B"])])]
    md = markdown_posicao("12345XX", "30/11/2026", "agora", transformar(t, _rel(), []), False)
    assert "| A\\|B |" in md and "## P" in md


def test_preencher_modelo_nao_reinterpreta_conteudo():
    assert preencher_modelo("{{A}}-{{B}}", {"A": "{{B}}", "B": "x"}) == "{{B}}-x"


# ---------- configuração ----------
def _cfg(**extra):
    base = {"url_login": "https://portal.exemplo.com.br/login",
            "seletores_login": {"usuario": "#u", "senha": "#s", "entrar": "#e", "login_ok": "#ok"},
            "formulario": [{"acao": "clicar", "seletor": "#gerar"}],
            "relatorio": {"tabelas": "table"}}
    base.update(extra)
    return base


def test_config_valida_com_padroes():
    c = config_de_dict(_cfg())
    assert (c.tempo_limite_ms, c.dias_uteis_atras, c.relatorio.aguardar) == (30000, 5, "table")


@pytest.mark.parametrize("extra", [
    {"senha": "x"}, {"contas": ["1"]}, {"url_login": "http://portal.exemplo.com.br"}, {"tempo_limite_ms": 10},
    {"formulario": [{"acao": "apagar", "seletor": "#x"}]}, {"formulario": [{"acao": "preencher", "seletor": "#x"}]},
    {"calendario": {"feriados_extras": ["01/12/2026"]}}, {"baixar_pdf": [{"acao": "clicar", "seletor": "#s"}]},
    {"relatorio": {"tabelas": "t", "secoes_fora_da_posicao": ["("]}},
])
def test_config_invalida(extra):
    with pytest.raises(ErroParametros):
        config_de_dict(_cfg(**extra))
