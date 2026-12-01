# LeadFinder

> **AI-Powered Business Discovery, Independent Website Verification, Deterministic Lead Scoring & Human-Approved Outreach CRM for LeadFinder**

LeadFinder is a full-stack, multi-tenant TypeScript SaaS platform built across 8 verified development phases. It discovers established local businesses via Google Places API (New), independently verifies business websites behind an SSRF-protected crawler, scores prospects deterministically (0–100), manages prospects across a 10-stage CRM pipeline, generates personalized OpenAI outreach drafts requiring mandatory human approval, synchronizes replies, automates Day 3 / Day 7 / Day 14 follow-up cadences, and reports real-time conversion analytics.

---

## Monorepo Architecture

```text
leadfinder/
├── apps/
│   ├── web/                 # React 18 + Vite + Tailwind CSS + Recharts + TanStack Query (16 pages)
│   ├── api/                 # Express + TypeScript + Argon2id + JWT + Zod + AES-256-GCM REST API
│   └── worker/              # BullMQ workers (discovery, followups, mail-sync, repeatable scheduler)
├── packages/
│   ├── database/            # PostgreSQL 16 + Prisma ORM (21 models) + Seeder
│   ├── shared/              # Shared TypeScript types, Zod validators, scoring rules & constants
│   └── config/              # Shared application configuration
├── scripts/                 # Dev launcher & PostgreSQL backup/restore scripts (.ps1 & .sh)
├── tests/e2e/               # Playwright E2E test suite
├── docs/                    # API Reference, Production Deployment Guide & Security Review
├── docker-compose.yml       # Local dev PostgreSQL 16 + Redis 7
└── docker-compose.prod.yml  # Production VPS stack (Postgres, Redis, API, Worker)
```

---

## Completed Platform Capabilities (Phases 1–8)

1. **Foundation (Phase 1)**: Monorepo, 21-model Prisma schema, Argon2id + JWT auth, RBAC, multi-tenant isolation, 16-page responsive SaaS dashboard with Dark/Light mode.
2. **Lead Discovery (Phase 2)**: Official Google Places API (New) provider with minimal field masks, explicit mock/real mode separation, saved locations CRUD, Place ID duplicate detection, and batch CRM import.
3. **Website Verification & Scoring (Phase 3)**: Independent multi-source website search, SSRF-protected domain/SSL/viewport inspector, deterministic 0–100 lead scoring with immutable breakdowns, and AI Opportunity Reports.
4. **CRM (Phase 4)**: 10-stage pipeline, transactional contacts/notes/activities, membership-verified assignments, bulk status/assign/delete, and formula-injection-safe CSV exports.
5. **AI Email (Phase 5)**: OpenAI personalized draft generation (with explicit missing-key setup guard), editable drafts with automatic approval revocation on edit, mandatory human approval gate, AES-256-GCM encrypted Gmail OAuth 2.0 & SMTP (`nodemailer`) adapters, and email/domain suppressions.
6. **Automation (Phase 6)**: Multi-location batch discovery, recurring cron search configs (pause/resume/run-now), Day 3 / Day 7 / Day 14 follow-up queues, Gmail thread reply synchronization, opt-out/bounce auto-cancellation, Campaigns CRUD, and BullMQ workers.
7. **Analytics (Phase 7)**: Live executive KPIs, conversion funnel, priority distribution, website opportunity statistics, email/reply/bounce rates, campaign ROI table, and tenant-scoped Security Audit Logs.
8. **Production (Phase 8)**: Sliding-window API & Auth rate limiters, hardened Helmet security headers, `X-Request-Id` tracing, `/health/live` & `/health/ready` probes, production env startup guard, multi-stage Dockerfiles, `docker-compose.prod.yml`, Vercel config, PostgreSQL backup/restore scripts, and Playwright E2E suite.

---

## Local Setup & Commands (Windows PowerShell)

### 1. Configure Environment
```powershell
Copy-Item .env.example .env
```

### 2. Install & Build Packages
```powershell
npm install
npm --workspace=@leadfinder/config run build
npm --workspace=@leadfinder/shared run build
npm --workspace=@leadfinder/database run generate
npm --workspace=@leadfinder/database run build
```

### 3. Start Local Infrastructure (when Docker is available)
```powershell
docker compose up -d
npm run db:migrate
npm run db:seed
```

### 4. Run Development Servers
```powershell
# Concurrent API (Port 4000) + Web (Port 5173)
npm run dev

# BullMQ Worker (requires Redis on localhost:6379)
npm run dev:worker
```

### 5. Build, Typecheck & Test
```powershell
npm run build
npm run typecheck
npm test
```

### 6. Documentation
- API Reference: [docs/api.md](./docs/api.md)
- Production Deployment Guide: [docs/deployment.md](./docs/deployment.md)
- Security & Compliance Review: [docs/security.md](./docs/security.md)
