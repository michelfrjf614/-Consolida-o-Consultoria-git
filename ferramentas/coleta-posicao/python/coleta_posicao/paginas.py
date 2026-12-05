"""Página HTML por conta (visão completa + corte + somente posição) e Markdown da posição."""
from __future__ import annotations

import base64
import re
from html import escape
from typing import Any

from . import recursos
from .transformacao import ResultadoTransformacao

ROTULO_ESTADO = {"sucesso": "Sucesso", "sem_dados": "Sem dados", "erro": "Erro", "pendente": "Pendente",
                 "executando": "Executando", "concluida": "Concluída", "concluida_com_erros": "Concluída com erros",
                 "falha": "Falha", "aguardando": "Aguardando"}


def preencher_modelo(modelo: str, valores: dict[str, str]) -> str:
    """Substituição em uma passada: o conteúdo inserido nunca é reinterpretado."""
    return re.sub(r"\{\{([A-Z_]+)\}\}", lambda m: valores.get(m.group(1), m.group(0)), modelo)


def agrupar(res: ResultadoTransformacao) -> list[tuple[str, list[dict[str, Any]]]]:
    grupos: dict[str, list[dict[str, Any]]] = {}
    for linha in res.textos:
        grupos.setdefault(linha.get("classe_ativo") or "Sem classe", []).append(linha)
    return list(grupos.items())


def _md(v: Any) -> str:
    return re.sub(r"\s+", " ", str(v if v is not None else "")).replace("|", "\\|").strip()


def markdown_posicao(conta: str, data_br: str, coletado_em: str, res: ResultadoTransformacao, sem_dados: bool) -> str:
    linhas = [f"# Posição da conta {conta}", "", f"- Data de referência: {data_br}", f"- Coletado em: {coletado_em}"]
    if res.secoes_excluidas:
        linhas.append(f"- Seções retiradas (fora da posição): {'; '.join(res.secoes_excluidas)}")
    if sem_dados:
        linhas += ["", "_O portal não retornou registros para esta conta nesta data._"]
    for classe, itens in agrupar(res):
        linhas += ["", f"## {_md(classe)}", "",
                   "| " + " | ".join(_md(res.rotulos.get(c, c)) for c in res.colunas) + " |",
                   "| " + " | ".join("---:" if c in res.numericas else "---" for c in res.colunas) + " |"]
        linhas += ["| " + " | ".join(_md(i.get(c)) for c in res.colunas) + " |" for i in itens]
    return "\n".join(linhas) + "\n"


def html_posicao(res: ResultadoTransformacao, sem_dados: bool) -> str:
    if sem_dados or not res.textos:
        return '<p class="nota">O portal não retornou registros de posição para esta conta nesta data.</p>'
    partes = []
    cab = "".join(f"<th>{escape(res.rotulos.get(c, c))}</th>" for c in res.colunas)
    for classe, itens in agrupar(res):
        corpo = "".join("<tr>" + "".join(f"<td>{escape(str(i.get(c) or ''))}</td>" for c in res.colunas) + "</tr>"
                        for i in itens)
        partes.append(f'<h3 class="classe">{escape(classe)}</h3>\n<table class="dados"><thead><tr>{cab}</tr></thead>'
                      f"<tbody>{corpo}</tbody></table>")
    return "\n".join(partes)


def html_paginas(paginas: list[Any]) -> str:
    if not paginas:
        return '<p class="nota">Nenhuma página capturada.</p>'
    partes = []
    for n, p in enumerate(paginas, 1):
        png = base64.b64encode(p.png).decode()
        partes.append(
            f'<article class="pagina"><h3>Página {n} de {len(paginas)}</h3>'
            f'<figure><img alt="Captura da página {n}" src="data:image/png;base64,{png}"></figure>'
            f'<details><summary>HTML copiado da página {n}</summary>'
            f'<iframe class="copia" sandbox title="Cópia da página {n}" srcdoc="{escape(p.html, quote=True)}"></iframe>'
            f"</details></article>")
    return "\n".join(partes)


def pagina_conta(conta: str, data_br: str, coletado_em: str, estado: str, tem_pdf: bool,
                 paginas: list[Any], res: ResultadoTransformacao, sem_dados: bool) -> str:
    md = markdown_posicao(conta, data_br, coletado_em, res, sem_dados)
    return preencher_modelo(recursos.texto("recursos/modelo_conta.html"), {
        "TITULO": escape(f"Posição — conta {conta} — {data_br}"),
        "CONTA": escape(conta),
        "DATA": escape(data_br),
        "GERADO_EM": escape(coletado_em),
        "ESTADO": escape(ROTULO_ESTADO.get(estado, estado)),
        "LINK_PDF": '<a href="posicao.pdf">posicao.pdf</a>' if tem_pdf else "não gerado",
        "PAGINAS": html_paginas(paginas),
        "SECOES_EXCLUIDAS": escape("; ".join(res.secoes_excluidas)) or "nenhuma",
        "POSICAO": html_posicao(res, sem_dados),
        "MARKDOWN": escape(md),
    })


def pagina_indice(resumo: dict[str, Any]) -> str:
    linhas = []
    for c in resumo["contas"]:
        links = " · ".join(f'<a href="{escape(c["pasta"])}/{escape(a)}">{escape(a.rsplit(".", 1)[-1].upper())}</a>'
                           for a in c.get("arquivos") or [])
        linhas.append(f'    <tr><td>{c["indice"]}</td><td>{escape(c["conta"])}</td>'
                      f'<td>{escape(ROTULO_ESTADO.get(c["estado"], c["estado"]))}</td><td>{c.get("linhas") or ""}</td>'
                      f'<td>{links}</td><td>{escape(c.get("erro") or "")}</td></tr>')
    data = resumo.get("data_referencia") or ""
    data_br = "/".join(reversed(data.split("-"))) if data else ""
    return preencher_modelo(recursos.texto("recursos/modelo_indice.html"), {
        "DATA": escape(data_br), "ID": escape(resumo["id"]),
        "ESTADO": escape(ROTULO_ESTADO.get(resumo["estado"], resumo["estado"])), "LINHAS": "\n".join(linhas)})
