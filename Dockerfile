FROM node:26-bookworm-slim AS paquetes
WORKDIR /app
# Prisma necesita openssl para migrar
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json tsconfig.base.json ./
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
RUN npm run generate -w api
COPY --from=web /app/web/dist web/dist
USER node
EXPOSE 3000
# El API y shared corren como código fuente con tsx (ADR-01)
# Migra la base, carga los datos de ejemplo si está vacía y sirve; exec deja a node recibir las señales
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy --config api/prisma.config.ts && node --import tsx api/prisma/seed.ts && exec node --import tsx api/src/main.ts"]
