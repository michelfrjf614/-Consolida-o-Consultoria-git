# syntax=docker/dockerfile:1
# Imagem única usada no VPS (docker compose), no Render, no Railway, no Fly.io ou no Azure.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY migrations ./migrations
COPY public ./public
# A página HTML NÃO entra na imagem (tem dados de clientes). Ela é enviada pela tela /admin
# ou montada em /app/app-html/app.html (veja docker-compose.yml).
RUN mkdir -p app-html && chown node:node app-html
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
CMD ["node", "dist/main.js"]
