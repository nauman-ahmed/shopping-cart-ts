# One image for the whole shop: the NestJS API also serves the built React app.
#   docker build -t shopping-cart-ts .
#   docker compose up            (app + PostgreSQL, see docker-compose.yml)

# --- build: install everything, compile the API and bundle the frontend ---
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY apps/api apps/api
COPY apps/web apps/web
RUN npm run build -w @shop/web && npm run build -w @shop/api

# --- runtime: production dependencies of the API, the compiled code and the static files only ---
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST=/app/apps/web/dist \
    DB_SETUP=if-empty
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --omit=dev -w @shop/api && npm cache clean --force
COPY apps/api/db apps/api/db
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/web/dist apps/web/dist

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health" > /dev/null || exit 1
CMD ["node", "apps/api/dist/main.js"]
