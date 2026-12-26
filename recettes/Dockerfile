FROM node:24.24.0-alpine3.24 AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM node:24.24.0-alpine3.24 AS serveur
WORKDIR /serveur
COPY server/package.json server/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY server/ ./
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24.24.0-alpine3.24
ARG BUILD_VERSION=dev
ENV NODE_ENV=production DOSSIER_DONNEES=/data DOSSIER_WEB=/app/web VERSION_APP=${BUILD_VERSION}
WORKDIR /app
COPY --from=serveur /serveur/package.json ./
COPY --from=serveur /serveur/node_modules ./node_modules
COPY --from=serveur /serveur/dist ./dist
COPY --from=web /web/dist/web/browser ./web
EXPOSE 8099
CMD ["node", "dist/main.js"]
