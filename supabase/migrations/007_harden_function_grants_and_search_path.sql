-- ==============================================================================
-- Marsa (مرسى) B2B Sourcing Platform — Migration 007: Function Search Path & Grants
-- Addresses Supabase Security Advisor findings 0011 & 0028.
-- ==============================================================================

ALTER FUNCTION public.update_updated_at_column() SET search_path = public;
ALTER FUNCTION public.generate_request_number() SET search_path = public;
ALTER FUNCTION public.generate_order_number() SET search_path = public;

-- Revoke PUBLIC and anon execution from authenticated-only RPCs and trigger functions
REVOKE ALL ON FUNCTION public.accept_quote(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_quote(UUID, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.approve_order_inspection(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_order_inspection(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.recompute_supplier_rating() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_supplier_completed_deals() FROM PUBLIC, anon, authenticated;
