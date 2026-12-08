-- ==============================================================================
-- Marsa (مرسى) B2B Sourcing Platform — Migration 003: Atomic RPC & Aggregate Triggers
-- Database: PostgreSQL 15+ / Supabase
-- Run after: 001_initial_schema.sql and 002_p0_hardening_and_guest_rfq.sql
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ATOMIC QUOTE ACCEPTANCE -> ORDER & 7 STAGES CREATION RPC
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION accept_quote(p_quote_id UUID)
RETURNS TABLE(order_id UUID, order_number TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_quote RECORD;
    v_rfq RECORD;
    v_caller UUID;
    v_total NUMERIC;
    v_deposit NUMERIC;
    v_balance NUMERIC;
    v_commission NUMERIC;
    v_new_order_id UUID;
    v_new_order_number TEXT;
    v_stage INT;
BEGIN
    v_caller := (SELECT auth.uid());
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT * INTO v_quote FROM quotes WHERE id = p_quote_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Quote not found';
    END IF;

    IF v_quote.status <> 'pending' THEN
        RAISE EXCEPTION 'Quote is no longer pending (current status: %)', v_quote.status;
    END IF;

    SELECT * INTO v_rfq FROM buy_requests WHERE id = v_quote.buy_request_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Associated buy request not found';
    END IF;

    IF v_rfq.buyer_id IS DISTINCT FROM v_caller AND NOT is_admin() THEN
        RAISE EXCEPTION 'Not authorized to accept quotes for this buy request';
    END IF;

    -- 1. Accept winning quote & reject sibling pending quotes
    UPDATE quotes SET status = 'accepted', updated_at = NOW() WHERE id = p_quote_id;
    UPDATE quotes
    SET status = 'rejected', updated_at = NOW()
    WHERE buy_request_id = v_quote.buy_request_id
      AND id <> p_quote_id
      AND status = 'pending';

    -- 2. Mark buy request accepted
    UPDATE buy_requests
    SET status = 'accepted', updated_at = NOW()
    WHERE id = v_quote.buy_request_id;

    -- 3. Calculate staged financials (30% deposit / 70% balance / 3% commission)
    v_total := COALESCE(NULLIF(v_quote.estimated_total, 0), v_quote.total_price);
    IF v_total <= 0 THEN
        RAISE EXCEPTION 'Quote total value must be greater than zero';
    END IF;
    v_deposit := ROUND(v_total * 0.30, 2);
    v_balance := ROUND(v_total - v_deposit, 2);
    v_commission := ROUND(v_total * 0.03, 2);

    -- 4. Create contracted order starting at Stage 3 (Sample & Factory Check)
    INSERT INTO orders (
        buy_request_id,
        quote_id,
        buyer_id,
        supplier_id,
        total_value,
        currency,
        commission_rate,
        commission_amount,
        current_stage,
        status,
        deposit_amount,
        deposit_paid,
        balance_amount,
        balance_released
    )
    VALUES (
        v_quote.buy_request_id,
        v_quote.id,
        COALESCE(v_rfq.buyer_id, v_caller),
        v_quote.supplier_id,
        v_total,
        v_quote.currency,
        0.03,
        v_commission,
        3,
        'active',
        v_deposit,
        false,
        v_balance,
        false
    )
    RETURNING id, orders.order_number INTO v_new_order_id, v_new_order_number;

    -- 5. Seed canonical 7 order stages (stages 1-2 completed, stage 3 active, 4-7 pending)
    FOR v_stage IN 1..7 LOOP
        INSERT INTO order_stages (
            order_id,
            stage,
            status,
            started_at,
            completed_at,
            updated_by
        )
        VALUES (
            v_new_order_id,
            v_stage,
            CASE
                WHEN v_stage < 3 THEN 'completed'::order_stage_status
                WHEN v_stage = 3 THEN 'active'::order_stage_status
                ELSE 'pending'::order_stage_status
            END,
            CASE WHEN v_stage <= 3 THEN NOW() ELSE NULL END,
            CASE WHEN v_stage < 3 THEN NOW() ELSE NULL END,
            v_caller
        )
        ON CONFLICT (order_id, stage) DO NOTHING;
    END LOOP;

    RETURN QUERY SELECT v_new_order_id, v_new_order_number;
END;
$$;

GRANT EXECUTE ON FUNCTION accept_quote(UUID) TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. AUTOMATIC SUPPLIER RATING AGGREGATION TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION recompute_supplier_rating()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_supplier_id UUID;
BEGIN
    v_supplier_id := COALESCE(NEW.supplier_id, OLD.supplier_id);

    UPDATE suppliers
    SET avg_rating = COALESCE(
        (SELECT ROUND(AVG(rating)::NUMERIC, 2) FROM reviews WHERE supplier_id = v_supplier_id),
        0.00
    ),
    updated_at = NOW()
    WHERE id = v_supplier_id;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recompute_supplier_rating ON reviews;
CREATE TRIGGER trg_recompute_supplier_rating
    AFTER INSERT OR UPDATE OR DELETE ON reviews
    FOR EACH ROW
    EXECUTE FUNCTION recompute_supplier_rating();

-- ------------------------------------------------------------------------------
-- 3. AUTOMATIC SUPPLIER COMPLETED DEALS COUNTER TRIGGER
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sync_supplier_completed_deals()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
        UPDATE suppliers
        SET total_deals = (
            SELECT COUNT(*) FROM orders WHERE supplier_id = NEW.supplier_id AND status = 'completed'
        ),
        updated_at = NOW()
        WHERE id = NEW.supplier_id;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_supplier_completed_deals ON orders;
CREATE TRIGGER trg_sync_supplier_completed_deals
    AFTER INSERT OR UPDATE OF status ON orders
    FOR EACH ROW
    EXECUTE FUNCTION sync_supplier_completed_deals();
