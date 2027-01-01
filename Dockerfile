# Multi-stage production image for @bhojora/server (non-root, zero secrets)
FROM node:22.21.0-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY client/shared/package.json client/shared/package.json
COPY client/customer-web/package.json client/customer-web/package.json
COPY client/restaurant-web/package.json client/restaurant-web/package.json
COPY client/admin-web/package.json client/admin-web/package.json
COPY client/delivery-mobile/package.json client/delivery-mobile/package.json
COPY server/package.json server/package.json

RUN npm ci --include=dev --ignore-scripts

COPY client/shared client/shared
COPY server server

RUN npm run build --workspace=@bhojora/shared && npm run build --workspace=@bhojora/server

FROM node:22.21.0-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    PORT=10000

COPY package.json package-lock.json ./
COPY client/shared/package.json client/shared/package.json
COPY client/customer-web/package.json client/customer-web/package.json
COPY client/restaurant-web/package.json client/restaurant-web/package.json
COPY client/admin-web/package.json client/admin-web/package.json
COPY client/delivery-mobile/package.json client/delivery-mobile/package.json
COPY server/package.json server/package.json

RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY --from=builder --chown=node:node /app/client/shared/dist client/shared/dist
COPY --from=builder --chown=node:node /app/server/dist server/dist

USER node
EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||10000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/dist/index.js"]
