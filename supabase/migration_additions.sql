-- ============================================================================
-- CAMPUSFIND — Incremental Migration Script for Existing Supabase Project
-- Run this in Supabase SQL Editor to add:
--   1) tags + report_tags (M:N junction table matching your reports.id type)
--   2) admin_dashboard_summary SQL View
--   3) is_admin() helper + review timestamp trigger
--   4) Full UPDATE / DELETE RLS policies for user & admin CRUD
-- ============================================================================

-- 1. Safe Admin Helper
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- 2. Tags Table + Seed
CREATE TABLE IF NOT EXISTS public.tags (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.tags (name) VALUES
  ('Urgent'),
  ('High Value'),
  ('Contains ID'),
  ('Electronics'),
  ('Fragile')
ON CONFLICT (name) DO NOTHING;

-- 3. M:N Junction Table (auto-detects whether your reports.id is BIGINT or UUID)
DO $$
DECLARE
  v_report_id_type TEXT;
BEGIN
  SELECT format_type(a.atttypid, a.atttypmod)
  INTO v_report_id_type
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'reports'
    AND a.attname = 'id'
    AND NOT a.attisdropped;

  IF v_report_id_type IS NOT NULL THEN
    EXECUTE format(
      'CREATE TABLE IF NOT EXISTS public.report_tags (
        report_id %s NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
        tag_id BIGINT NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (report_id, tag_id)
      )',
      v_report_id_type
    );
  END IF;
END $$;

-- 4. Summary View for Admin Dashboard
CREATE OR REPLACE VIEW public.admin_dashboard_summary AS
SELECT
  (SELECT COUNT(*) FROM public.reports) AS total_reports,
  (SELECT COUNT(*) FROM public.reports WHERE status = 'Pending') AS pending_reports,
  (SELECT COUNT(*) FROM public.reports WHERE status = 'Approved') AS approved_reports,
  (SELECT COUNT(*) FROM public.claims WHERE status = 'Pending') AS pending_claims;

GRANT SELECT ON public.admin_dashboard_summary TO authenticated;

-- 5. Enable RLS & Add Edit/Delete Policies
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_tags ENABLE ROW LEVEL SECURITY;

-- Reports: Users can edit/delete own Pending reports; Admins can update/delete any
DROP POLICY IF EXISTS "Users update own pending reports or admins update any" ON public.reports;
CREATE POLICY "Users update own pending reports or admins update any"
  ON public.reports FOR UPDATE TO authenticated
  USING ((auth.uid() = user_id AND status = 'Pending') OR public.is_admin())
  WITH CHECK ((auth.uid() = user_id AND status = 'Pending') OR public.is_admin());

DROP POLICY IF EXISTS "Users delete own pending reports or admins delete any" ON public.reports;
CREATE POLICY "Users delete own pending reports or admins delete any"
  ON public.reports FOR DELETE TO authenticated
  USING ((auth.uid() = user_id AND status = 'Pending') OR public.is_admin());

-- Claims: Users can edit/withdraw own Pending claims; Admins can update/delete any
DROP POLICY IF EXISTS "Users update own pending claims or admins update any" ON public.claims;
CREATE POLICY "Users update own pending claims or admins update any"
  ON public.claims FOR UPDATE TO authenticated
  USING ((auth.uid() = claimant_id AND status = 'Pending') OR public.is_admin())
  WITH CHECK ((auth.uid() = claimant_id AND status = 'Pending') OR public.is_admin());

DROP POLICY IF EXISTS "Users delete own pending claims or admins delete any" ON public.claims;
CREATE POLICY "Users delete own pending claims or admins delete any"
  ON public.claims FOR DELETE TO authenticated
  USING ((auth.uid() = claimant_id AND status = 'Pending') OR public.is_admin());

-- Tags RLS
DROP POLICY IF EXISTS "Authenticated users read tags" ON public.tags;
CREATE POLICY "Authenticated users read tags"
  ON public.tags FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage tags" ON public.tags;
CREATE POLICY "Admins manage tags"
  ON public.tags FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Report Tags M:N RLS
DROP POLICY IF EXISTS "Read report_tags for visible reports" ON public.report_tags;
CREATE POLICY "Read report_tags for visible reports"
  ON public.report_tags FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id
        AND (r.status = 'Approved' OR r.user_id = auth.uid() OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Manage report_tags for own pending reports or admin" ON public.report_tags;
CREATE POLICY "Manage report_tags for own pending reports or admin"
  ON public.report_tags FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id AND r.user_id = auth.uid() AND r.status = 'Pending'
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.reports r
      WHERE r.id = report_id AND r.user_id = auth.uid() AND r.status = 'Pending'
    )
  );
