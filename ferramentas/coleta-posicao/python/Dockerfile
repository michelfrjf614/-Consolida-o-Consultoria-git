# Imagem com Chromium e dependências do Playwright já instalados (versão igual à do requirements.txt).
FROM mcr.microsoft.com/playwright/python:v1.58.0-noble
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY coleta_posicao ./coleta_posicao
ENV COLETA_CONFIG=/config/config.json COLETA_SAIDA=/saida PYTHONUNBUFFERED=1
USER pwuser
ENTRYPOINT ["python", "-m", "coleta_posicao"]
