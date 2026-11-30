# ---- build: install everything, generate Prisma client, build Next.js ----
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 DATABASE_URL="file:/tmp/build.db"
RUN npx prisma generate && npm run build

# ---- run: production deps only ----
FROM node:22-bookworm-slim AS run
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 \
    DATABASE_URL="file:/app/data/caravan.db"
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY prisma ./prisma
RUN npx prisma generate
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY next.config.ts ./
# The SQLite database lives in /app/data — mount a volume there.
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 3000
# Apply any new migrations, then start.
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
