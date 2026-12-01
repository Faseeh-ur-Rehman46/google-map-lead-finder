# LeadFinder — Security Review & Compliance Checklist

## 1. Authentication & Authorization
- **Password Hashing**: Argon2id (`@node-rs/argon2`, 64 MB memory cost, 3 iterations).
- **Tokens**: Short-lived JWT access tokens (`1h`) + refresh tokens (`7d`) signed with separate secrets (`JWT_SECRET` vs `JWT_REFRESH_SECRET`).
- **RBAC**: `OWNER`, `ADMIN`, `MEMBER`, `VIEWER` enforced via `requireRoles(...)` middleware.
- **Multi-Tenant Isolation**: Every Prisma query filters by `req.organizationId` sourced strictly from the verified JWT payload; cross-tenant contact IDs and assignees are explicitly validated against tenant membership.

## 2. Secrets & Credential Storage
- **Encryption at Rest**: All Gmail OAuth 2.0 tokens and SMTP relay secrets are encrypted via **AES-256-GCM** (`apps/api/src/utils/crypto.util.ts`) using randomized 12-byte IVs and 16-byte GCM authentication tags before persisting into `EmailAccount.credentialsEncrypted`.
- **Zero Secret Leakage**: Account listing endpoints explicitly omit `credentialsEncrypted`. Integration readiness endpoints (`/api/v1/email/status`) return booleans only.
- **Production Boot Guard**: `validateProductionEnv()` blocks startup if default dev secrets are present in `NODE_ENV=production`.

## 3. Network & Application Hardening
- **SSRF Protection**: `validateUrlForSsrf()` (`apps/api/src/utils/ssrf.util.ts`) whitelists `http:`/`https:`, resolves DNS prior to connection, and rejects loopback (`127.0.0.0/8`, `::1`), private RFC-1918 networks (`10/8`, `172.16/12`, `192.168/16`), link-local/cloud metadata (`169.254.169.254`), and `.local`/`.internal` hostnames.
- **Rate Limiting**: Sliding-window rate limiters (`apps/api/src/middlewares/rate-limit.middleware.ts`) protect `/api/v1` (300 req / 15 min) and auth routes (`/login`, `/register`: 25 req / 15 min), returning `429` with `Retry-After`.
- **HTTP Headers**: `helmet` enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Strict-Origin-when-Cross-Origin` referrer policy, and hides `X-Powered-By`.
- **Input Validation**: All request bodies are validated via Zod schemas (`@leadfinder/shared`).
- **CSV Formula Injection Protection**: `formatLeadsAsCsv()` neutralizes leading `=`, `+`, `-`, `@`, `\t`, `\r` characters before exporting CRM CSV files.

## 4. Outreach & Data Provenance Compliance
- **Human-in-the-Loop Mandate**: AI-generated and follow-up drafts always start as `DRAFT`. Editing an `APPROVED` draft automatically revokes approval. Sending enforces `status === 'APPROVED'` and `approvedById` present. Discovery and follow-up workers never send email directly.
- **Suppression & Opt-Out Enforcement**: Every outbound send checks `LeadStatus.DO_NOT_CONTACT` and both email-level and domain-level `Suppression` records. Inbound opt-outs/bounces automatically cancel pending follow-ups and create suppressions.
- **Google Maps Platform Provenance**: Stores durable `PlaceReference.placeId` with explicit minimal field masks via official Places API (New); never scrapes Google Maps HTML; never equates an empty Google website field with proof that no website exists.
- **Deterministic Lead Scoring**: Numerical scores (0–100) are computed purely deterministically with immutable breakdowns; AI cannot silently alter numerical scores.
