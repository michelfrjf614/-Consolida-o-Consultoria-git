# syntax=docker/dockerfile:1
# Imagem única: portal React + API .NET 10. Roda no VPS (docker compose), no Azure App Service
# ou no Azure Container Apps.

# 1) Portal React
FROM node:22-alpine AS front
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npx tsc -b && npx vite build --outDir /out/wwwroot --emptyOutDir

# 2) API .NET
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS back
WORKDIR /src
COPY backend/ ./
RUN dotnet publish src/Consolidacao.Api -c Release -o /out/app

# 3) Imagem final (só o runtime)
FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=back /out/app ./
COPY --from=front /out/wwwroot ./wwwroot
ENV ASPNETCORE_ENVIRONMENT=Production ASPNETCORE_HTTP_PORTS=8080
# A página HTML NÃO entra na imagem (tem dados de clientes): é enviada pelo portal
# ou montada em /app/app-html/app.html (veja docker-compose.yml).
USER app
EXPOSE 8080
ENTRYPOINT ["dotnet", "Consolidacao.Api.dll"]
