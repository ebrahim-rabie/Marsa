# Marsa (مرسى) — Software Design Specification (SDS)

**Document ID:** `MARSA-SDS-001`  
**Version:** `1.1.0`  
**Date:** 2026-12-14  
**Standard:** IEEE 1016 (Software Design Descriptions)  
**Product:** Marsa (مرسى) — Managed B2B Cross-Border Sourcing Platform  
**Companion Documents:** [Software Requirements Specification (SRS)](./SRS.md) · [API Documentation](./API_DOCUMENTATION.md)

---

## Revision History

| Version | Date | Author | Summary of Changes |
| :--- | :--- | :--- | :--- |
| 1.0.0 | 2026-12-08 | Marsa Engineering | Initial comprehensive SDS detailing system architecture, Next.js 16 app design, 15-table PostgreSQL ER model, sequence/state workflows, RLS hardening design, and DevOps/testing blueprint. |
| 1.1.0 | 2026-12-14 | Marsa Engineering | Updated architecture to reflect implemented `src/proxy.ts`, 16 PostgreSQL tables (including `trade_credit_applications`), migrations `001`–`006`, all 11 REST routes, all 24 Server Actions, Zod validation, and structured logging. |

---

## 1. Architectural Overview

### 1.1 Technology Stack

| Layer | Technology | Version / Notes |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router + Turbopack) | `16.3.6` (Node.js 20+ runtime) |
| **UI Library** | React / TypeScript | React `19.2.8`, TypeScript `5.x` (strict) |
| **Styling & Icons** | Tailwind CSS v4 + `clsx` + `tailwind-merge` + `lucide-react` | `@tailwindcss/postcss ^4`, CSS logical RTL properties |
| **Internationalization** | `next-intl` | `4.14.6` (`ar` default RTL, `en` LTR, `localePrefix: 'always'`) |
| **Database & Auth** | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | PostgreSQL 15+, Auth JWT cookies, RLS, Storage, Realtime |
| **Payments** | Paymob Egypt (Unified Intention API + Webhooks) | Domestic EGP cards/wallets; complemented by bank/Form 4 proof workflow for China imports |
| **Validation & Security** | `zod`, Upstash Redis REST sliding-window rate limiter, `crypto.timingSafeEqual` | Runtime schema validation (`src/lib/validators`), constant-time HMAC & Cron auth |
| **API Documentation** | OpenAPI 3.1 + Swagger UI (optionally gated via `DISABLE_PUBLIC_API_DOCS=true`) | `/api/openapi.json` & `/api/docs` |
| **External Adapters** | Resend (Email), Meta WhatsApp Cloud API, Gemini / OpenAI Translation API, `open.er-api.com` FX | Server-side adapters behind `src/lib/` |

### 1.2 High-Level System Architecture

```mermaid
flowchart TD
    subgraph Clients["Client Layer (Browser / Mobile PWA)"]
        BuyerUI["Buyer Web App (AR RTL / EN LTR)"]
        SupplierUI["Supplier Portal (AR / EN / ZH)"]
        AdminUI["Admin Ops Console"]
    end

    subgraph NextApp["Next.js 16 Application Server (Vercel / Node.js)"]
        Proxy["Request Proxy (i18n Routing + Session & RBAC Guard)"]
        RSC["React Server Components & Pages"]
        Actions["Next.js Server Actions (Auth, RFQ, Quotes, Orders, Disputes)"]
        API["REST Route Handlers (Paymob, Webhooks, Cron, OpenAPI)"]
        Repo["Domain Services & Repository Layer (src/lib/*)"]
    end

    subgraph Supabase["Supabase Platform"]
        Auth["Supabase Auth (JWT / OTP)"]
        PG["PostgreSQL 15+ (15 Tables + RLS + Triggers)"]
        Storage["Supabase Private Storage Buckets"]
        RT["Supabase Realtime (Order Chat & Notifications)"]
    end

    subgraph External["External Partners & APIs"]
        Paymob["Paymob Egypt API"]
        Translator["Translation Service (AR <-> ZH <-> EN)"]
        WhatsApp["WhatsApp Cloud API"]
        Resend["Resend Transactional Email"]
    end

    Clients -->|HTTPS| Proxy
    Proxy --> RSC
    Proxy --> Actions
    Clients -->|Webhooks / REST| API
    RSC --> Repo
    Actions --> Repo
    API --> Repo
    Clients <-->|WebSocket| RT

    Repo -->|Anon+Cookie Client (RLS)| Auth
    Repo -->|Anon+Cookie or Service Role| PG
    Repo -->|Signed URLs| Storage
    Repo --> Paymob
    Paymob -->|HMAC-SHA512 Callback| API
    Repo --> Translator
    Repo --> WhatsApp
    Repo --> Resend
```

### 1.3 Key Architecture Decisions (ADRs)

| ADR | Decision | Rationale & Migration Notes |
| :--- | :--- | :--- |
| **ADR-01** | **Server Components for Reads, Server Actions for Mutations, Route Handlers for Webhooks/Integrations** | Keeps secrets (`SUPABASE_SERVICE_ROLE_KEY`, `PAYMOB_SECRET_KEY`) strictly server-side, reduces client JS bundle, and preserves standard HTTP endpoints for Paymob webhooks and cron jobs. |
| **ADR-02** | **Next.js 16 Proxy & Node.js Runtime Migration** | Next.js 16 deprecates `src/middleware.ts` in favor of `src/proxy.ts` and deprecates `runtime = 'edge'` (currently in `src/app/icon.tsx`). Target design migrates to `src/proxy.ts` and default Node.js runtime. |
| **ADR-03** | **Defense-in-Depth Auth (Proxy + Layout/Action Guards + PostgreSQL RLS)** | Edge/Proxy checks provide fast redirects, Server Actions/Layouts enforce role authorization (`buyer`, `supplier`, `admin`, `agent`), and PostgreSQL RLS enforces row- and column-level isolation even under direct PostgREST access. |
| **ADR-04** | **Strict Separation of User-Scoped vs. Service-Role Supabase Clients** | Interactive user reads/writes must use `createServerClient()` (carrying the user JWT so RLS applies). `createAdminClient()` (bypassing RLS) is strictly limited to server-to-server webhooks, keepalive cron, initial signup provisioning, and verified guest RFQ intake. |
| **ADR-05** | **Non-Custodial Payment Orchestration** | Marsa acts as orchestrator and ledger, never holding escrow money directly. Domestic EGP transactions use Paymob/licensed partners; Egypt→China orders track verified bank (Form 4 / L/C / CAD) or licensed partner escrow proofs. |

---

## 2. Application & Module Design

### 2.1 Codebase Module Map

```text
marsa-platform/
├── docs/
│   ├── SRS.md                                 # Software Requirements Specification
│   ├── SDS.md                                 # Software Design Specification (this file)
│   └── API_DOCUMENTATION.md                   # REST & Server Action reference
├── supabase/
│   ├── migrations/001_initial_schema.sql      # Full consolidated schema + RLS + indexes
│   └── tables/                                # Modular 00..15 SQL files (for psql via apply_all.sql)
└── src/
    ├── middleware.ts                          # (Target: src/proxy.ts) i18n + session/RBAC guard
    ├── i18n/
    │   ├── routing.ts                         # Locales ['ar', 'en'], default 'ar', prefix 'always'
    │   └── request.ts                         # Dynamic message loader for next-intl
    ├── messages/
    │   ├── ar.json                            # Arabic dictionary (238 keys)
    │   └── en.json                            # English dictionary (238 keys)
    ├── types/
    │   ├── database.ts                        # Strongly typed Supabase Database & row aliases
    │   └── chat.ts                            # Cross-border chat & quick-reply types
    ├── lib/
    │   ├── supabase/{client,server,admin}.ts  # Browser, Cookie-SSR, and Service-Role clients
    │   ├── database.ts                        # Repository functions for core domain entities
    │   ├── paymob.ts                          # Paymob Intention client + HMAC-SHA512 verifier
    │   ├── currency.ts                        # USD/EGP/CNY conversion, FX snapshot & formatting
    │   ├── translation.ts                     # Trade glossary + translation service adapter
    │   ├── constants.ts                       # Canonical stages, categories, enums, brand tokens
    │   └── utils.ts                           # Tailwind class merging (cn) & shared helpers
    ├── components/
    │   ├── layout/{shell,nav,footer,role-switcher}.tsx
    │   ├── ui/{badge,button,card,deal-progress,empty-state,file-uploader,input,modal,select,spinner,stat-card,table,textarea,toast,verification-badge}.tsx
    │   └── features/
    │       ├── chat/order-chat-drawer.tsx
    │       ├── disputes/resolve-dispute-dialog.tsx
    │       ├── documents/printable-document.tsx
    │       ├── orders/order-interactive-client.tsx
    │       ├── quotes/quote-submission-dialog.tsx
    │       ├── reviews/review-dialog.tsx
    │       ├── shipping/customs-tracker-card.tsx
    │       ├── supplier-portal/supplier-portal-chat-button.tsx
    │       └── verification/{schedule-tour-dialog,verification-uploader-section}.tsx
    └── app/
        ├── globals.css, icon.tsx, manifest.ts, robots.ts, sitemap.ts
        ├── api/
        │   ├── cron/keepalive/route.ts
        │   ├── docs/route.ts
        │   ├── openapi.json/route.ts
        │   ├── payments/paymob/create-intention/route.ts
        │   └── webhooks/paymob/route.ts
        └── [locale]/
            ├── layout.tsx, page.tsx, loading.tsx, error.tsx, not-found.tsx
            ├── about/page.tsx, terms/page.tsx
            ├── auth/{actions.ts, login/page.tsx, register/page.tsx, forgot-password/page.tsx}
            ├── request/new/{actions.ts, page.tsx}
            ├── suppliers/{page.tsx, [id]/page.tsx}
            ├── dashboard/{page.tsx, disputes/new/page.tsx, orders/[id]/page.tsx, orders/[id]/document/page.tsx}
            ├── supplier-portal/{page.tsx, verification/page.tsx}
            └── admin/page.tsx
```

### 2.2 Route & Authorization Matrix

| Route Pattern | Access Level | Allowed Roles | Rendering | Data Source (Target) |
| :--- | :--- | :--- | :---: | :--- |
| `/{locale}` | Public | Any | SSR | Static copy + cached aggregate stats |
| `/{locale}/about`, `/{locale}/terms` | Public | Any | SSR | Static localized content |
| `/{locale}/suppliers`, `/{locale}/suppliers/[id]` | Public | Any | SSR | `suppliers` + `companies` + `reviews` (public view) |
| `/{locale}/request/new` | Public / Auth | Any (Guest or Buyer) | Client Wizard + Server Action | Inserts `buy_requests` + uploads Storage |
| `/{locale}/auth/{login,register,forgot-password}` | Public (Guest) | Unauthenticated | Client Form + Server Action | Supabase Auth + `companies`/`users`/`suppliers` |
| `/{locale}/dashboard/**` | Protected | `buyer`, `admin` | SSR + Client Islands | `buy_requests`, `quotes`, `orders`, `order_stages`, `inspection_reports`, `disputes` |
| `/{locale}/supplier-portal/**` | Protected | `supplier`, `admin` | SSR + Client Islands | `suppliers`, `supplier_verifications`, open `buy_requests`, `quotes`, assigned `orders` |
| `/{locale}/admin/**` | Protected | `admin` (and scoped `agent`) | SSR + Client Islands | Cross-tenant KPIs, queues, verifications, disputes |
| `/api/payments/paymob/create-intention` | Protected | `buyer` (order owner) | Route Handler | Verifies session + reads `orders` + calls Paymob |
| `/api/webhooks/paymob` | Signed Server-to-Server | Paymob HMAC-SHA512 | Route Handler | Admin client updates `orders` + inserts `payments` |
| `/api/cron/keepalive` | Bearer Secret | `CRON_SECRET` | Route Handler | Admin client pings `companies` |
| `/api/docs`, `/api/openapi.json` | Public (or Admin-gated in prod) | Any / Ops | Route Handler | OpenAPI 3.1 JSON + Swagger UI |

### 2.3 UI Design System & RTL Architecture
- **Color Palette (WCAG AA Verified):**
  - Primary: Harbor Petrol `#0F4C5C`, Dark Surface: Deep Tide `#0A2F38`, Page BG: Sea Mist `#F3F7F6`, Secondary Text: Steel `#465A60`.
  - Semantic: Signal Yellow `#F2B01E` (reserved strictly for Marsa checkpoints and primary actions), Verified Green `#1B7A50`, Alert Red `#B42318`.
- **RTL & Typography Rules:**
  - `src/app/[locale]/layout.tsx` sets `<html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>` and injects Google Font CSS variables (`--font-display`, `--font-ar-display`, `--font-body`, `--font-ar-body`).
  - All spacing and alignment use logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `text-end`, `border-s-*`). Directional icons flip with `rtl:-scale-x-100` or `isArabic && "rotate-180"`.
  - Wrap mixed-direction strings (IDs, phone numbers, company names) in `<bdi>` and apply `tabular-nums` (`.numbering-latn`) to numerical cells.
- **React 19 Component Hygiene (Required Fixes):**
  - Call `React.useId()` unconditionally (`const generatedId = React.useId(); const inputId = id ?? generatedId;`) in `input.tsx`, `select.tsx`, and `textarea.tsx`.
  - Declare `removeToast` before `toast` in `toast.tsx` and mount `<ToastProvider>` in `src/app/[locale]/layout.tsx`.
  - Replace impure `Date.now()` / synchronous `setState` in `useEffect` in `order-chat-drawer.tsx` and `role-switcher.tsx`.

---

## 3. Data Design & Entity-Relationship Architecture

### 3.1 Entity-Relationship Diagram (15 Core Tables)

```mermaid
erDiagram
    companies ||--o{ users : "employs"
    companies ||--o| suppliers : "operates_factory"
    companies ||--o{ buy_requests : "submits_for"
    companies ||--o{ documents : "owns"

    users ||--o{ buy_requests : "creates (buyer_id)"
    users ||--o{ quotes : "submits (submitted_by)"
    users ||--o{ orders : "buys (buyer_id)"
    users ||--o{ order_stages : "updates (updated_by)"
    users ||--o{ order_messages : "sends (sender_id)"
    users ||--o{ reviews : "writes (reviewer_id)"
    users ||--o{ disputes : "raises (raised_by)"
    users ||--o{ supplier_verifications : "verifies (verified_by)"
    users ||--o{ documents : "uploads (uploaded_by)"
    users ||--o{ notifications : "receives (user_id)"

    suppliers ||--o{ supplier_verifications : "has_audits"
    suppliers ||--o{ quotes : "submits_bids"
    suppliers ||--o{ orders : "fulfills (supplier_id)"
    suppliers ||--o{ reviews : "receives"

    buy_requests ||--o{ quotes : "receives_bids"
    buy_requests ||--o{ orders : "converts_to"

    quotes ||--o| orders : "awarded_as"

    orders ||--o{ order_stages : "tracks_7_stages"
    orders ||--o{ inspection_reports : "verified_by"
    orders ||--o{ order_messages : "negotiation_thread"
    orders ||--o| reviews : "verified_review_1to1"
    orders ||--o{ disputes : "arbitration_cases"
    orders ||--o{ documents : "trade_docs"
    orders ||--o{ payments : "escrow_ledger"
```

### 3.2 Database Tables Summary & Constraints

| # | Table | Primary Identifiers & Key Columns | Constraints & Triggers |
| :-: | :--- | :--- | :--- |
| 01 | `companies` | `id (UUID)`, `name`, `name_ar`, `type (company_type)`, `country`, `commercial_reg`, `tax_card`, `industrial_reg`, `business_license` | `update_updated_at_column()` |
| 02 | `users` | `id (UUID = auth.users.id)`, `email (UNIQUE)`, `phone`, `full_name`, `role (user_role)`, `locale`, `company_id (FK)` | `update_updated_at_column()` |
| 03 | `suppliers` | `id (UUID)`, `company_id (FK CASCADE)`, `categories (TEXT[])`, `verification_level (0..3)`, `is_middleman`, `total_deals`, `avg_rating`, `factory_address_zh`, `active` | `CHECK (verification_level BETWEEN 0 AND 3)` |
| 04 | `supplier_verifications` | `id (UUID)`, `supplier_id (FK)`, `level (1..3)`, `method (verification_method)`, `verified_by (FK)`, `evidence_urls`, `expires_at` | `CHECK (level BETWEEN 1 AND 3)` |
| 05 | `buy_requests` | `id (UUID)`, `request_number (UNIQUE RFQ-XXXX)`, `buyer_id (FK)`, `company_id (FK)`, `product_name`, `category`, `specifications (JSONB)`, `quantity`, `budget_min/max`, `supplier_pref`, `status (buy_request_status)` | Trigger `generate_request_number()` via `buy_request_seq`; `CHECK (quantity > 0)` |
| 06 | `quotes` | `id (UUID)`, `buy_request_id (FK)`, `supplier_id (FK)`, `unit_price`, `currency`, `moq`, `total_price`, `lead_time_days`, `shipping_cost`, `estimated_customs`, `estimated_total`, `incoterm`, `status (quote_status)` | `CHECK (unit_price >= 0 AND total_price >= 0)` |
| 07 | `orders` | `id (UUID)`, `order_number (UNIQUE ORD-XXXX)`, `buy_request_id`, `quote_id`, `buyer_id`, `supplier_id`, `total_value`, `commission_rate`, `current_stage (1..7)`, `status (order_status)`, `deposit_paid`, `balance_released`, `acid_number`, `port_of_entry`, `bl_number`, `customs_status`, `fx_rates_snapshot (JSONB)` | Trigger `generate_order_number()` via `order_seq`; `CHECK (current_stage BETWEEN 1 AND 7)` |
| 08 | `order_stages` | `id (UUID)`, `order_id (FK)`, `stage (1..7)`, `status (order_stage_status)`, `started_at`, `completed_at`, `notes`, `updated_by` | Recommended: `UNIQUE(order_id, stage)` |
| 09 | `inspection_reports` | `id (UUID)`, `order_id (FK)`, `inspector`, `inspection_date`, `result (inspection_result)`, `total_units`, `defective_units`, `photo_urls`, `report_url` | `CHECK (total_units >= 0 AND defective_units >= 0)` |
| 10 | `order_messages` | `id (UUID)`, `order_id (FK)`, `sender_id (FK)`, `sender_role`, `original_text`, `translated_text`, `source_language`, `target_language`, `attachments (JSONB)`, `read` | Composite index `(order_id, created_at DESC)` |
| 11 | `reviews` | `id (UUID)`, `order_id (UNIQUE FK)`, `reviewer_id (FK)`, `supplier_id (FK)`, `rating (1..5)`, `quality/communication/delivery_rating`, `comment`, `comment_ar` | `UNIQUE(order_id)` guarantees 1 review per order |
| 12 | `disputes` | `id (UUID)`, `order_id (FK)`, `raised_by (FK)`, `type (dispute_type)`, `description`, `evidence_urls`, `status (dispute_status)`, `resolution`, `resolved_at` | `update_updated_at_column()` |
| 13 | `documents` | `id (UUID)`, `order_id (FK)`, `company_id (FK)`, `type (document_type)`, `name`, `file_url`, `uploaded_by` | Indexed on `order_id`, `company_id` |
| 14 | `payments` | `id (UUID)`, `order_id (FK)`, `type (payment_type)`, `amount (>0)`, `currency`, `status (payment_status)`, `method`, `reference`, `paid_at` | Recommended: `UNIQUE(reference)` where `reference IS NOT NULL` |
| 15 | `notifications` | `id (UUID)`, `user_id (FK)`, `type`, `title`, `title_ar`, `body`, `body_ar`, `link`, `read`, `channel` | Indexed on `user_id` |

### 3.3 Required Schema Migrations (`002_hardening_and_phase0.sql`)
To reconcile the existing schema (`001_initial_schema.sql`) with SRS requirements:
1. **Guest / Phase 0 Public RFQs:** Alter `buy_requests.buyer_id` to `DROP NOT NULL` and add `contact_name TEXT`, `contact_company TEXT`, `contact_phone TEXT`, `contact_email TEXT` so unauthenticated buyers can submit RFQs without violating FK constraints.
2. **Webhook Idempotency:** Add partial unique index `CREATE UNIQUE INDEX idx_payments_reference_unique ON payments(reference) WHERE reference IS NOT NULL;` and `UNIQUE(order_id, stage)` on `order_stages`.
3. **Automatic Supplier Rating Trigger:** Add `AFTER INSERT OR UPDATE ON reviews` trigger to atomically recompute `suppliers.avg_rating`.
4. **Atomic Quote Acceptance RPC (`accept_quote(p_quote_id UUID)`):** PostgreSQL `SECURITY DEFINER` function that verifies buyer ownership, marks the quote `accepted`, rejects sibling quotes, marks `buy_requests.status = 'accepted'`, creates `orders`, and inserts all 7 `order_stages` rows in a single transaction.
5. **Canonical Constants Alignment:** Align `src/lib/constants.ts` with PostgreSQL ENUMs (`supplier_preference`, `dispute_type`, `document_type`, `payment_type`, `COMMISSION_RATE`, and unified 7 `DEAL_STAGES`).
6. **SQL Deployment Note:** Document clearly that `supabase/tables/apply_all.sql` uses `\ir` (for `psql` CLI), whereas the Supabase Web SQL Editor must execute `supabase/migrations/001_initial_schema.sql` (and subsequent numbered migrations).

### 3.4 Supabase Storage Buckets Design

| Bucket Name | Access | Allowed MIME Types | Max Size | Path Convention |
| :--- | :---: | :--- | :---: | :--- |
| `rfq-attachments` | Private | `image/jpeg`, `image/png`, `image/webp`, `application/pdf` | 10 MB | `{rfq_id}/{uuid}.{ext}` |
| `verification-docs` | Private | `application/pdf`, `image/jpeg`, `image/png` | 15 MB | `{company_id}/{doc_type}/{uuid}.{ext}` |
| `inspection-media` | Private | `image/jpeg`, `image/png`, `application/pdf` | 20 MB | `{order_id}/{report_id}/{uuid}.{ext}` |
| `trade-documents` | Private | `application/pdf`, `image/jpeg`, `image/png` | 15 MB | `{order_id}/{doc_type}/{uuid}.{ext}` |
| `dispute-evidence` | Private | `image/jpeg`, `image/png`, `application/pdf` | 15 MB | `{dispute_id}/{uuid}.{ext}` |
| `chat-attachments` | Private | `image/jpeg`, `image/png`, `application/pdf` | 10 MB | `{order_id}/{message_id}/{uuid}.{ext}` |

---

## 4. Core Workflows & Behavioral Design

### 4.1 RFQ → Quote Comparison → Order Creation Sequence

```mermaid
sequenceDiagram
    actor Buyer
    participant Web as Next.js App - Server Actions
    participant DB as Supabase PostgreSQL
    actor Supplier as EG / CN Factories

    Buyer->>Web: Submit 4-step RFQ form (+ optional images)
    Web->>DB: Upload images to Storage & INSERT buy_requests
    DB-->>Web: Return generated RFQ-XXXX
    Web-->>Buyer: Show RFQ-XXXX confirmation + WhatsApp link

    Note over DB,Supplier: Admin triages RFQ -> status = 'sourcing'
    Supplier->>Web: Submit structured quote (unit price, MOQ, Incoterm, lead time)
    Web->>DB: INSERT quotes (status = 'pending')
    Note over DB: Admin adds normalized freight/customs estimates -> status = 'quotes_ready'

    Buyer->>Web: View Egypt vs. China side-by-side comparison table
    Buyer->>Web: Click "Accept & Contract" on winning quote
    Web->>DB: RPC accept_quote(quote_id) [Atomic Transaction]
    DB-->>Web: Create ORD-XXXX + 7 order_stages rows
    Web-->>Buyer: Redirect to /dashboard/orders/ORD-XXXX
```

### 4.2 Staged Escrow Payment & Webhook Verification Sequence

```mermaid
sequenceDiagram
    actor Buyer
    participant API as Next.js Payment API
    participant DB as Supabase PostgreSQL
    participant Paymob as Paymob Egypt API

    Buyer->>API: POST /api/payments/paymob/create-intention { orderNumber }
    API->>DB: Verify session (buyer_id) & fetch authoritative deposit_amount
    API->>Paymob: POST /v1/intention/ (amount in piasters, special_reference = orderNumber)
    Paymob-->>API: { client_secret, id }
    API-->>Buyer: { checkoutUrl }
    Buyer->>Paymob: Complete Card / Mobile Wallet payment

    Paymob->>API: POST /api/webhooks/paymob?hmac=<sig> { obj }
    API->>API: Fail-closed check PAYMOB_HMAC_SECRET + timingSafeEqual(HMAC-SHA512)
    alt Invalid HMAC
        API-->>Paymob: 401 Unauthorized
    else Valid HMAC & obj.success === true
        API->>DB: AdminClient SELECT order by order_number
        API->>DB: INSERT payments (ON CONFLICT reference DO NOTHING)
        API->>DB: UPDATE orders SET deposit_paid=true, current_stage=4
        API->>DB: UPDATE order_stages (stage 4 active)
        API-->>Paymob: 200 OK { status: "received", verified: true }
    end
```

### 4.3 Order & Escrow State Machine

```mermaid
stateDiagram-v2
    [*] --> Stage1_RFQ: Buy Request Submitted
    Stage1_RFQ --> Stage2_Quotes: Admin publishes & suppliers quote
    Stage2_Quotes --> Stage3_Sample: Buyer accepts winning quote - ORD created
    Stage3_Sample --> Stage4_DepositProduction: Sample approved & 30% Deposit confirmed
    Stage4_DepositProduction --> Stage5_Inspection: Factory marks production complete

    Stage5_Inspection --> Stage6_ShippingCustoms: QC Passed + Buyer approves balance
    Stage5_Inspection --> Disputed: QC Failed or Buyer raises dispute - Escrow Frozen

    Stage6_ShippingCustoms --> Stage7_Completed: ACID Cleared + Buyer confirms receipt
    Stage6_ShippingCustoms --> Disputed: Shortage or damage on arrival

    Disputed --> Stage6_ShippingCustoms: Admin Ruling - Mediated Discount or Release
    Disputed --> CancelledRefunded: Admin Ruling - Full Refund to Buyer

    Stage7_Completed --> [*]: Balance Released & Verified Review Unlocked
    CancelledRefunded --> [*]
```

### 4.4 Cross-Border Translated Chat Sequence

```mermaid
sequenceDiagram
    actor Buyer as Egyptian Buyer - AR
    participant UI as OrderChatDrawer
    participant Action as sendOrderMessage Action
    participant Trans as Translation API + Trade Glossary
    participant DB as Supabase PG + Realtime
    actor Supplier as Chinese Factory - ZH

    Buyer->>UI: Type Arabic message or select quick template
    UI->>Action: sendOrderMessage(orderId, text)
    Action->>DB: Verify session user participates in orderId
    Action->>Trans: Translate AR -> ZH (preserving MOQ/FOB/ACID terms)
    Trans-->>Action: translatedText (ZH)
    Action->>DB: INSERT order_messages (original_text, translated_text, sender_id=auth.uid())
    DB-->>UI: Realtime broadcast (new message)
    DB-->>Supplier: Realtime broadcast (ZH primary + AR toggle)
```

---

## 5. API, Server Actions & Repository Design

### 5.1 REST Route Handlers (11 Endpoints)

| Endpoint | Method | Auth | Request / Response Contract |
| :--- | :---: | :--- | :--- |
| `/api/payments/paymob/create-intention` | `POST` | Supabase Session (Order Owner) | Zod-validated `{ orderNumber, customer, locale }`. Derives EGP deposit server-side from locked `orders.fx_rates_snapshot` (or live FX). |
| `/api/webhooks/paymob` | `POST` | `?hmac=<SHA512>` | Fail-closed constant-time 20-field HMAC-SHA512 check, idempotency on `reference`, deposit amount validation (±1 EGP), buyer locale deep-link. |
| `/api/storage/upload` | `POST` | Session (Guest allowed for `rfq-attachments`) | MIME & size checks, order-participation check on `orderId`, private bucket upload & `documents` indexing. |
| `/api/storage/signed-url` | `GET` | Supabase Session | Generates 15-min signed URLs authorized for admins, file owners, order participants, and verified suppliers on open RFQs. |
| `/api/fx` | `GET` | Public | 6h-cached live USD/EGP/CNY rates (`open.er-api.com`) with benchmark fallback. |
| `/api/notifications` | `GET`, `PATCH` | Supabase Session | Fetches user notifications and marks single/all notifications read. |
| `/api/admin/export` | `GET` | Admin Session | RFC-4180 formula-safe UTF-8 BOM CSV exports for `orders`, `rfqs`, and `payments`. |
| `/api/cron/keepalive` | `GET` | `Authorization: Bearer <CRON_SECRET>` | Constant-time fail-closed auth; pings `companies` to keep free-tier Supabase active. |
| `/api/cron/expire-stale` | `GET`, `POST` | `Authorization: Bearer <CRON_SECRET>` | Constant-time fail-closed auth; expires stale RFQs, quotes, and expired supplier verifications. |
| `/api/openapi.json`, `/api/docs` | `GET` | Public (or Admin-only when `DISABLE_PUBLIC_API_DOCS=true`) | OpenAPI 3.1 JSON spec & Swagger UI HTML. |

### 5.2 Server Actions Inventory (24 Actions — All Implemented)

| Module | Actions | Status | Responsibility |
| :--- | :--- | :---: | :--- |
| `src/app/[locale]/auth/actions.ts` | `loginAction`, `registerAction`, `resetPasswordAction`, `logoutAction`, `switchRoleAction` | **Implemented** | Supabase Auth lifecycle, allowlisted roles (`buyer \| supplier`), guest RFQ auto-claiming on signup, dev-only demo mode. |
| `src/app/[locale]/request/new/actions.ts` | `insertBuyRequest` | **Implemented** | Zod-validated guest/auth RFQ intake, IOR card status, IP rate limit, admin + buyer notifications. |
| `src/app/[locale]/dashboard/actions.ts` | `acceptQuoteAction`, `approveInspectionAction`, `createDisputeAction`, `submitReviewAction`, `updateCustomsAction`, `sendOrderMessageAction`, `submitBankTransferProofAction` | **Implemented** | Atomic quote accept + live FX lock, Stage 5 inspection-gated balance release (`approve_order_inspection` RPC), escrow-freeze disputes, 1:1 reviews, admin/agent-only 19-digit ACID customs, rate-limited translated chat, bank proof submission. |
| `src/app/[locale]/dashboard/finance/actions.ts` | `submitTradeCreditAction` | **Implemented** | Zod-validated partner-backed trade credit pre-qualification applications. |
| `src/app/[locale]/supplier-portal/actions.ts` | `submitQuoteAction`, `scheduleVideoTourAction` | **Implemented** | Supplier quote submission and Level 2 live factory video tour booking. |
| `src/app/[locale]/admin/actions.ts` | `resolveDisputeAction`, `updateBuyRequestStatusAction`, `updateSupplierVerificationAction`, `uploadInspectionReportAction`, `confirmPaymentAction`, `adminSubmitQuoteAction`, `adminAdvanceStageAction`, `reviewTradeCreditAction` | **Implemented** | Dispute arbitration + payment ledger entry, RFQ triage, verification upgrades, QC report upload, amount-checked bank confirmation, concierge quotes, Stage 7 & audit-note guarded stage control, credit review. |

### 5.3 Repository Client Selection Policy (`src/lib/database.ts`)

| Operation Context | Required Supabase Client | Reason |
| :--- | :--- | :--- |
| User reads/writes inside RSCs or Server Actions | `createServerSupabaseClient()` (Anon + User Cookies) | Enforces PostgreSQL RLS automatically against `auth.uid()`. |
| Server-to-server webhooks (`/api/webhooks/paymob`) | `createSupabaseAdminClient()` (Service Role) | No user cookie exists; webhook must fetch `orders` by `order_number` via admin client after HMAC passes. |
| Guest Phase 0 RFQ insertion | `createSupabaseAdminClient()` (Service Role) | Allows unauthenticated lead capture while keeping `buy_requests` table locked from public PostgREST spam. |
| Admin / Cron tasks (`/api/cron/keepalive`, signup provisioning) | `createSupabaseAdminClient()` (Service Role) | Requires explicit server-side role/secret check BEFORE invoking admin client. |

---

## 6. Security & RLS Hardening Design

### 6.1 Critical Vulnerability Remediation Plan

1. **Remove Unconditional Demo Cookie Auth Bypass:**
   - Guard `marsa_demo_user` strictly behind `process.env.NODE_ENV === 'development' && process.env.ENABLE_DEMO_MODE === 'true'`.
   - Hide `RoleSwitcher` and demo 1-click login buttons whenever `NEXT_PUBLIC_DEMO_MODE !== 'true'`.
   - Enforce route-level RBAC in `src/proxy.ts` (migrated from `src/middleware.ts`) AND in each protected section's server `layout.tsx` (`admin/layout.tsx`, `supplier-portal/layout.tsx`, `dashboard/layout.tsx`).
2. **Prevent Self-Signup Admin Escalation:**
   - In `registerAction`, strictly coerce role: `const safeRole = rawRole === 'supplier' ? 'supplier' : 'buyer';`.
3. **Hardened PostgreSQL RLS Policies (Target SQL Migration):**

```sql
-- 1. Prevent users from self-elevating role or changing company_id arbitrarily
DROP POLICY IF EXISTS "Users can update their own profile" ON users;
CREATE POLICY "Users can update own safe profile fields" ON users
  FOR UPDATE
  USING (id = (SELECT auth.uid()) OR is_admin())
  WITH CHECK (
    is_admin() OR (
      id = (SELECT auth.uid())
      AND role = (SELECT u.role FROM users u WHERE u.id = (SELECT auth.uid()))
      AND company_id IS NOT DISTINCT FROM (SELECT u.company_id FROM users u WHERE u.id = (SELECT auth.uid()))
    )
  );

-- 2. Prevent suppliers from self-editing verification_level, verified_at, total_deals, avg_rating
DROP POLICY IF EXISTS "Suppliers can update their own profile" ON suppliers;
CREATE POLICY "Suppliers can update own editable fields" ON suppliers
  FOR UPDATE
  USING (company_id = get_user_company_id() OR is_admin())
  WITH CHECK (
    is_admin() OR (
      company_id = get_user_company_id()
      AND verification_level = (SELECT s.verification_level FROM suppliers s WHERE s.id = suppliers.id)
      AND verified_at IS NOT DISTINCT FROM (SELECT s.verified_at FROM suppliers s WHERE s.id = suppliers.id)
      AND total_deals = (SELECT s.total_deals FROM suppliers s WHERE s.id = suppliers.id)
      AND avg_rating = (SELECT s.avg_rating FROM suppliers s WHERE s.id = suppliers.id)
    )
  );

-- 3. Allow public directory join to active supplier companies (exposing safe fields via view or policy)
CREATE POLICY "Anyone can view active supplier companies" ON companies
  FOR SELECT
  USING (
    id = get_user_company_id()
    OR is_admin()
    OR id IN (SELECT company_id FROM suppliers WHERE active = true)
  );

-- 4. Allow verified active suppliers to read sourcing RFQs
CREATE POLICY "Verified suppliers can view sourcing requests" ON buy_requests
  FOR SELECT
  USING (
    buyer_id = (SELECT auth.uid())
    OR is_admin()
    OR (
      status IN ('sourcing', 'quotes_ready')
      AND EXISTS (
        SELECT 1 FROM suppliers
        WHERE company_id = get_user_company_id() AND active = true AND verification_level >= 1
      )
    )
  );

-- 5. Enforce sender identity on order_messages INSERT
DROP POLICY IF EXISTS "Users can insert messages into their orders" ON order_messages;
CREATE POLICY "Participants can insert own order messages" ON order_messages
  FOR INSERT
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND (
      order_id IN (
        SELECT id FROM orders
        WHERE buyer_id = (SELECT auth.uid())
           OR supplier_id IN (SELECT id FROM suppliers WHERE company_id = get_user_company_id())
      )
      OR is_admin()
    )
  );

-- 6. Enforce completed-order buyer ownership on reviews INSERT
DROP POLICY IF EXISTS "Buyers can insert reviews" ON reviews;
CREATE POLICY "Verified buyers can review completed orders" ON reviews
  FOR INSERT
  WITH CHECK (
    is_admin() OR (
      reviewer_id = (SELECT auth.uid())
      AND EXISTS (
        SELECT 1 FROM orders
        WHERE id = reviews.order_id
          AND buyer_id = (SELECT auth.uid())
          AND supplier_id = reviews.supplier_id
          AND status = 'completed'
      )
    )
  );

-- 7. Enforce order participation on disputes INSERT
DROP POLICY IF EXISTS "Users can insert disputes" ON disputes;
CREATE POLICY "Order participants can open disputes" ON disputes
  FOR INSERT
  WITH CHECK (
    raised_by = (SELECT auth.uid())
    AND (
      order_id IN (
        SELECT id FROM orders
        WHERE buyer_id = (SELECT auth.uid())
           OR supplier_id IN (SELECT id FROM suppliers WHERE company_id = get_user_company_id())
      )
      OR is_admin()
    )
  );
```

4. **Fail-Closed Constant-Time Webhook Verification (`src/lib/paymob.ts`):**
   - Return `false` (and log critical alert) whenever `PAYMOB_HMAC_SECRET` is missing in production.
   - Compare buffers using `crypto.timingSafeEqual(Buffer.from(calculatedHex, 'hex'), Buffer.from(receivedHex, 'hex'))` after validating hex length.

---

## 7. Deployment, DevOps, Observability & Testing

### 7.1 Environment Variables Configuration Matrix

| Variable | Scope | Required Phase | Description |
| :--- | :---: | :---: | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Phase 0 | Supabase project REST URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Phase 0 | Supabase anonymous key (governed by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server Only | Phase 0 | Privileged server key (webhooks, guest RFQ, cron) |
| `NEXT_PUBLIC_APP_URL` | Public | Phase 0 | Canonical origin (`https://marsa.trade` or Vercel preview) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Public | Phase 0 | Official Marsa WhatsApp Business number (replaces `201000000000`) |
| `CRON_SECRET` | Server Only | Phase 0 | Bearer secret protecting `/api/cron/keepalive` |
| `RESEND_API_KEY` | Server Only | Phase 0/1 | Transactional email alerts for new RFQs & milestones |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_ID` | Server Only | Phase 2 | Meta WhatsApp Cloud API credentials |
| `PAYMOB_SECRET_KEY` | Server Only | Phase 2 | Paymob Intention API secret key |
| `PAYMOB_HMAC_SECRET` | Server Only | Phase 2 | Paymob webhook SHA-512 HMAC secret |
| `NEXT_PUBLIC_PAYMOB_PUBLIC_KEY` | Public | Phase 2 | Paymob unified checkout public key |
| `PAYMOB_CARD_INTEGRATION_ID` | Server Only | Phase 2 | Paymob card payment method integration ID |
| `PAYMOB_WALLET_INTEGRATION_ID` | Server Only | Phase 2 | Paymob mobile wallet integration ID |
| `TRANSLATION_API_KEY` | Server Only | Phase 2 | Server-side LLM/MT key for AR ⟷ ZH ⟷ EN chat |

### 7.2 CI/CD Quality Gates
Every pull request to `main` shall run:
1. `npx tsc --noEmit` — zero TypeScript errors.
2. `npm run lint` — zero ESLint errors.
3. **i18n Parity Script** — verifies identical flattened key sets in `src/messages/ar.json` and `src/messages/en.json`.
4. **Automated Tests** — unit + integration suite (Vitest) + critical-path E2E (Playwright).
5. `npm run build` — clean Next.js Turbopack production build.

### 7.3 Observability & Operations
- **Structured Logging:** Emit JSON logs with `requestId`, `orderNumber`, `userId`, and `route` in all Server Actions and API routes.
- **Error Monitoring:** Integrate Sentry (server + client) with PII scrubbing for phone/tax numbers.
- **Database Keepalive:** Run GitHub Actions / Vercel Cron calling `GET /api/cron/keepalive` every 5 days on free-tier Supabase projects.

### 7.4 Testing Strategy

| Test Tier | Tooling | Critical Coverage |
| :--- | :--- | :--- |
| **Unit Tests** | Vitest | `verifyPaymobHmac` (valid, tampered, missing secret, malformed hex), `convertCurrency` / `getOrderFxSnapshot`, Zod schemas, 19-digit ACID validation, i18n parity. |
| **Database / RLS Integration Tests** | Supabase Local CLI + Vitest | Verify buyer cannot elevate `users.role`, supplier cannot self-edit `verification_level`, buyer cannot read another buyer's orders, reviews fail on non-completed orders, duplicate Paymob webhook `reference` is idempotent. |
| **End-to-End (E2E)** | Playwright | Both `/ar` (RTL) and `/en` (LTR) flows: guest RFQ submission, login/register role routing, quote acceptance, inspection approval, dispute freeze, print view rendering. |

### 7.5 Immediate Engineering Remediation Backlog

| Priority | Item | Target Files |
| :---: | :--- | :--- |
| **P0** | Fix 10 ESLint errors (`useId`, `toast.tsx`, `no-explicit-any`, hook purity) | `input.tsx`, `select.tsx`, `textarea.tsx`, `toast.tsx`, `order-chat-drawer.tsx`, `role-switcher.tsx`, `database.ts`, `paymob.ts`, `request/new/actions.ts` |
| **P0** | Fix guest RFQ persistence (nullable `buyer_id` + save contact info + UI error state + localize `/request/new`) | `002_hardening_and_phase0.sql`, `request/new/actions.ts`, `request/new/page.tsx` |
| **P0** | Replace `201000000000` with `NEXT_PUBLIC_WHATSAPP_NUMBER` & hide mock dashboards in Phase 0 nav | `nav.tsx`, `page.tsx`, `footer.tsx`, `error.tsx`, `request/new/page.tsx`, `suppliers/[id]/page.tsx` |
| **P0** | Harden Auth, RBAC, RLS policies, and Paymob webhook (`getOrderByNumber` admin lookup + fail-closed `timingSafeEqual` + server-side amount lookup) | `middleware.ts` → `proxy.ts`, `auth/actions.ts`, `paymob.ts`, `api/payments/**`, `api/webhooks/paymob/route.ts`, SQL migration |
| **P1** | Migrate `src/middleware.ts` → `src/proxy.ts` and remove deprecated `runtime = 'edge'` from `src/app/icon.tsx` | `src/proxy.ts`, `src/app/icon.tsx` |
| **P1** | Reconcile canonical 7 stages & enums across `constants.ts`, `deal-progress.tsx`, and SQL; wire Phase 2 dashboards/dialogs to Supabase | `constants.ts`, `deal-progress.tsx`, `dashboard/**`, `suppliers/**`, `supplier-portal/**`, `admin/**` |
