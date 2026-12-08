-- ==============================================================================
-- Marsa (مرسى) B2B Sourcing Platform — Migration 004: Storage Buckets, RLS & Realtime
-- Database: PostgreSQL 15+ / Supabase
-- Run after: 001_initial_schema.sql, 002_p0_hardening_and_guest_rfq.sql, 003_p1_rpc_and_triggers.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. PRIVATE SUPABASE STORAGE BUCKETS
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('rfq-attachments',   'rfq-attachments',   false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    ('verification-docs', 'verification-docs', false, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png']),
    ('inspection-media',  'inspection-media',  false, 20971520, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    ('trade-documents',   'trade-documents',   false, 15728640, ARRAY['application/pdf', 'image/jpeg', 'image/png']),
    ('dispute-evidence',  'dispute-evidence',  false, 15728640, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
    ('chat-attachments',  'chat-attachments',  false, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ------------------------------------------------------------------------------
-- 2. STORAGE OBJECTS RLS POLICIES (Owner / Admin Isolation)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins full access to marsa buckets" ON storage.objects;
CREATE POLICY "Admins full access to marsa buckets"
    ON storage.objects FOR ALL
    USING (
        bucket_id IN (
            'rfq-attachments', 'verification-docs', 'inspection-media',
            'trade-documents', 'dispute-evidence', 'chat-attachments'
        )
        AND is_admin()
    )
    WITH CHECK (
        bucket_id IN (
            'rfq-attachments', 'verification-docs', 'inspection-media',
            'trade-documents', 'dispute-evidence', 'chat-attachments'
        )
        AND is_admin()
    );

DROP POLICY IF EXISTS "Authenticated users manage own prefixed uploads" ON storage.objects;
CREATE POLICY "Authenticated users manage own prefixed uploads"
    ON storage.objects FOR ALL
    USING (
        bucket_id IN ('verification-docs', 'dispute-evidence', 'chat-attachments', 'trade-documents')
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
    )
    WITH CHECK (
        bucket_id IN ('verification-docs', 'dispute-evidence', 'chat-attachments', 'trade-documents')
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
    );

-- ------------------------------------------------------------------------------
-- 3. DOCUMENTS & NOTIFICATIONS RLS ADDITIONS
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Authenticated users can insert own documents" ON documents;
CREATE POLICY "Authenticated users can insert own documents"
    ON documents FOR INSERT
    WITH CHECK (
        uploaded_by = (SELECT auth.uid())
        AND (
            is_admin()
            OR company_id = get_user_company_id()
            OR order_id IN (
                SELECT id FROM orders
                WHERE buyer_id = (SELECT auth.uid())
                   OR supplier_id IN (SELECT id FROM suppliers WHERE company_id = get_user_company_id())
            )
        )
    );

-- Allow admins full management over buy_requests, supplier_verifications, and inspection_reports
DROP POLICY IF EXISTS "Admins can manage supplier verifications" ON supplier_verifications;
CREATE POLICY "Admins can manage supplier verifications"
    ON supplier_verifications FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

DROP POLICY IF EXISTS "Admins can manage inspection reports" ON inspection_reports;
CREATE POLICY "Admins can manage inspection reports"
    ON inspection_reports FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

-- ------------------------------------------------------------------------------
-- 4. SUPABASE REALTIME PUBLICATION FOR LIVE CHAT & NOTIFICATIONS
-- ------------------------------------------------------------------------------
DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE order_messages;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN undefined_object THEN null;
END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
EXCEPTION
    WHEN duplicate_object THEN null;
    WHEN undefined_object THEN null;
END $$;
