-- ==============================================================================
-- Marsa (مرسى) B2B Sourcing Platform — Migration 006: P0 Escrow & FX Hardening
-- Database: PostgreSQL 15+ / Supabase
-- Run after: 001..005 migrations
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ATOMIC QUOTE ACCEPTANCE WITH LIVE FX RATE SNAPSHOT LOCKING
-- ------------------------------------------------------------------------------
DROP FUNCTION IF EXISTS accept_quote(UUID);

CREATE OR REPLACE FUNCTION accept_quote(
    p_quote_id UUID,
    p_fx_snapshot JSONB DEFAULT NULL
)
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
    v_fx JSONB;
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

    UPDATE quotes SET status = 'accepted', updated_at = NOW() WHERE id = p_quote_id;
    UPDATE quotes
    SET status = 'rejected', updated_at = NOW()
    WHERE buy_request_id = v_quote.buy_request_id
      AND id <> p_quote_id
      AND status = 'pending';

    UPDATE buy_requests
    SET status = 'accepted', updated_at = NOW()
    WHERE id = v_quote.buy_request_id;

    v_total := COALESCE(NULLIF(v_quote.estimated_total, 0), v_quote.total_price);
    IF v_total <= 0 THEN
        RAISE EXCEPTION 'Quote total value must be greater than zero';
    END IF;
    v_deposit := ROUND(v_total * 0.30, 2);
    v_balance := ROUND(v_total - v_deposit, 2);
    v_commission := ROUND(v_total * 0.03, 2);
    v_fx := COALESCE(
        p_fx_snapshot,
        jsonb_build_object(
            'USD', 1.0,
            'EGP', 50.50,
            'CNY', 7.25,
            'source', 'marsa-db-default',
            'lockedAt', NOW()
        )
    );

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
        balance_released,
        fx_rates_snapshot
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
        false,
        v_fx
    )
    RETURNING id, orders.order_number INTO v_new_order_id, v_new_order_number;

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

GRANT EXECUTE ON FUNCTION accept_quote(UUID, JSONB) TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. ATOMIC PRE-SHIPMENT INSPECTION APPROVAL & BALANCE RELEASE GATE
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION approve_order_inspection(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller UUID;
    v_order RECORD;
    v_has_valid_inspection BOOLEAN;
BEGIN
    v_caller := (SELECT auth.uid());
    IF v_caller IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT * INTO v_order FROM orders WHERE id = p_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Order not found';
    END IF;

    IF v_order.buyer_id IS DISTINCT FROM v_caller AND NOT is_admin() THEN
        RAISE EXCEPTION 'Not authorized for this order';
    END IF;

    IF v_order.status = 'disputed' THEN
        RAISE EXCEPTION 'Order is frozen under an active dispute';
    END IF;

    IF v_order.status <> 'active' THEN
        RAISE EXCEPTION 'Order is not active (current status: %)', v_order.status;
    END IF;

    IF NOT v_order.deposit_paid THEN
        RAISE EXCEPTION 'Deposit must be paid before approving inspection';
    END IF;

    IF v_order.balance_released THEN
        RAISE EXCEPTION 'Balance has already been released';
    END IF;

    IF v_order.current_stage <> 5 THEN
        RAISE EXCEPTION 'Order must be at Stage 5 (Pre-Shipment Inspection) to release balance';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM inspection_reports
        WHERE order_id = p_order_id
          AND result IN ('passed', 'conditional')
    ) INTO v_has_valid_inspection;

    IF NOT v_has_valid_inspection THEN
        RAISE EXCEPTION 'A passed or conditional inspection report is required before releasing the 70%% balance';
    END IF;

    UPDATE orders
    SET balance_released = true,
        current_stage = 6,
        updated_at = NOW()
    WHERE id = p_order_id;

    INSERT INTO order_stages (order_id, stage, status, completed_at, updated_by)
    VALUES (p_order_id, 5, 'completed', NOW(), v_caller)
    ON CONFLICT (order_id, stage)
    DO UPDATE SET status = 'completed', completed_at = NOW(), updated_by = v_caller, updated_at = NOW();

    INSERT INTO order_stages (order_id, stage, status, started_at, updated_by)
    VALUES (p_order_id, 6, 'active', NOW(), v_caller)
    ON CONFLICT (order_id, stage)
    DO UPDATE SET status = 'active', started_at = NOW(), updated_by = v_caller, updated_at = NOW();

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION approve_order_inspection(UUID) TO authenticated;
