FROM node:26-bookworm-slim AS paquetes
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY api/package.json api/
COPY web/package.json web/

# Todo lo necesario para construir la web
FROM paquetes AS web
RUN npm ci
COPY . .
RUN npm run build -w web

# Solo lo necesario para correr
FROM paquetes
ENV NODE_ENV=production
RUN npm ci --omit=dev -w api -w shared && npm cache clean --force
COPY shared shared
COPY api api
COPY --from=web /app/web/dist web/dist
USER node
EXPOSE 3000
# El API y shared corren como código fuente con tsx (ADR-01)
CMD ["node", "--import", "tsx", "api/src/main.ts"]
