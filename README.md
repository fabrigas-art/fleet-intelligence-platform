# Fleet Intelligence Platform

An enterprise-oriented fleet operating system starter: React/TypeScript command center, modular Express API, PostgreSQL/Prisma data model, role-aware access, and a Docker Compose development environment.

## What is included

- Responsive dark command-center UI with fleet health, alert queue, KPIs, AI insight cards, task list, and a schematic fleet map.
- Navigation and starter views for vehicles/digital twins, drivers, trips, live map, fuel, garage, maintenance, notifications, reports, analytics, AI assistant, settings, and audit logs.
- API with access-token authentication, refresh-token rotation, role authorization, validation, structured errors, request IDs, health check, pagination/filtering/search/sorting, and Socket.IO event foundation.
- Prisma/PostgreSQL schema for organizations, RBAC, fleet operations, telematics, costs, files, notifications, analytics reports, and audit history.
- Dockerfiles, Compose, environment template, seed accounts/data, and OpenAPI specification.

The UI uses a curated demo dataset until a user signs in; vehicle/driver lists and command-center KPIs then load from the API. The API includes authentication, vehicle digital-twin, driver/incident, trip, fuel, maintenance, garage/inventory, geofence, document, report, audit, analytics, and AI availability endpoints, plus vehicle, trip, fuel, maintenance, and work-order creation. Workspace search, vehicle/driver list filters and favorites, CSV export, task actions, and dashboard navigation are interactive. Custom dashboard priorities and completion status persist in the current browser. Integrate email delivery, Cloudinary credentials, and an AI inference service before enabling those production integrations.

## Requirements

- Node.js 20.19+
- Docker Desktop (or PostgreSQL 15+)

## Local development

1. Copy `.env.example` to `.env` and set unique JWT secrets (at least 32 characters each).
2. Start PostgreSQL with `docker compose up -d postgres`, or point `DATABASE_URL` at a PostgreSQL instance.
3. Install packages: `npm install`.
4. Generate Prisma Client and apply the schema: `npm run db:generate` then `npm run db:migrate`.
5. Seed the development organization: `npm run db:seed`.
6. Start the frontend and API: `npm run dev`.

Web: http://localhost:5173 · API: http://localhost:4000/api · Health: http://localhost:4000/health

Seeded development login: `admin@northstar.example` / `FleetDemo!2026`. Never use these credentials outside local development.

## Production setup

- Use managed PostgreSQL, TLS, a secrets manager, and distinct secrets per environment.
- Configure exact `WEB_ORIGIN`, rate limits at the edge, SMTP/email verification and password reset delivery, and Cloudinary credentials if file uploads are enabled.
- Configure a trusted tile provider and operational AI provider; demo recommendations are not safety-critical predictions.
- Build with `npm run build`; run `npm run typecheck`.
- Docker Compose is for a self-hosted evaluation/development deployment. For Vercel, deploy `apps/web` with `VITE_API_URL` set to the deployed API URL. For Railway/Render, deploy `apps/api`, run Prisma migrations as a release step, and set `DATABASE_URL`, both JWT secrets, `WEB_ORIGIN`, and `PORT`.

## Architecture

```text
apps/
  web/      Vite + React feature-oriented client
  api/      Express + Prisma modular API
```

The API is mounted under `/api`. Access tokens are short-lived JWTs. Refresh tokens are opaque, stored hashed in the database, rotated on every refresh, and revoked on logout. An HTTP-only cookie is used for refresh token transport. Role checks are enforced at route boundaries; tenant scoping is applied from the authenticated user's company context.

## API documentation

See [OpenAPI](./apps/api/openapi.yaml). Every list endpoint accepts `page`, `pageSize` (maximum 100), `sortBy`, `sortOrder`, `search`, and relevant resource filters.

## Limitations and production-readiness checklist

This repository is a production-oriented foundation, not a fully validated fleet deployment. Production registration and password recovery deliberately return `503` until an email delivery provider is integrated; email verification and reset tokens are development-only response headers. Before handling real operations, configure email delivery, external telemetry ingestion, geofence evaluation, map tiles, Cloudinary upload signing, report generation, and real AI integrations; add organization-specific data retention and privacy policies; run migrations and backups in a staging environment; and complete security, load, accessibility, and domain acceptance testing. Dashboard and seeded telemetry data are synthetic.
