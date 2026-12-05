# Build a partir da pasta ferramentas/coleta-posicao:  docker build -f dotnet/Dockerfile -t coleta-posicao-net .
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY dotnet/src/ColetaPosicao/ColetaPosicao.csproj dotnet/src/ColetaPosicao/
RUN dotnet restore dotnet/src/ColetaPosicao/ColetaPosicao.csproj
COPY dotnet/src/ dotnet/src/
COPY recursos/ recursos/
COPY web/ web/
RUN dotnet publish dotnet/src/ColetaPosicao -c Release -o /app --no-restore

# Execução: ASP.NET Core + Chromium do Playwright com dependências do sistema
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=build /app .
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright COLETA_CONFIG=/config/config.json COLETA_SAIDA=/saida \
    COLETA_HOST=0.0.0.0 PORT=8080
RUN dotnet ColetaPosicao.dll instalar-navegador --with-deps \
    && useradd --create-home coleta && mkdir -p /saida && chown coleta /saida
USER coleta
EXPOSE 8080
ENTRYPOINT ["dotnet", "ColetaPosicao.dll"]
CMD ["servidor"]
