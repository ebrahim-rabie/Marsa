-- ==============================================================================
-- Migration 005: Phase 3 — Partner-Backed Trade Finance Pre-Qualification
-- ==============================================================================
-- Strictly models partner-referred working-capital / CBE Form 4 / L/C credit
-- pre-qualification applications. Marsa does NOT lend off its own balance sheet.

CREATE TABLE IF NOT EXISTS public.trade_credit_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  applicant_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  company_id UUID REFERENCES public.companies(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  facility_type TEXT NOT NULL CHECK (
    facility_type IN ('form4_working_capital', 'lc_financing', 'deferred_balance')
  ),
  requested_amount NUMERIC(14, 2) NOT NULL CHECK (requested_amount > 0),
  currency TEXT NOT NULL DEFAULT 'EGP' CHECK (currency IN ('USD', 'EGP', 'CNY')),
  tenor_days INTEGER NOT NULL DEFAULT 60 CHECK (tenor_days IN (30, 60, 90)),
  annual_revenue_band TEXT,
  commercial_reg_ref TEXT,
  supporting_doc_refs TEXT[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN ('submitted', 'under_review', 'pre_approved', 'partner_referred', 'declined')
  ),
  partner_name TEXT,
  reviewer_notes TEXT,
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trade_credit_applicant
  ON public.trade_credit_applications(applicant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_trade_credit_status
  ON public.trade_credit_applications(status, created_at DESC);

ALTER TABLE public.trade_credit_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Buyers can view own credit applications" ON public.trade_credit_applications;
CREATE POLICY "Buyers can view own credit applications"
  ON public.trade_credit_applications
  FOR SELECT
  USING (
    applicant_id = auth.uid()
    OR (company_id IS NOT NULL AND company_id = public.get_user_company_id())
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Buyers can submit own credit applications" ON public.trade_credit_applications;
CREATE POLICY "Buyers can submit own credit applications"
  ON public.trade_credit_applications
  FOR INSERT
  WITH CHECK (applicant_id = auth.uid());

DROP POLICY IF EXISTS "Admins can manage all credit applications" ON public.trade_credit_applications;
CREATE POLICY "Admins can manage all credit applications"
  ON public.trade_credit_applications
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());
