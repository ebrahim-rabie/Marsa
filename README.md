<div align="center">

<img src="docs/screenshots/banner.jpg" alt="Marsa — Managed B2B Sourcing Egypt ⟷ China" width="100%" />

# Marsa | مرسى

**Managed B2B Cross-Border Sourcing Platform (Egypt 🇪🇬 ⟷ China 🇨🇳 / Egypt 🇪🇬)**  
*From Request to Receipt — من الطلب إلى المرسى*

[![CI](https://github.com/ebrahim-rabie/Marsa/actions/workflows/ci.yml/badge.svg)](https://github.com/ebrahim-rabie/Marsa/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/tag/ebrahim-rabie/Marsa?label=release&color=F2B01E&style=flat-square)](https://github.com/ebrahim-rabie/Marsa/tags)
[![Next.js](https://img.shields.io/badge/Next.js-16.3-0F4C5C?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-0F4C5C?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-0F4C5C?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20RLS-1B7A50?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-0F4C5C?style=flat-square&logo=tailwindcss&logoColor=38BDF8)](https://tailwindcss.com)
[![Vitest](https://img.shields.io/badge/Vitest-41%20Unit%20Tests-1B7A50?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev)
[![Playwright](https://img.shields.io/badge/Playwright-E2E%20Verified-1B7A50?style=flat-square&logo=playwright&logoColor=white)](https://playwright.dev)
[![i18n](https://img.shields.io/badge/i18n-Arabic%20RTL%20%7C%20English%20LTR-F2B01E?style=flat-square)](#)

[Product Showcase](#-product-showcase) · [7-Stage Deal Lifecycle](#-canonical-7-stage-deal--escrow-lifecycle) · [Architecture](#-system-architecture) · [Quick Start](#-quick-start) · [Documentation](#-engineering-documentation)

</div>

---

## Why Marsa?

Egyptian SME importers, wholesalers, and factories sourcing from China or local manufacturers routinely fail at the same four trust checkpoints: **unverified middlemen**, **incomparable FOB vs. local quotes**, **unprotected upfront payments**, and **surprise customs / quality failures** at Alexandria or Ain Sokhna port.

**Marsa** controls the entire deal lifecycle end-to-end:

- **Earned Verification (Levels 1–3):** Independent commercial-register checks, live video factory tours, and third-party on-site audits (SGS / TÜV / Intertek). Verification badges and search ranking are **never sold for money**.
- **Egypt vs. China Landed-Cost Normalization:** Compares Egyptian local factory quotes directly against Chinese FOB quotes including ocean/air freight, HS-code customs duties, 14% Egyptian VAT, 1% commercial profits tax, Decree 43 / GOEIC compliance flags, and Nafeza ACID clearance.
- **Staged Escrow Protection:** Dual settlement flow supporting **Paymob Egypt** (Cards / Meeza / Mobile Wallets with fail-closed HMAC-SHA512 webhooks) and **Bank Transfer / CBE Form 4 / L/C** receipt verification, with 70% balance gated behind pre-shipment quality inspection approval.
- **Cross-Border Deal Suite:** Real-time Arabic ⟷ Mandarin Chinese ⟷ English trade chat (Supabase Realtime + Gemini / OpenAI translation), Nafeza ACID & B/L customs tracker, printable Purchase Orders / Escrow Certificates, verified-deal-only reviews, and partner-backed trade finance pre-qualification.

---

## Product Showcase

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/landing-ar.png" alt="Arabic RTL Landing Page" />
      <p align="center"><b>Arabic-First RTL Landing Page</b> (<code>/ar</code>)</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/landing-en.png" alt="English LTR Landing Page" />
      <p align="center"><b>Bilingual English LTR Experience</b> (<code>/en</code>)</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/calculator.png" alt="Egypt Import Landed-Cost and HS-Code Calculator" />
      <p align="center"><b>Egypt Landed-Cost & HS-Code Calculator + Live FX</b> (<code>/calculator</code>)</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/suppliers.png" alt="Verified Suppliers Directory with Filters" />
      <p align="center"><b>Verified Suppliers Directory & Search Filters</b> (<code>/suppliers</code>)</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/rfq-wizard.png" alt="4-Step Bilingual Buy Request RFQ Wizard" />
      <p align="center"><b>4-Step Bilingual Buy Request (RFQ) Wizard</b> (<code>/request/new</code>)</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/order-detail.png" alt="7-Stage Order Tracking and Escrow Deal Suite" />
      <p align="center"><b>7-Stage Deal Suite, Escrow & FX Lock</b> (<code>/dashboard/orders/[id]</code>)</p>
    </td>
  </tr>
</table>

---

## Canonical 7-Stage Deal & Escrow Lifecycle

| Stage | English | العربية | Control Gate |
| :---: | :--- | :--- | :--- |
| **1** | Buy Request & Spec Lock | طلب الشراء وتثبيت المواصفات | Structured RFQ submitted & triaged (`RFQ-XXXX`) |
| **2** | Verified Quotes & Selection | العروض الموثّقة والاختيار | Side-by-side Egypt vs. China landed comparison & atomic `accept_quote` RPC |
| **3** | Sample & Factory Check | العينة والتحقق من المصنع | Pre-production sample & factory audit sign-off |
| **4** | Deposit & Production | إيداع الضمان والتصنيع | 30% deposit verified (Paymob webhook or Admin Bank/Form 4 confirmation) |
| **5** | Pre-Shipment Inspection | الفحص الميداني قبل الشحن | Independent QC report (SGS / TÜV) uploaded; buyer approves 70% release or freezes escrow via dispute |
| **6** | Shipping & Customs (ACID) | الشحن والتخليص الجمركي | 19-digit Nafeza ACID, B/L, carrier, and Egyptian port clearance tracking |
| **7** | Receipt, Settlement & Review | الاستلام والتسوية والتقييم | Order marked completed; 1:1 verified review unlocked & supplier rating auto-aggregated |

---

## System Architecture

```mermaid
flowchart LR
    Buyer["Egyptian Buyer\n(RTL Arabic / LTR English PWA)"] -->|RFQ, Quotes, Deposit, Approvals| App["Marsa Platform\nNext.js 16 App Router + Proxy RBAC"]
    Supplier["EG & CN Factories\n(Supplier Portal)"] -->|Quotes, Docs, Realtime Chat| App
    Admin["Marsa Ops & Arbitration\n(/admin & /admin/analytics)"] -->|Triage, Concierge Quotes, QC, Rulings| App

    App -->|Auth, PostgreSQL RLS, RPC, Realtime, Private Storage| Supabase["Supabase"]
    App -->|EGP Cards / Wallets + HMAC-SHA512 Webhooks| Paymob["Paymob Egypt"]
    App -->|AR ⟷ ZH ⟷ EN Trade Translation| AI["Gemini / OpenAI Adapter"]
    App -->|Email & WhatsApp Alerts| Comms["Resend + Meta WhatsApp Cloud"]
    App -->|Distributed Rate Limiting| Redis["Upstash Redis REST\n(Memory Fallback)"]
    Cron["GitHub Actions Cron\n(Keepalive + Daily Expiry)"] -->|Bearer CRON_SECRET| App
```

---

## Feature Breakdown (Phases P0 – P3)

- **Security & Access Control:** Next.js 16 `proxy.ts` RBAC enforcement, PostgreSQL Row Level Security across all tables & private storage buckets, non-production-only demo mode, constant-time `crypto.timingSafeEqual` Paymob HMAC-SHA512 & Cron verification, sliding-window rate limiting (`src/lib/rate-limit.ts`), and secret-redacting JSON structured logging (`src/lib/logger.ts`).
- **Buyer Workspace (`/dashboard`):** Live KPI summary, 7-stage active order tracker, Egypt-vs-China quote comparison table with atomic PostgreSQL `accept_quote` RPC, Paymob + Bank/Form 4 `DepositPaymentDialog`, Nafeza ACID customs tracker, live translated factory chat, printable PO/Proforma/Escrow PDFs, dispute filing, completed-order-only reviews, and partner-backed Trade Finance pre-qualification (`/dashboard/finance`).
- **Supplier Portal (`/supplier-portal`):** Live matching RFQs, structured quote submission, 3-tier verification document uploads & live video tour scheduling (`/supplier-portal/verification`).
- **Admin Operations & Analytics (`/admin`, `/admin/analytics`):** Live GMV/commission KPIs, Pending Bank Deposits queue with signed receipt preview, Concierge quote entry (`AdminAddQuoteDialog`), manual 7-stage order control (`AdvanceStageDialog`), RFQ triage, QC report upload, dispute arbitration, Trade Finance review queue, Egypt-vs-China corridor analytics charts, and RFC-4180 formula-safe UTF-8 BOM CSV exports (`/api/admin/export`).
- **Public Growth Tools & PWA:** Egypt Import Landed-Cost & HS-Code Calculator (`/calculator`) backed by cached live FX (`/api/fx`), URL-filterable Verified Suppliers Directory (`/suppliers`), installable PWA with offline fallback (`/offline`, `public/sw.js`, `manifest.ts` shortcuts), OpenAPI 3.1 + Swagger UI (`/api/docs`), and automated daily expiry maintenance (`/api/cron/expire-stale`).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16.3 (App Router, Turbopack, `proxy.ts`), React 19, TypeScript 5 |
| **Styling & i18n** | Tailwind CSS 4 (CSS logical properties for native RTL/LTR), `next-intl` 4, Lucide Icons |
| **Backend & Data** | Supabase (PostgreSQL 15+, RLS, Atomic SQL RPCs & Triggers, Auth, Realtime, Private Storage) |
| **Payments** | Paymob Egypt Intention API (HMAC-SHA512 verified) + Bank Transfer / CBE Form 4 proof workflow |
| **AI & Messaging** | Gemini / OpenAI-compatible trade translation, Resend Email, Meta WhatsApp Cloud API |
| **Security & Ops** | Zod runtime validation, Upstash Redis REST sliding-window rate limiter, structured JSON logger, GitHub Actions CI & Cron |
| **Quality Assurance** | Vitest (11 suites / 41 unit tests + v8 coverage), Playwright Chromium E2E (7 browser flows), ESLint 9, `tsc --noEmit` |

---

## Quick Start

### 1. Install Dependencies

```bash
npm ci
```

### 2. Configure Environment Variables

Copy `.env.local.example` to `.env.local` and fill in your credentials:

```bash
cp .env.local.example .env.local
```

Minimum required keys for live persistence:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

### 3. Apply Database Migrations (Supabase SQL Editor)

Execute the 6 idempotent migrations in order inside your Supabase project:
1. [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql) — Core 14 tables, enums, indexes, and initial RLS
2. [`supabase/migrations/002_p0_hardening_and_guest_rfq.sql`](supabase/migrations/002_p0_hardening_and_guest_rfq.sql) — Guest RFQ leads, idempotency indexes, hardened RLS
3. [`supabase/migrations/003_p1_rpc_and_triggers.sql`](supabase/migrations/003_p1_rpc_and_triggers.sql) — Atomic `accept_quote` RPC, supplier rating & deal triggers
4. [`supabase/migrations/004_p2_storage_and_admin_policies.sql`](supabase/migrations/004_p2_storage_and_admin_policies.sql) — 6 private storage buckets, Realtime publication, admin policies
5. [`supabase/migrations/005_p3_trade_finance_and_analytics.sql`](supabase/migrations/005_p3_trade_finance_and_analytics.sql) — Partner-backed `trade_credit_applications` table & RLS
6. [`supabase/migrations/006_p0_escrow_and_fx_hardening.sql`](supabase/migrations/006_p0_escrow_and_fx_hardening.sql) — Live FX snapshot locking in `accept_quote` & atomic `approve_order_inspection` balance-release gate

### 4. Run Locally

```bash
npm run dev
```

To enable the local quick-switch demo role bar during development, set `ENABLE_DEMO_MODE=true`, `NEXT_PUBLIC_DEMO_MODE=true`, and `NEXT_PUBLIC_ENABLE_PORTALS=true` in `.env.local` (strictly blocked in production builds).

### 5. Run Verification & Tests

```bash
npx tsc --noEmit     # TypeScript strict check
npm run lint         # ESLint (0 errors, 0 warnings)
npm test             # Vitest unit & i18n parity suites
npm run build        # Production Next.js build
npm run test:e2e     # Playwright browser E2E suite (set PLAYWRIGHT_CHANNEL=chrome to use local Chrome)
```

---

## Engineering Documentation

- **Software Requirements Specification (ISO/IEC/IEEE 29148):** [`docs/SRS.md`](docs/SRS.md)
- **Software Design Specification (IEEE 1016):** [`docs/SDS.md`](docs/SDS.md)
- **API Reference & OpenAPI 3.1 Spec:** [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) · Interactive Swagger UI at `/api/docs`
- **Database Schema Overview:** [`supabase/tables/README.md`](supabase/tables/README.md)

---

<div align="center">
  <sub>Built for Egypt 🇪🇬 ⟷ China 🇨🇳 B2B Industrial Trade · <b>Marsa (مرسى)</b></sub>
</div>
