# Build a partir da pasta ferramentas/coleta-posicao:  docker build -f python/Dockerfile -t coleta-posicao-py .
# Imagem com Chromium e dependências do Playwright (mesma versão do requirements.txt).
FROM mcr.microsoft.com/playwright/python:v1.58.0-noble
WORKDIR /app
COPY python/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY python/coleta_posicao ./coleta_posicao
COPY recursos ./recursos
COPY web ./web
ENV COLETA_CONFIG=/config/config.json COLETA_SAIDA=/saida COLETA_HOST=0.0.0.0 PORT=8080 PYTHONUNBUFFERED=1
RUN mkdir -p /saida && chown pwuser /saida
USER pwuser
EXPOSE 8080
HEALTHCHECK CMD python -c "import urllib.request,os;urllib.request.urlopen(f'http://127.0.0.1:{os.environ[\"PORT\"]}/saude')"
ENTRYPOINT ["python", "-m", "coleta_posicao"]
CMD ["servidor"]
