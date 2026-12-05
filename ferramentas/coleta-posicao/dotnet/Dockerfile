# Etapa 1: compilação
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY src/ColetaPosicao/ColetaPosicao.csproj src/ColetaPosicao/
RUN dotnet restore src/ColetaPosicao/ColetaPosicao.csproj
COPY src/ src/
RUN dotnet publish src/ColetaPosicao -c Release -o /app --no-restore

# Etapa 2: execução — runtime .NET + Chromium do Playwright com dependências do sistema
FROM mcr.microsoft.com/dotnet/runtime:10.0
WORKDIR /app
COPY --from=build /app .
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright COLETA_CONFIG=/config/config.json COLETA_SAIDA=/saida
RUN dotnet ColetaPosicao.dll instalar-navegador --with-deps \
    && useradd --create-home coleta && mkdir -p /saida && chown coleta /saida
USER coleta
ENTRYPOINT ["dotnet", "ColetaPosicao.dll"]
