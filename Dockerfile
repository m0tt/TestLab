
# --- Build: install every dependency, compile TypeScript, then drop the dev dependencies ---
FROM node:24-slim AS build
WORKDIR /app
# Toolchain for better-sqlite3, used only if no prebuilt binary matches this platform.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY server ./server
RUN npm run build && npm prune --omit=dev

# --- Runtime: compiled server, production dependencies, static frontend and the API spec ---
FROM node:24-slim
ENV PORT=3000 \
    DB_FILE=data/testlab.db
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# The spec is read from server/openapi.yaml at start-up; it is not part of the build output.
COPY server/openapi.yaml ./server/openapi.yaml
COPY public ./public
# The SQLite file and uploads live in /app/data (a volume in docker-compose.yml).
RUN mkdir -p data && chown node:node data
USER node
EXPOSE 3000
VOLUME ["/app/data"]
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/index.js"]
