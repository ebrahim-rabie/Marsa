-- ==============================================================================
-- Marsa (مرسى) B2B Sourcing Platform — Migration 002: P0 Security Hardening & Guest RFQs
-- Database: PostgreSQL 15+ / Supabase
-- Run after: supabase/migrations/001_initial_schema.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PHASE 0 GUEST / PUBLIC RFQ SUPPORT ON buy_requests
-- ------------------------------------------------------------------------------
-- Allow unauthenticated Phase 0/1 buyers to submit leads without violating the
-- buyer_id -> users(id) foreign key constraint. Authenticated buyers still link
-- their user UUID.
ALTER TABLE buy_requests
    ALTER COLUMN buyer_id DROP NOT NULL;

ALTER TABLE buy_requests
    ADD COLUMN IF NOT EXISTS contact_name TEXT,
    ADD COLUMN IF NOT EXISTS contact_company TEXT,
    ADD COLUMN IF NOT EXISTS contact_phone TEXT,
    ADD COLUMN IF NOT EXISTS contact_email TEXT;

-- ------------------------------------------------------------------------------
-- 2. INTEGRITY & WEBHOOK IDEMPOTENCY CONSTRAINTS
-- ------------------------------------------------------------------------------
-- Prevent duplicate Paymob (or bank) payment ledger inserts on webhook retry
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_reference_unique
    ON payments(reference)
    WHERE reference IS NOT NULL;

-- Ensure at most one stage record per (order_id, stage)
DO $$ BEGIN
    ALTER TABLE order_stages
        ADD CONSTRAINT uq_order_stages_order_stage UNIQUE (order_id, stage);
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ------------------------------------------------------------------------------
-- 3. HARDENED ROW LEVEL SECURITY (RLS) POLICIES
-- ------------------------------------------------------------------------------

-- 3.1 users: Prevent non-admins from self-elevating role or reassigning company_id
DROP POLICY IF EXISTS "Users can update their own profile" ON users;
CREATE POLICY "Users can update own safe profile fields"
    ON users FOR UPDATE
    USING (id = (SELECT auth.uid()) OR is_admin())
    WITH CHECK (
        is_admin() OR (
            id = (SELECT auth.uid())
            AND role = (SELECT u.role FROM users u WHERE u.id = (SELECT auth.uid()))
            AND company_id IS NOT DISTINCT FROM (SELECT u.company_id FROM users u WHERE u.id = (SELECT auth.uid()))
        )
    );

-- 3.2 suppliers: Prevent suppliers from self-editing verification_level, verified_at, total_deals, avg_rating
DROP POLICY IF EXISTS "Suppliers can update their own profile" ON suppliers;
CREATE POLICY "Suppliers can update own editable fields"
    ON suppliers FOR UPDATE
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

-- 3.3 companies: Allow public directory queries to join active supplier company profiles
DROP POLICY IF EXISTS "Users can view their own company" ON companies;
DROP POLICY IF EXISTS "Anyone can view active supplier companies" ON companies;
CREATE POLICY "Users can view own or active supplier companies"
    ON companies FOR SELECT
    USING (
        id = get_user_company_id()
        OR is_admin()
        OR id IN (SELECT company_id FROM suppliers WHERE active = true)
    );

-- 3.4 buy_requests: Allow verified active suppliers (level >= 1) to view published RFQs
DROP POLICY IF EXISTS "Buyers can view their own requests" ON buy_requests;
DROP POLICY IF EXISTS "Verified suppliers can view sourcing requests" ON buy_requests;
CREATE POLICY "Buyers, admins, and verified suppliers can view relevant requests"
    ON buy_requests FOR SELECT
    USING (
        buyer_id = (SELECT auth.uid())
        OR is_admin()
        OR (
            status IN ('sourcing', 'quotes_ready')
            AND EXISTS (
                SELECT 1
                FROM suppliers
                WHERE company_id = get_user_company_id()
                  AND active = true
                  AND verification_level >= 1
            )
        )
    );

-- 3.5 order_messages: Enforce sender_id = auth.uid() on INSERT
DROP POLICY IF EXISTS "Users can insert messages into their orders" ON order_messages;
CREATE POLICY "Participants can insert own order messages"
    ON order_messages FOR INSERT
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

-- 3.6 reviews: Strictly lock review insertion to buyers of completed orders
DROP POLICY IF EXISTS "Buyers can insert reviews" ON reviews;
CREATE POLICY "Verified buyers can review completed orders"
    ON reviews FOR INSERT
    WITH CHECK (
        is_admin() OR (
            reviewer_id = (SELECT auth.uid())
            AND EXISTS (
                SELECT 1
                FROM orders
                WHERE id = reviews.order_id
                  AND buyer_id = (SELECT auth.uid())
                  AND supplier_id = reviews.supplier_id
                  AND status = 'completed'
            )
        )
    );

-- 3.7 disputes: Enforce order participation on dispute insertion
DROP POLICY IF EXISTS "Users can insert disputes" ON disputes;
CREATE POLICY "Order participants can open disputes"
    ON disputes FOR INSERT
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
