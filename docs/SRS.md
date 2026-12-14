# Marsa (مرسى) — Software Requirements Specification (SRS)

**Document ID:** `MARSA-SRS-001`  
**Version:** `1.1.0`  
**Date:** 2026-12-14  
**Standard:** ISO/IEC/IEEE 29148 (IEEE 830)  
**Product:** Marsa (مرسى) — Managed B2B Cross-Border Sourcing Platform (Egypt 🇪🇬 ⟷ China 🇨🇳 / Egypt 🇪🇬)  
**Status:** Reconciled with `marsa-platform` (Phases P0–P3 + Security Hardening)

---

## Revision History

| Version | Date | Author | Summary of Changes |
| :--- | :--- | :--- | :--- |
| 1.0.0 | 2026-12-08 | Marsa Engineering | Initial comprehensive SRS covering Phase 0–3 scope, canonical functional/non-functional requirements, compliance constraints, and traceability against current `marsa-platform` codebase. |
| 1.1.0 | 2026-12-14 | Marsa Engineering | Reconciled traceability matrix with implemented Phases P0–P3, migration `006` escrow/FX hardening, Zod validation, IOR flag, and cross-party signed document access. |

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the complete functional, behavioral, interface, security, compliance, and non-functional requirements for **Marsa (مرسى)**, a managed B2B sourcing platform serving small and mid-sized buyers in Egypt. It serves as the single source of truth for engineering, product, operations, QA, and legal/compliance reviewers, and pairs directly with the [Software Design Specification (SDS)](./SDS.md) and [API Documentation](./API_DOCUMENTATION.md).

### 1.2 Scope
Marsa manages industrial and commercial B2B deals **from request to receipt** (*"من الطلب إلى المرسى"*), bridging Egyptian buyers (importers, wholesalers, and small factories) with independently verified Egyptian and Chinese manufacturers.

Unlike passive supplier directories that stop at introductions, Marsa controls the high-risk checkpoints where cross-border B2B deals routinely fail:
1. **Structured Demand Capture (RFQ):** Standardized product specifications, quantities, target budgets, and corridor preferences.
2. **Normalized Side-by-Side Comparison:** Comparing Egyptian local factory offers against Chinese factory offers on identical landed-cost terms (unit price, MOQ, lead time, freight, estimated customs/duties).
3. **Earned Verification (Levels 1–3):** Independent document checks, live video production-line tours, and third-party on-site audits — never sold for money.
4. **Staged Payment Protection:** Milestone-based settlement (deposit + balance released only after pre-shipment quality inspection approval) executed via licensed financial partners.
5. **Pre-Shipment Quality Inspection & Customs Coordination:** Independent QC reports (SGS/TÜV/Intertek) and Egyptian Nafeza ACID / Bill of Lading tracking.
6. **Verified-Deal Reputation & Dispute Arbitration:** Reviews locked strictly 1:1 to completed platform orders, and escrow-backed dispute mediation.

#### Delivery Phasing
- **Phase 0 (Validation — Weeks 1–4):** Bilingual landing page, live lead-capturing RFQ form, WhatsApp Business handoff, manual buyer interviews (single starter category).
- **Phase 1 (Concierge MVP — Months 1–3):** Manually orchestrated end-to-end deals (10–20 completed orders) backed by partner brokers, China sourcing agents, and third-party inspectors.
- **Phase 2 (Managed Platform — Months 3–6):** Live self-serve buyer dashboard, supplier portal, normalized quote comparison, 7-stage order tracking, document vault, chat translation, dispute workflow, and verified reviews.
- **Phase 3 (Scale & Embedded Finance — Month 6+):** Automated freight/customs integrations, working-capital / deferred trade credit, advanced analytics, and native mobile experience.

#### Explicit Out-of-Scope (Phases 0–2)
- Purchasing, owning, or warehousing inventory on Marsa's own balance sheet.
- Holding customer escrow funds directly in an unlicensed company bank account.
- Paid search placement, sponsored rankings, or purchasable verification badges.

### 1.3 Definitions, Acronyms, and Abbreviations

| Term | Definition |
| :--- | :--- |
| **ACID** | Advance Cargo Information Declaration — mandatory 19-digit Egyptian customs pre-registration number issued via Nafeza (Egyptian Customs Law No. 207 of 2020). |
| **B/L** | Bill of Lading — legal ocean/air transport document issued by a carrier detailing cargo ownership and shipment terms. |
| **CBE** | Central Bank of Egypt — regulator governing foreign exchange (FX), commercial import forms (Form 4 / نموذج 4), and payment licensing. |
| **Decree 43** | Egyptian Ministry of Trade & Industry Ministerial Decree 43/2016 requiring foreign factories exporting certain regulated consumer/finished goods to Egypt to register with GOEIC. |
| **Escrow** | Conditional staged payment arrangement held by a licensed payment/banking partner where balance disbursement is gated on buyer/inspection approval. |
| **EXW / FOB / CIF / DDP** | International Commercial Terms (Incoterms) defining cost and risk transfer points between seller and buyer. |
| **GOEIC** | General Organization for Export and Import Control (الهيئة العامة للرقابة على الصادرات والواردات) in Egypt. |
| **HMAC-SHA512** | Hash-based Message Authentication Code using SHA-512, used to verify Paymob webhook payload authenticity. |
| **IOR** | Importer of Record — the legal entity holding an Egyptian Import Card (بطاقة استيرادية) responsible for customs clearance. |
| **MOQ** | Minimum Order Quantity — minimum units required by a factory per order. |
| **Nafeza** | Egypt's National Single Window for Foreign Trade Facilitation (`nafeza.gov.eg`). |
| **PI / PO** | Proforma Invoice / Purchase Order. |
| **RBAC** | Role-Based Access Control (`buyer`, `supplier`, `admin`, `agent`). |
| **RFQ** | Request for Quotation (`buy_requests` entity, numbered `RFQ-XXXX`). |
| **RLS** | PostgreSQL Row Level Security enforcing tenant/user isolation at the database layer. |
| **RTL / LTR** | Right-to-Left (Arabic) and Left-to-Right (English) layout directionality. |

### 1.4 References
- [Marsa Startup Idea, MVP Plan & Brand Identity (EN)](../../marsa-startup-mvp-en.html)
- [Marsa Startup Idea & MVP Plan (AR)](../../startup-idea-mvp.html)
- [Marsa Software Design Specification (SDS)](./SDS.md)
- [Marsa API & Backend Documentation](./API_DOCUMENTATION.md)
- [Modular Database Schema README](../supabase/tables/README.md)

---

## 2. Overall Description

### 2.1 Product Perspective
Marsa is a cloud-hosted, bilingual web application (Next.js App Router + Supabase PostgreSQL/Auth/Storage) acting as the central orchestration layer across buyers, factories, operations staff, and licensed third-party trade service providers.

```mermaid
flowchart LR
    Buyer["Egyptian Buyer / Importer"] -->|RFQ, Quote Selection, Approvals| Marsa["Marsa Platform (Web / API)"]
    Supplier["Egyptian & Chinese Factories"] -->|Quotes, Verification Docs, Chat| Marsa
    Admin["Marsa Ops / Admin & Agents"] -->|Verification, Triage, Arbitration| Marsa
    Marsa -->|Auth, DB, Storage, RLS| Supabase["Supabase (PostgreSQL)"]
    Marsa -->|Domestic EGP / Licensed Escrow| Payment["Licensed Payment / Bank Partner"]
    Marsa -->|QC Booking & Reports| QC["3rd-Party Inspection (SGS / TUV)"]
    Marsa -->|ACID, B/L, Clearance| Logistics["Freight Forwarder & Customs Broker"]
    Marsa -->|Alerts & OTP| Comms["WhatsApp Cloud API & Resend Email"]
```

### 2.2 User Classes and Characteristics

| Role (`user_role`) | Description | Primary Goals | Technical Proficiency |
| :--- | :--- | :--- | :--- |
| **Buyer (`buyer`)** | Egyptian SME importer, wholesaler, distributor, or small factory owner. | Submit clear RFQs, compare Egypt vs. China landed costs, protect funds, receive compliant shipments on time. | Low–Medium; mobile-first, Arabic-first (Egyptian dialect in marketing, MSA in contracts), heavy WhatsApp usage. |
| **Supplier (`supplier`)** | Verified Egyptian factory (`supplier_eg`), Chinese factory (`supplier_cn`), or declared trading company/broker. | Receive serious, structured RFQs; submit competitive quotes; earn verification badges; receive guaranteed milestone payouts. | Medium; Egyptian suppliers use AR/EN, Chinese suppliers use ZH/EN and rely on WeChat/WhatsApp/translation. |
| **Admin (`admin`)** | Marsa internal operations, compliance, and arbitration team. | Triage RFQs, approve/revoke supplier verifications, advance/audit order stages, arbitrate escrow disputes, monitor GMV/commission KPIs. | High; desktop web operations console. |
| **Agent (`agent`)** | Marsa field sourcing/verification agent in Egypt or China. | Recruit factories on demand, conduct live video tours, upload verification evidence and factory quotes on behalf of suppliers. | Medium–High; mobile + desktop. |
| **Guest (Unauthenticated)** | Prospective buyer or supplier visiting public pages. | Browse landing page, public verified supplier directory, and submit an initial Phase 0/1 lead RFQ. | Low–Medium. |

### 2.3 Operating Environment
- **Client:** Modern evergreen browsers (Chrome, Safari, Edge, Firefox) on Android, iOS, Windows, and macOS; installable PWA (`manifest.webmanifest`) supporting Arabic (`ar`, RTL) and English (`en`, LTR).
- **Server Runtime:** Node.js 20+ serverless/edge-compatible deployment (Vercel or containerized Node runtime) running Next.js 16 App Router.
- **Database & Storage:** PostgreSQL 15+ managed via Supabase with Row Level Security (RLS), Supabase Auth, and Supabase Object Storage.

### 2.4 Design and Implementation Constraints
1. **Payment & Escrow Legal Compliance:** Marsa **shall not** hold buyer deposits directly in an unlicensed account. Domestic EGP staged payments must route through a CBE/FRA-licensed payment partner; cross-border Egypt→China commercial settlements must comply with CBE Form 4 / banking rules (L/C, CAD, or licensed settlement partners).
2. **Import Licensing & Customs Compliance:** Shipments entering Egypt require a valid Importer of Record (Import Card / بطاقة استيرادية), Nafeza ACID pre-registration before vessel loading, and GOEIC / Decree 43 compliance where applicable.
3. **Trust Integrity Rule (Non-Negotiable):** Verification badges and search ranking **shall never** be purchasable. Reviews **shall** be restricted strictly to completed on-platform orders. Middlemen/brokers **shall** be explicitly labeled as such (`is_middleman = true`).
4. **Arabic-First RTL Engineering:** Every layout, table, stepper, modal, and printable document must render natively in RTL (`dir="rtl"`) using CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`), with tabular numerals (`tabular-nums`) for all financial and metric values.

### 2.5 Assumptions and Dependencies
- Buyers in Egypt rely heavily on WhatsApp for operational follow-up; platform notifications must complement (not fight) WhatsApp communication.
- Cross-border translation requires a live LLM/MT provider in production (replacing the current static dictionary fallback in `src/lib/translation.ts`).
- Exchange rates (`USD/EGP/CNY`) fluctuate and must be fetched from an authoritative FX feed with explicit timestamped snapshots (`fx_rates_snapshot`) on every order.

---

## 3. Functional Requirements

Priorities: **P0** (Must-have for live operation), **P1** (Core Phase 2 platform), **P2** (Phase 3 / Enhancement).

### 3.1 Authentication, Onboarding & Access Control (`FR-AUTH`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-AUTH-01** | P0 | P2 | **Email/Password Registration:** Users shall register as `buyer` or `supplier`, providing full name, company name, phone (WhatsApp), country (`EG` or `CN`), email, and password (min 8 chars). | Creates `auth.users` account, `companies` row, `users` row, and (if supplier) `suppliers` row with `verification_level = 0`. Rejects any client-supplied role outside `{buyer, supplier}`. |
| **FR-AUTH-02** | P0 | P2 | **Email/Password Login & Role Routing:** Authenticated users shall sign in via Supabase Auth and be redirected to their role workspace (`/dashboard`, `/supplier-portal`, or `/admin`). | Invalid credentials return localized error message; valid login sets HTTP-only Supabase session cookies and redirects by database `users.role`. |
| **FR-AUTH-03** | P1 | P2 | **WhatsApp / Phone OTP Login:** Users shall optionally authenticate using a 6-digit OTP sent to their registered Egyptian/Chinese WhatsApp/SMS phone number. | OTP expires within 5 minutes, is rate-limited (max 3 requests/15 min), and validates server-side via Supabase Auth / WhatsApp verification flow. |
| **FR-AUTH-04** | P0 | P2 | **Password Reset:** Users shall request a password recovery email via `/auth/forgot-password` and complete reset via a signed recovery link. | Calls `supabase.auth.resetPasswordForEmail()` with locale-aware redirect URL and displays generic confirmation (preventing account enumeration). |
| **FR-AUTH-05** | P0 | P2 | **Strict Route & Action RBAC:** Protected routes (`/dashboard/*`, `/supplier-portal/*`, `/admin/*`) and all mutations shall enforce verified session and role authorization server-side. | Unauthenticated users redirect to `/{locale}/auth/login`. A `buyer` cannot access `/admin` or `/supplier-portal`; demo cookie bypass (`marsa_demo_user`) is disabled in production builds. |

### 3.2 Structured Buy Request / RFQ Engine (`FR-RFQ`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-RFQ-01** | P0 | P0 | **4-Step Bilingual RFQ Wizard:** Buyers (guest or authenticated) shall submit an RFQ capturing: (1) product name, category, technical specs, up to 5 reference images; (2) quantity, unit, optional min/max budget & currency (`USD`/`EGP`/`CNY`); (3) supplier preference (`both`/`egyptian`/`chinese`), target delivery date, notes; (4) contact name, company, WhatsApp phone, email, acquisition source. | Full Arabic and English UI localization via `next-intl`. Validation blocks advancing until mandatory fields pass. Reference files upload to Supabase Storage with size/MIME checks. |
| **FR-RFQ-02** | P0 | P0 | **Public & Authenticated Lead Persistence:** Submitting an RFQ shall persist the record to `buy_requests` with a unique sequential `RFQ-XXXX` identifier, supporting both logged-in buyers (`buyer_id`) and unauthenticated Phase 0/1 leads (nullable `buyer_id` + structured contact fields). | Submission succeeds against live Supabase without FK errors; returns `RFQ-XXXX` confirmation screen with deep-link to real Marsa WhatsApp Business number; triggers admin notification. |
| **FR-RFQ-03** | P1 | P2 | **RFQ Lifecycle Management:** Every RFQ shall follow the state machine: `pending` → `sourcing` → `quotes_ready` → `buyer_reviewing` → `accepted` (or `expired` / `cancelled`). | Buyers can view and cancel their own open RFQs; Admins/Agents can transition status to `sourcing` and `quotes_ready`; verified suppliers can view anonymized/published RFQs matching their categories. |

### 3.3 Supplier Directory & Verification System (`FR-SUP`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-SUP-01** | P1 | P2 | **Public Verified Directory:** Visitors shall browse active suppliers (`/suppliers`) filtered by country (`EG`/`CN`), category, minimum verification level (1–3), and direct-factory vs. broker status. | Fetches live records joined from `suppliers` and `companies` (`active = true`). Ordering is strictly algorithmic/filter-based (verification level, rating, completed deals) — never paid placement. |
| **FR-SUP-02** | P1 | P2 | **Supplier Profile Page:** `/suppliers/[id]` shall display verified company metadata, verification badge with last audit date, categories, MOQ, lead time, production capacity, middleman disclosure badge (if applicable), and verified reviews. | Returns 404 for unknown/inactive supplier IDs; reflects live DB aggregates (`avg_rating`, `total_deals`). |
| **FR-SUP-03** | P1 | P2 | **3-Tier Earned Verification Workflow:** Suppliers shall submit verification evidence via `/supplier-portal/verification`: Level 1 (commercial register, tax card, business license), Level 2 (scheduled live video factory tour + sample check), Level 3 (third-party on-site audit PDF from SGS/TÜV/Intertek issued within 12 months). | Uploaded documents persist in Supabase Storage & `documents` table; tour bookings persist in `supplier_verifications`. **Only `admin`/`agent`** can update `suppliers.verification_level` and `verified_at`. |
| **FR-SUP-04** | P1 | P2 | **Verification Expiry & Revocation:** Verification records shall carry an `expires_at` date and allow admin revocation upon document expiry or material dispute. | Expired or revoked audits automatically downgrade displayed `verification_level` and log an audit note. |

### 3.4 Normalized Quote Submission & Side-by-Side Comparison (`FR-QTE`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-QTE-01** | P1 | P2 | **Supplier Quote Submission:** Verified suppliers (or Marsa agents on their behalf) shall submit structured quotes against matching RFQs including unit price, currency, MOQ, total price, lead time (days), Incoterm (`EXW`/`FOB`/`CIF`/`DDP`), shipping method, sample availability/cost, payment terms, validity date, and attachments. | Persists to `quotes` with `status = 'pending'`; validates `unit_price >= 0`, `total_price >= 0`, and `supplier_id` ownership. |
| **FR-QTE-02** | P0 | P1/P2 | **Egypt vs. China Landed-Cost Comparison Table:** Buyers shall compare 2–5 shortlisted quotes for a single RFQ side-by-side on identical normalized terms, showing origin country, verification badge, unit price, MOQ, lead time, estimated freight, estimated Egyptian customs/duties, and **Estimated Landed Total** in both original currency and EGP equivalent. | Clearly highlights local fast-turnaround vs. import cost-savings trade-offs; displays disclaimer that freight/customs/FX figures are estimates subject to confirmation. |
| **FR-QTE-03** | P1 | P2 | **Sample Request & Quote Acceptance:** Buyers shall request a paid pre-production sample or accept a winning quote directly from the comparison table. | Accepting a quote atomically marks the winning quote `accepted`, marks competing quotes `rejected`, updates `buy_requests.status = 'accepted'`, creates an `orders` record (`ORD-XXXX`), and seeds 7 rows in `order_stages`. |

### 3.5 Canonical 7-Stage Deal & Order Lifecycle (`FR-ORD`)

> **Canonical Reconciliation Requirement:** Current codebase files define inconsistent 7-stage labels across `marsa-startup-mvp-en.html`, `src/lib/constants.ts`, and `src/components/ui/deal-progress.tsx`. All UI, API, and database logic **shall** standardize on the single canonical 7-stage lifecycle below:

| Stage | Canonical Name (EN) | Canonical Name (AR) | Owner | Exit Gate |
| :---: | :--- | :--- | :--- | :--- |
| **1** | Buy Request & Spec Lock | طلب الشراء وتثبيت المواصفات | Buyer / Marsa | RFQ approved & published |
| **2** | Verified Quotes & Selection | العروض الموثّقة والاختيار | Marsa / Buyer | Winning quote accepted |
| **3** | Sample & Factory Check | العينة والتحقق من المصنع | Supplier / Marsa | Sample approved & contract signed |
| **4** | Deposit & Production | إيداع الضمان والتصنيع | Payment Partner / Supplier | 30% deposit confirmed; production finished |
| **5** | Pre-Shipment Inspection | الفحص الميداني قبل الشحن | 3rd-Party Inspector / Buyer | Inspection report passed & buyer approves balance |
| **6** | Shipping & Customs (ACID) | الشحن والتخليص الجمركي | Broker / Forwarder | ACID cleared, cargo delivered to warehouse |
| **7** | Receipt, Settlement & Review | الاستلام والتسوية والتقييم | Buyer / Marsa | Final receipt confirmed, balance released, review unlocked |

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-ORD-01** | P1 | P2 | **Order Tracking Detail View:** `/dashboard/orders/[id]` shall display live order metadata, canonical 7-stage progress tracker (`order_stages`), financial breakdown (total, 30% deposit, 70% balance, fees), FX rate snapshot, inspection report, customs tracker, and action controls. | Data loads from Supabase `orders` + related tables; unauthorized users receive 403/404. |
| **FR-ORD-02** | P1 | P2 | **Audited Stage Transitions:** Every stage transition shall record `started_at`, `completed_at`, `notes`, and `updated_by` in `order_stages` and update `orders.current_stage`. | Invalid stage skips (e.g., advancing past Stage 5 without inspection approval) are rejected unless performed by an `admin` with mandatory audit note. |

### 3.6 Staged Escrow Payments & FX Snapshot (`FR-PAY`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-PAY-01** | P0 | P2 | **Authenticated Payment Intention Creation:** `POST /api/payments/paymob/create-intention` shall require an authenticated session matching the order's `buyer_id`, derive `amountEgp` server-side from the authoritative `orders` row (never trusting client-supplied amounts), and initialize checkout via the licensed payment partner. | Rejects unauthenticated calls (401), wrong-user orders (403), or already-paid deposits (409). |
| **FR-PAY-02** | P0 | P2 | **Cryptographic Webhook Processing & Idempotency:** `POST /api/webhooks/paymob` shall fail-closed if `PAYMOB_HMAC_SECRET` is unset, verify HMAC-SHA512 using constant-time comparison (`crypto.timingSafeEqual`), query the order using the service-role client, ensure idempotency on `payments.reference` (transaction ID), record the `payments` ledger entry, mark `deposit_paid = true`, and advance order stage. | Rejects invalid/missing HMAC with 401; duplicate webhook deliveries do not create duplicate payment rows or double-advance stages. |
| **FR-PAY-03** | P0 | P1/P2 | **Cross-Border Settlement Compatibility:** For China import orders (`supplier_cn`), the system shall support recording off-gateway bank transfers / Form 4 / L/C / partner escrow proofs verified by Admin, in addition to domestic EGP gateway payments. | Admins can record verified bank/partner settlement references into `payments` with supporting receipt document links. |
| **FR-PAY-04** | P1 | P2 | **FX Rate Snapshot Locking:** On order creation, the platform shall persist an immutable indicative FX snapshot (`USD`/`EGP`/`CNY` + timestamp + source) in `orders.fx_rates_snapshot`. | Displayed consistently on Order Detail and printable PO/Proforma documents. |

### 3.7 Pre-Shipment Quality Inspection (`FR-QC`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-QC-01** | P1 | P2 | **Inspection Report Ingestion:** Admins/Inspectors shall upload structured inspection results (`inspector`, `inspection_date`, `result`: `passed | failed | conditional`, `total_units`, `defective_units`, photo gallery URLs, PDF report URL, notes) into `inspection_reports`. | Automatically calculates defect rate `((defective_units / total_units) * 100)` and notifies the buyer. |
| **FR-QC-02** | P0 | P2 | **Buyer Approval Gate:** The buyer shall review the inspection report and explicitly either **Approve & Authorize Balance Release** (advancing to Stage 6) or **Raise a Dispute** (freezing escrow). | Balance release cannot be triggered before inspection approval or admin arbitration ruling. |

### 3.8 Egyptian Customs (Nafeza ACID) & Logistics Tracking (`FR-LOG`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-LOG-01** | P1 | P2 | **ACID & Shipment Persistence:** Authorized operations staff (and brokers/admins) shall update and persist `acid_number` (validated 19-digit Nafeza format), `port_of_entry` (`alexandria`, `sokhna`, `portsaid`, `damietta`, `cairo_cargo`), `bl_number`, `shipping_carrier`, and `customs_status` (`acid_issued` → `in_transit` → `arrived_port` → `under_inspection` → `cleared`) on `orders`. | Changes persist to PostgreSQL via validated server action/API; buyers have read-only visibility with copy-to-clipboard actions and Nafeza portal link. |

### 3.9 Cross-Border Negotiation Chat (`FR-CHAT`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-CHAT-01** | P1 | P2 | **Order-Scoped Persistent Chat:** Buyers, assigned suppliers, and Marsa admins shall exchange messages scoped strictly to an `order_id`, persisted in `order_messages` with real-time delivery (Supabase Realtime). | Users can only read/write messages for orders they participate in; `sender_id` and `sender_role` are enforced server-side from session. |
| **FR-CHAT-02** | P1 | P2 | **Bilingual/Trilingual Auto-Translation (AR ⟷ ZH ⟷ EN):** Outbound messages shall be translated server-side via a configured translation/LLM service (with trade-terminology glossary support for MOQ, FOB, ACID, Escrow, Samples) and store both `original_text` and `translated_text`. | Users can toggle between translated text and original text on every message; quick-reply trade templates remain available. |

### 3.10 Trade Document Vault & Printable Certificates (`FR-DOC`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-DOC-01** | P1 | P2 | **Dynamic Printable Trade Documents:** `/dashboard/orders/[id]/document?type={po|proforma|escrow}` shall render print-ready Purchase Orders, Proforma Invoices, and Escrow Deposit Certificates populated dynamically from live `orders`, `companies`, `suppliers`, and `payments` data. | Supports clean `@media print` / Save-to-PDF rendering in both Arabic (RTL) and English (LTR). |
| **FR-DOC-02** | P1 | P2 | **Document Storage & Access Control:** All uploaded contracts, invoices, B/L, ACID certificates, commercial registers, and audit reports shall be stored in private Supabase Storage buckets with signed time-limited URLs and indexed in `documents`. | Only order participants, owning company members, or admins can generate download URLs. |

### 3.11 Dispute Arbitration & Escrow Freeze (`FR-DSP`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-DSP-01** | P1 | P2 | **Dispute Filing & Escrow Freeze:** Buyers (or suppliers) shall submit a dispute on an active order via `/dashboard/disputes/new` specifying canonical `dispute_type` (`quality`, `quantity`, `delay`, `wrong_item`, `other`), detailed description, and uploaded evidence photos/PDFs. | Inserts row in `disputes` (`status = 'open'`), sets `orders.status = 'disputed'`, freezes balance release, and alerts Marsa Admin immediately. |
| **FR-DSP-02** | P1 | P2 | **Admin Arbitration Ruling:** Admins shall review frozen disputes and execute one of three formal rulings: (1) full refund to buyer, (2) mediated partial settlement/discount, or (3) reject dispute & release balance to supplier, with mandatory written rationale. | Updates `disputes.status = 'resolved'`, `resolution`, `resolved_at`, updates `orders.status`, logs settlement entry in `payments`, and notifies both parties. |

### 3.12 Verified-Deal Reviews (`FR-REV`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-REV-01** | P1 | P2 | **Completed-Order-Only Reviews:** Only the `buyer_id` of an order with `status = 'completed'` shall submit a single review (`UNIQUE(order_id)`) containing overall rating (1–5), quality, communication, delivery sub-ratings, and bilingual comments. | Enforced at both API and PostgreSQL RLS/trigger level; inserting a review automatically recalculates `suppliers.avg_rating` and `suppliers.total_deals`. |

### 3.13 Notifications (`FR-NTF`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-NTF-01** | P1 | P2 | **Event-Driven Multilingual Notifications:** Key lifecycle events (new RFQ, quote submitted, deposit confirmed, inspection uploaded, customs status updated, dispute opened/resolved, new chat message) shall create records in `notifications` (`in_app`) and dispatch WhatsApp/Email alerts where configured. | Bilingual `title`/`title_ar` and `body`/`body_ar`; users can mark notifications read. |

### 3.14 Admin Operations Console (`FR-ADM`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-ADM-01** | P1 | P2 | **Live Operations Dashboard:** `/admin` shall display real-time aggregated KPIs (Total GMV, Active Deals, Sourcing Pipeline, Pending Inspections, Total Commission Earned), 7-stage pipeline counts, active orders table, verification approval queue, and urgent disputes queue. | Accessible strictly to `role = 'admin'`; all metrics derived via database queries (zero hardcoded mock KPIs). |

### 3.15 Internationalization, Accessibility & SEO (`FR-I18N`)

| ID | Priority | Phase | Requirement | Acceptance Criteria |
| :--- | :---: | :---: | :--- | :--- |
| **FR-I18N-01** | P0 | P0 | **Full AR/EN Coverage:** All public and authenticated pages (including `/request/new`) shall consume `next-intl` translation dictionaries with zero untranslated hardcoded strings. | `ar.json` and `en.json` maintain 100% key parity enforced in CI. |
| **FR-I18N-02** | P0 | P0 | **SEO & PWA Compliance:** Public routes (`/ar`, `/en`, `/suppliers`, `/request/new`, `/about`, `/terms`) shall expose dynamic `sitemap.xml` with `hreflang` alternates, `robots.txt` blocking `/api/`, `/*/admin`, `/*/dashboard`, and `/*/supplier-portal`, and a valid PWA manifest. | Validated via Lighthouse and Next.js metadata routes. |

---

## 4. External Interface Requirements

### 4.1 User Interfaces
- **Design System:** Harbor Petrol (`#0F4C5C`), Signal Yellow (`#F2B01E` — reserved exclusively for Marsa-controlled checkpoints and primary CTAs), Deep Tide (`#0A2F38`), Sea Mist (`#F3F7F6`), Steel (`#465A60`), Verified Green (`#1B7A50`), Alert Red (`#B42318`).
- **Typography:** `Reem Kufi` + `IBM Plex Sans Arabic` (Arabic); `Bricolage Grotesque` + `IBM Plex Sans` (English); `font-variant-numeric: tabular-nums` on all prices, quantities, and IDs.
- **Navigation Strategy by Phase:** During Phase 0/1, unfinished dashboards and demo switchers must be hidden from public navigation so prospective buyers only encounter working flows.

### 4.2 Software & External Service Interfaces

| External System | Protocol / Auth | Direction | Purpose |
| :--- | :--- | :--- | :--- |
| **Supabase Auth & PostgREST** | HTTPS / JWT + Service Role Key | Bidirectional | Identity management, relational data persistence, RLS enforcement, Realtime chat. |
| **Supabase Storage** | HTTPS / Signed URLs | Bidirectional | Private storage for RFQ images, verification licenses, inspection photos, B/L, ACID PDFs, dispute evidence. |
| **Paymob Egypt (Intention API)** | HTTPS REST / Bearer Secret + HMAC-SHA512 | Bidirectional | Domestic EGP card/wallet checkout (`POST /v1/intention/`) and transaction webhooks (`/api/webhooks/paymob`). |
| **WhatsApp Cloud API (Meta)** | HTTPS REST / Bearer Token | Outbound / Inbound | Buyer/supplier notifications, OTP verification, and concierge support handoff. |
| **Resend Email API** | HTTPS REST / API Key | Outbound | Transactional emails (RFQ confirmations, quotes ready, inspection reports, dispute rulings). |
| **Translation API (LLM / Cloud MT)** | HTTPS REST / Server API Key | Outbound | Real-time Arabic ⟷ Mandarin Chinese ⟷ English trade chat translation. |
| **Cron Scheduler (Vercel / GitHub Actions)** | HTTPS GET / `Bearer CRON_SECRET` | Inbound | Periodic database keepalive (`/api/cron/keepalive`) and future RFQ expiration / verification expiry jobs. |

---

## 5. Non-Functional Requirements

| ID | Category | Requirement & Measurable Target |
| :--- | :--- | :--- |
| **NFR-PERF-01** | Performance | Public SSR pages (`/ar`, `/en`, `/suppliers`) shall achieve LCP ≤ 2.5s and TTFB ≤ 600ms on 4G mobile networks in Egypt. |
| **NFR-PERF-02** | Performance | API endpoints and Server Actions shall respond within P95 ≤ 800ms (excluding external third-party payment/translation calls, capped at 10s timeout). |
| **NFR-SEC-01** | Security | All database tables shall enforce PostgreSQL RLS with **least-privilege column/row protection** (preventing self-elevation of `users.role` or `suppliers.verification_level`). |
| **NFR-SEC-02** | Security | All secrets (`SUPABASE_SERVICE_ROLE_KEY`, `PAYMOB_SECRET_KEY`, `PAYMOB_HMAC_SECRET`, `CRON_SECRET`) shall reside strictly in server environment variables; webhooks shall fail-closed when secrets are absent and verify signatures in constant time. |
| **NFR-SEC-03** | Security | File uploads shall enforce MIME-type allowlists (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), max size limits (10 MB per standard upload), and private bucket storage. |
| **NFR-SEC-04** | Security | All forms and API routes shall validate and sanitize inputs with schema validation (e.g., Zod) and rate-limit auth/RFQ/payment endpoints to prevent abuse. |
| **NFR-REL-01** | Reliability | Target ≥ 99.5% monthly uptime for web & API routes; payment webhooks shall be strictly idempotent and log failures for retry/reconciliation. |
| **NFR-REL-02** | Reliability | Database backups shall run daily (point-in-time recovery on production Supabase tier) with RPO ≤ 24h and RTO ≤ 4h. |
| **NFR-ACC-01** | Accessibility | UI shall meet WCAG 2.1 Level AA color contrast (already verified ≥ 5.0:1 across brand palette), keyboard navigation, semantic landmarks, and screen-reader labels. |
| **NFR-MNT-01** | Maintainability | Zero TypeScript (`tsc --noEmit`) errors, zero ESLint errors, unified domain enums/constants shared between SQL and TypeScript, and automated CI checks on PRs. |
| **NFR-CMP-01** | Compliance | Comply with Egypt Personal Data Protection Law No. 151/2020 (consent, data minimization, secure storage), Nafeza Law No. 207/2020, and CBE/FRA rules prohibiting unlicensed holding of third-party funds. |

---

## 6. Release Roadmap & Requirements Traceability Matrix

| Requirement Group | Target Phase | Current Codebase Status (`marsa-platform` v1.1) | Remaining Operational / Phase 3 Gaps |
| :--- | :---: | :--- | :--- |
| **FR-I18N** (Landing, i18n, SEO, PWA) | Phase 0 | **Implemented** | Replace default `https://marsa.trade` with cleared production domain and live `NEXT_PUBLIC_WHATSAPP_NUMBER`. |
| **FR-RFQ** (Buy Request Submission) | Phase 0 | **Implemented** (Zod validated, guest + auth, IOR flag, guest auto-claim on signup) | Confirm final starter category & test creditable sourcing fee in Phase 0/1 interviews. |
| **FR-AUTH** (Auth, OTP, Reset, RBAC) | Phase 2 | **Implemented** (`proxy.ts` RBAC, password reset, dev-only demo mode) | **FR-AUTH-03** WhatsApp / Phone OTP login not yet built. |
| **FR-SUP** (Directory & Verification) | Phase 2 | **Implemented** (URL filters, live Supabase directory, 3-tier verification + daily expiry cron) | Recruit and verify first real Egyptian & Chinese factories. |
| **FR-QTE** (Quotes & Side-by-Side Table) | Phase 2 | **Implemented** (supplier + admin concierge quotes, atomic `accept_quote` RPC + live FX lock) | None in code; calibrate landed-cost estimates against real broker invoices. |
| **FR-ORD** (7-Stage Order Lifecycle) | Phase 2 | **Implemented** (unified 7 stages, Stage 7 completion & audit-note guards) | Execute first 10 real end-to-end deals. |
| **FR-PAY** (Escrow & Paymob) | Phase 2 | **Implemented** (auth + locked FX EGP amount, fail-closed HMAC-SHA512, amount validation, Bank/Form 4 proof workflow) | Activate live Paymob merchant keys & complete CBE/FRA legal review. |
| **FR-QC** (Inspection Reports) | Phase 2 | **Implemented** (admin upload, `approve_order_inspection` RPC + Stage 5 / passed-report gate, signed report links) | Sign MoU with 3rd-party inspection partner (SGS / TÜV / Intertek). |
| **FR-LOG** (Nafeza ACID & Customs) | Phase 2 | **Implemented** (admin/agent-only updates, 19-digit ACID & port validation, read-only buyer view) | Automated external Nafeza/carrier API feeds (Phase 3). |
| **FR-CHAT** (Cross-Border Chat) | Phase 2 | **Implemented** (Supabase Realtime, company-country language resolution, Gemini/OpenAI adapter, rate limiting, safe `null` fallback) | Configure live `GEMINI_API_KEY` or `TRANSLATION_API_KEY` in production. |
| **FR-DOC** (Printable Docs & Vault) | Phase 2 | **Implemented** (404 on missing orders, no fake sample defaults, cross-party signed URLs & UI viewers) | Draft formal bilingual legal contract template with Egyptian counsel. |
| **FR-DSP** (Dispute Arbitration) | Phase 2 | **Implemented** (escrow freeze, custom settlement/refund amount + `payments` ledger entry) | Publish formal arbitration SLA policy. |
| **FR-REV** (Verified Reviews) | Phase 2 | **Implemented** (completed-order RLS & 1:1 unique constraint, auto rating/deal triggers) | None in code. |
| **FR-NTF** (Notifications) | Phase 2 | **Implemented** (`ToastProvider`, in-app bell, Resend email & Meta WhatsApp Cloud adapters) | Configure live `RESEND_API_KEY` and Meta WhatsApp Cloud credentials. |
| **FR-ADM** (Admin Console & Analytics) | Phase 2–3 | **Implemented** (live KPIs, corridor analytics, formula-safe CSV export, trade finance review) | Add Sentry error monitoring & Supabase local RLS integration test suite. |
