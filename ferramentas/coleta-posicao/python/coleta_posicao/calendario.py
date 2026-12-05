"""Dias úteis: fins de semana e feriados nacionais (calendário do mercado financeiro) + feriados extras."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Iterable


def pascoa(ano: int) -> date:
    """Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano)."""
    a, b, c = ano % 19, ano // 100, ano % 100
    d, e = b // 4, b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    mes = (h + l - 7 * m + 114) // 31
    dia = ((h + l - 7 * m + 114) % 31) + 1
    return date(ano, mes, dia)


def feriados_nacionais(ano: int) -> set[date]:
    p = pascoa(ano)
    fixos = [(1, 1), (4, 21), (5, 1), (9, 7), (10, 12), (11, 2), (11, 15), (12, 25)]
    if ano >= 2024:
        fixos.append((11, 20))  # Dia Nacional de Zumbi e da Consciência Negra (Lei 14.759/2023)
    moveis = [p - timedelta(days=48), p - timedelta(days=47), p - timedelta(days=2), p + timedelta(days=60)]
    return {date(ano, m, d) for m, d in fixos} | set(moveis)  # carnaval (2ª e 3ª), sexta santa, Corpus Christi


def eh_dia_util(d: date, extras: Iterable[date] = ()) -> bool:
    return d.weekday() < 5 and d not in feriados_nacionais(d.year) and d not in set(extras)


def dias_uteis_atras(hoje: date, n: int, extras: Iterable[date] = ()) -> date:
    """Volta n dias úteis a partir de hoje (hoje não conta). Ex.: sáb 05/12/2026, n=5 -> seg 30/11/2026."""
    extras = set(extras)
    d, contados = hoje, 0
    while contados < n:
        d -= timedelta(days=1)
        if eh_dia_util(d, extras):
            contados += 1
    return d


def ler_data(texto: str) -> date:
    """Aceita AAAA-MM-DD ou DD/MM/AAAA."""
    t = texto.strip()
    try:
        if "/" in t:
            return datetime.strptime(t, "%d/%m/%Y").date()
        return date.fromisoformat(t)
    except ValueError as exc:
        raise ValueError(f"data inválida: {texto!r} (use AAAA-MM-DD ou DD/MM/AAAA)") from exc


def data_referencia(hoje: date, dias_uteis: int, extras: Iterable[date] = ()) -> date:
    return dias_uteis_atras(hoje, dias_uteis, extras)
