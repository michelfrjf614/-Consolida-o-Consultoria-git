"""Erros com código de saída próprio, para o agendador/orquestrador saber o que aconteceu."""


class ErroColeta(Exception):
    codigo_saida = 1
    tipo = "erro_inesperado"


class ErroParametros(ErroColeta):
    codigo_saida = 2
    tipo = "parametros_invalidos"


class ErroAutenticacao(ErroColeta):
    codigo_saida = 3
    tipo = "autenticacao"


class ErroExtracao(ErroColeta):
    codigo_saida = 4
    tipo = "extracao"


class ErroNavegacao(ErroColeta):
    codigo_saida = 5
    tipo = "navegacao_indisponivel"
