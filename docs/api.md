# LeadFinder — API Documentation

Base URL: `/api/v1`

## Health & Monitoring Probes
- `GET /api/v1/health`: Returns system status, timestamp, uptime, memory usage, database connection status, and service version.
- `GET /api/v1/health/live`: Fast liveness probe (`200 OK`, no external dependencies).
- `GET /api/v1/health/ready`: Readiness probe (`200 OK` when PostgreSQL responds; `503 SERVICE_UNAVAILABLE` if database is unreachable).

## Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register`: Create organization and initial owner account.
- `POST /api/v1/auth/login`: Authenticate and receive JWT access & refresh tokens.
- `POST /api/v1/auth/refresh`: Exchange valid refresh token for a new access token.
- `GET /api/v1/auth/me`: Get profile and organization membership for authenticated user.
- `POST /api/v1/auth/logout`: Revoke session.

## Organizations (`/api/v1/organizations`)
- `GET /api/v1/organizations/current`: Retrieve active organization details and entity counts.
- `PATCH /api/v1/organizations/current`: Update organization name or settings (Requires `OWNER` or `ADMIN`).

## Users (`/api/v1/users`)
- `GET /api/v1/users`: List team members in the current organization.
- `PATCH /api/v1/users/profile`: Update current user's profile information.

## Locations (`/api/v1/locations`)
- `GET /api/v1/locations`, `POST /api/v1/locations`, `GET /api/v1/locations/:id`, `PATCH /api/v1/locations/:id`, `DELETE /api/v1/locations/:id`

## Discovery (`/api/v1/discovery`)
- `POST /api/v1/discovery/search`: Run real-time Google Places API (New) discovery search with duplicate detection.
- `POST /api/v1/discovery/import`: Batch import selected places into CRM Leads and PlaceReference tables with duplicate prevention.
- `POST /api/v1/discovery/multi-location`: Launch batch discovery jobs across multiple saved locations with Place ID deduplication.
- `POST /api/v1/discovery/jobs`, `GET /api/v1/discovery/jobs`, `GET /api/v1/discovery/jobs/:id`, `POST /api/v1/discovery/jobs/:id/cancel`
- `GET /api/v1/discovery/configs`, `POST /api/v1/discovery/configs`, `PATCH /api/v1/discovery/configs/:id`, `POST /api/v1/discovery/configs/:id/run`, `DELETE /api/v1/discovery/configs/:id`

## Leads & CRM (`/api/v1/leads`)
- `GET /api/v1/leads`, `GET /api/v1/leads/:id`, `PATCH /api/v1/leads/:id`
- `PATCH /api/v1/leads/:id/status`, `PATCH /api/v1/leads/:id/assign`
- `POST /api/v1/leads/:id/contacts`, `PATCH /api/v1/leads/:id/contacts/:contactId`, `DELETE /api/v1/leads/:id/contacts/:contactId`
- `POST /api/v1/leads/:id/notes`, `GET /api/v1/leads/:id/activities`
- `POST /api/v1/leads/bulk/status`, `POST /api/v1/leads/bulk/assign`, `POST /api/v1/leads/bulk/delete`

## Exports (`/api/v1/exports`)
- `GET /api/v1/exports/leads`: Stream filtered CRM leads as a downloadable CSV (`text/csv`).

## Website Checks (`/api/v1/website-checks`)
- `POST /api/v1/website-checks/verify/:leadId`, `POST /api/v1/website-checks/batch`, `GET /api/v1/website-checks/stats/overview`, `GET /api/v1/website-checks/:leadId`

## Lead Scoring (`/api/v1/scoring`)
- `POST /api/v1/scoring/calculate/:leadId`, `GET /api/v1/scoring/:leadId`

## AI Intelligence (`/api/v1/ai`)
- `POST /api/v1/ai/opportunity-report/:leadId`: Generate executive AI opportunity report, weaknesses, pitch angle, and project tier.

## AI Email, Accounts, Draft Approval & Sending (`/api/v1/email`)
- `GET /api/v1/email/status`: Inspect OpenAI, Gmail OAuth 2.0, and SMTP readiness (no secrets returned).
- `GET /api/v1/email/accounts`: List connected sender accounts (credentials never returned).
- `POST /api/v1/email/accounts/smtp`: Connect an SMTP relay account (credentials encrypted with AES-256-GCM).
  - Body: `{ emailAddress, displayName?, host, port, secure, username, authSecret, isDefault? }`
- `GET /api/v1/email/oauth/google/url`: Generate signed Google OAuth 2.0 consent URL for Gmail sending.
- `GET /api/v1/email/oauth/google/callback`: OAuth callback exchanging code for encrypted access/refresh tokens.
- `DELETE /api/v1/email/accounts/:id`: Disconnect and purge encrypted email account credentials.
- `GET /api/v1/email/drafts`: List email drafts (optional `?status=DRAFT|APPROVED|SENT|REJECTED`).
- `POST /api/v1/email/drafts/generate`: Generate personalized outreach draft via OpenAI (returns `422 OPENAI_API_KEY_MISSING` if key unset unless `allowTemplateFallback: true` is explicitly passed).
  - Body: `{ leadId, emailAccountId?, recipientEmail?, tone?, customInstructions?, allowTemplateFallback? }`
- `POST /api/v1/email/drafts`: Create a manual email draft (`status: DRAFT`).
- `GET /api/v1/email/drafts/:id`: Get draft details.
- `PATCH /api/v1/email/drafts/:id`: Edit draft content (automatically revokes `APPROVED` back to `DRAFT` if text changes).
- `POST /api/v1/email/drafts/:id/approve`: Record explicit human approval (`approvedById`, `approvedAt`).
- `POST /api/v1/email/drafts/:id/reject`: Mark draft as rejected.
- `POST /api/v1/email/drafts/:id/send`: Send an explicitly approved draft via connected Gmail OAuth 2.0 or SMTP adapter after verifying suppression & `DO_NOT_CONTACT` rules.
  - Body: `{ toEmail?, emailAccountId? }`
- `DELETE /api/v1/email/drafts/:id`: Delete an unsent draft.
- `GET /api/v1/email/messages`: List outbound/inbound sent message & thread history (optional `?leadId=`).
- `POST /api/v1/email/sync-replies`: Synchronize Gmail OAuth threads for inbound replies, bounces, and opt-outs.
- `POST /api/v1/email/inbound`: Record and classify an inbound reply, bounce, or opt-out (auto-cancels pending follow-ups and adds suppressions on opt-out/bounce).
- `GET /api/v1/email/suppressions`, `POST /api/v1/email/suppressions`, `DELETE /api/v1/email/suppressions/:id`: Manage email/domain opt-outs and suppression list (auto-cancels pending follow-ups).

## Follow-ups (`/api/v1/followups`)
- `GET /api/v1/followups`: List follow-ups (optional `?status=PENDING|SENT|CANCELLED&leadId=`).
- `POST /api/v1/followups/schedule`: Schedule Day 3, Day 7, Day 14 (or custom) follow-up sequence for a lead.
  - Body: `{ leadId, emailDraftId?, intervalsDays?, baseDate? }`
- `POST /api/v1/followups/:id/cancel`: Manually cancel a pending follow-up.
- `POST /api/v1/followups/process-due`: Evaluate due follow-ups (auto-cancels on replies/suppressions, or prepares human-approval `DRAFT` for due follow-ups).

## Campaigns (`/api/v1/campaigns`)
- `GET /api/v1/campaigns`, `POST /api/v1/campaigns`, `GET /api/v1/campaigns/:id`, `PATCH /api/v1/campaigns/:id`, `DELETE /api/v1/campaigns/:id`
- `POST /api/v1/campaigns/:id/leads`: Enroll leads into a campaign (`skipDuplicates`).
- `DELETE /api/v1/campaigns/:id/leads/:leadId`: Remove a lead from a campaign.

## Analytics (`/api/v1/analytics`)
- `GET /api/v1/analytics/overview`: Executive KPIs, priority distribution, 10-stage conversion funnel, website opportunity breakdown, and top categories.
- `GET /api/v1/analytics/discovery`: Discovery job completion rate, total places scanned/imported, unique Place IDs, and active schedules.
- `GET /api/v1/analytics/email`: Draft pipeline counts, reply/bounce/open/delivery rates, follow-up queue metrics, and suppressions count.
- `GET /api/v1/analytics/campaigns`: Per-campaign enrollment, contacted, replied, won, reply rate %, and conversion rate %.

## Audit Logs (`/api/v1/audit-logs`)
- `GET /api/v1/audit-logs`: Paginated, tenant-isolated security & activity ledger (optional `?action=&entityType=&page=&pageSize=`).
