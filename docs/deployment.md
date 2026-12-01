# LeadFinder — Production Deployment & Operations Guide

## Architecture Topology

- **Frontend (`apps/web`)**: Deployed on **Vercel** (`apps/web/vercel.json`) serving static SPA assets with strict security headers.
- **Backend API (`apps/api`)**: Deployed on a **Linux VPS** via `docker-compose.prod.yml` behind an HTTPS reverse proxy (Nginx / Caddy).
- **Background Workers (`apps/worker`)**: Deployed alongside the API via `docker-compose.prod.yml` connected to Redis 7 (AOF persistence enabled) and PostgreSQL 16.
- **Database (`PostgreSQL 16`) & Queue (`Redis 7`)**: Isolated inside the private `leadfinder_internal` Docker network (never exposed directly to the public internet).

---

## 1. VPS Backend & Worker Deployment

### Prerequisites
- Ubuntu 22.04+ / Debian 12+ VPS with Docker Engine & Docker Compose v2
- Domain pointed to the VPS (e.g., `api.leadfinder.leadfinder.app`)

### Step 1: Clone & Configure Production `.env`
```bash
git clone <your-repo-url> /opt/leadfinder
cd /opt/leadfinder
cp .env.example .env
```

Generate strong cryptographic secrets (32+ chars each):
```bash
openssl rand -hex 32 # Use for JWT_SECRET
openssl rand -hex 32 # Use for JWT_REFRESH_SECRET
openssl rand -hex 32 # Use for ENCRYPTION_KEY
openssl rand -hex 24 # Use for POSTGRES_PASSWORD and REDIS_PASSWORD
```

Set `NODE_ENV=production`, `APP_URL=https://leadfinder.leadfinder.app`, `API_URL=https://api.leadfinder.leadfinder.app`, and configure:
- `DATABASE_URL=postgresql://leadfinder:<POSTGRES_PASSWORD>@postgres:5432/leadfinder_prod?schema=public`
- `GOOGLE_PLACES_API_KEY=...`
- `OPENAI_API_KEY=...`
- `GMAIL_CLIENT_ID=...` & `GMAIL_CLIENT_SECRET=...` & `GMAIL_REDIRECT_URI=https://api.leadfinder.leadfinder.app/api/v1/email/oauth/google/callback`

> Note: `apps/api/src/index.ts` automatically runs `validateProductionEnv()` at startup and refuses to boot if default development secrets remain in `NODE_ENV=production`.

### Step 2: Launch Production Containers & Run Migrations
```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml exec api npx prisma migrate deploy --schema=packages/database/prisma/schema.prisma
```

### Step 3: Verify Health Probes
```bash
curl -f http://127.0.0.1:4000/api/v1/health/live
curl -f http://127.0.0.1:4000/api/v1/health/ready
```

### Step 4: Reverse Proxy (Nginx + Certbot TLS)
Proxy `https://api.leadfinder.leadfinder.app` to `http://127.0.0.1:4000` with `X-Forwarded-For` and `X-Forwarded-Proto` headers (`app.set('trust proxy', 1)` is already enabled in Express).

---

## 2. Vercel Frontend Deployment (`apps/web`)

1. Import repository in Vercel and set **Root Directory** to `apps/web`.
2. `apps/web/vercel.json` automatically configures:
   - Monorepo build (`@leadfinder/shared` + `@leadfinder/web`)
   - SPA fallback rewrites
   - Strict HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`)
3. Add a rewrite or configure API base URL in Vercel to forward `/api/v1/*` to `https://api.leadfinder.leadfinder.app/api/v1/*`.

---

## 3. Automated Database Backups & Restore

### Linux VPS Daily Cron Backup
```bash
chmod +x /opt/leadfinder/scripts/backup-db.sh /opt/leadfinder/scripts/restore-db.sh
# Add to crontab (daily at 2:00 AM, 14-day retention + SHA-256 checksums):
# 0 2 * * * /opt/leadfinder/scripts/backup-db.sh >> /var/log/leadfinder-backup.log 2>&1
```

### Verified Restore
```bash
/opt/leadfinder/scripts/restore-db.sh /opt/leadfinder/backups/leadfinder_YYYYMMDD_HHMMSS.sql.gz
```

### Windows Local Backup
```powershell
$env:DATABASE_URL = "postgresql://leadfinder:leadfinder_secret@localhost:5432/leadfinder_dev"
.\scripts\backup-db.ps1
```

---

## 4. Monitoring Recommendations

- **Uptime Probes**: Poll `GET /api/v1/health/ready` every 60s (alerts on `503` if PostgreSQL disconnects).
- **Container Health**: Docker `HEALTHCHECK` probes `GET /api/v1/health/live` every 30s.
- **Request Tracing**: Every response emits `X-Request-Id` for log correlation across Nginx and Express.
- **Worker Dead Letters**: Failed BullMQ jobs that exhaust retries write `WORKER_DEAD_LETTER` entries into `AuditLog`.
