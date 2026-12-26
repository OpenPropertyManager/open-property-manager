# The build makes plain JavaScript, so one build serves every kind of processor.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN BUILD_STANDALONE=1 npm run build && npm run setup:bundle && npm run licenses -- --write

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 SCHEMA_FILE=/app/schema.sql
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/LICENSE /app/THIRD_PARTY_NOTICES.txt ./
COPY --from=build --chown=node:node /app/.next/setup.cjs ./setup.cjs
COPY --from=build --chown=node:node /app/src/server/db/schema.sql ./schema.sql
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1
# With a database, update the tables before starting.
CMD ["sh", "-c", "if [ -n \"$DATABASE_URL\" ]; then node setup.cjs; fi && exec node server.js"]
