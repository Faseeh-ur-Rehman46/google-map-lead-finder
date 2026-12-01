# Multi-stage Production Dockerfile for Novity LeadFinder API
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/database/package.json ./packages/database/
COPY apps/api/package.json ./apps/api/

RUN npm ci

COPY packages ./packages
COPY apps/api ./apps/api

RUN npm --workspace=@leadfinder/config run build \
 && npm --workspace=@leadfinder/shared run build \
 && npm --workspace=@leadfinder/database run generate \
 && npm --workspace=@leadfinder/database run build \
 && npm --workspace=@leadfinder/api run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/dist ./apps/api/dist

USER appuser
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/v1/health/live || exit 1

CMD ["node", "apps/api/dist/index.js"]
