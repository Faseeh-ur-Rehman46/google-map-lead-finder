# Multi-stage Production Dockerfile for Novity LeadFinder BullMQ Worker
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY packages/config/package.json ./packages/config/
COPY packages/shared/package.json ./packages/shared/
COPY packages/database/package.json ./packages/database/
COPY apps/worker/package.json ./apps/worker/

RUN npm ci

COPY packages ./packages
COPY apps/worker ./apps/worker

RUN npm --workspace=@leadfinder/config run build \
 && npm --workspace=@leadfinder/shared run build \
 && npm --workspace=@leadfinder/database run generate \
 && npm --workspace=@leadfinder/database run build \
 && npm --workspace=@leadfinder/worker run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/worker/package.json ./apps/worker/package.json
COPY --from=builder /app/apps/worker/dist ./apps/worker/dist

USER appuser
CMD ["node", "apps/worker/dist/index.js"]
