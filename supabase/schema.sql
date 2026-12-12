-- ============================================================================
-- CAMPUSFIND — Complete 3NF PostgreSQL Schema, RLS Policies, View & Trigger
-- Save in supabase/schema.sql (and include in Appendix A documentation)
-- ============================================================================

-- 1. PROFILES (1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  school_id TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. CATEGORIES (Lookup table for report classification)
CREATE TABLE IF NOT EXISTS public.categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. REPORTS (Lost and Found item submissions)
CREATE TABLE IF NOT EXISTS public.reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category_id BIGINT NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  report_type TEXT NOT NULL CHECK (report_type IN ('Lost', 'Found')),
  item_name TEXT NOT NULL CHECK (char_length(trim(item_name)) >= 2),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 5),
  location TEXT NOT NULL CHECK (char_length(trim(location)) >= 2),
  event_date DATE NOT NULL CHECK (event_date <= CURRENT_DATE),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. CLAIMS (Ownership claim requests on approved Found reports)
CREATE TABLE IF NOT EXISTS public.claims (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id BIGINT NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  claimant_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  proof_description TEXT NOT NULL CHECK (char_length(trim(proof_description)) >= 5),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (report_id, claimant_id)
);

-- 5. TAGS (Descriptive labels for reports)
CREATE TABLE IF NOT EXISTS public.tags (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. REPORT_TAGS (M:N Junction Table: reports <-> tags)
CREATE TABLE IF NOT EXISTS public.report_tags (
  report_id BIGINT NOT NULL REFERENCES public.reports(id) ON DELETE CASCADE,
  tag_id BIGINT NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (report_id, tag_id)
);

-- ============================================================================
-- HELPER FUNCTION & TRIGGERS
-- ============================================================================

-- Safe admin role check without recursive RLS evaluation
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Automatically create a profiles row when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, school_id, role)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), 'Campus User'),
    NEW.raw_user_meta_data->>'school_id',
    'user'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Automatically stamp reviewed_by and reviewed_at when a claim leaves Pending
CREATE OR REPLACE FUNCTION public.set_claim_review_metadata()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('Approved', 'Rejected') THEN
    NEW.reviewed_by := auth.uid();
    NEW.reviewed_at := NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_claims_review_metadata ON public.claims;
CREATE TRIGGER trg_claims_review_metadata
  BEFORE UPDATE ON public.claims
  FOR EACH ROW EXECUTE FUNCTION public.set_claim_review_metadata();

-- ============================================================================
-- SQL VIEW FOR ADMIN SUMMARY DASHBOARD
-- ============================================================================

CREATE OR REPLACE VIEW public.admin_dashboard_summary AS
SELECT
  (SELECT COUNT(*) FROM public.reports) AS total_reports,
  (SELECT COUNT(*) FROM public.reports WHERE status = 'Pending') AS pending_reports,
  (SELECT COUNT(*) FROM public.reports WHERE status = 'Approved') AS approved_reports,
  (SELECT COUNT(*) FROM public.claims WHERE status = 'Pending') AS pending_claims;

GRANT SELECT ON public.admin_dashboard_summary TO authenticated;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES ON ALL TABLES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_tags ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS "Users read own profile or admins read all" ON public.profiles;
CREATE POLICY "Users read own profile or admins read all"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- CATEGORIES
DROP POLICY IF EXISTS "Authenticated users read categories" ON public.categories;
CREATE POLICY "Authenticated users read categories"
  ON public.categories FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage categories" ON public.categories;
CREATE POLICY "Admins manage categories"
  ON public.categories FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- REPORTS
DROP POLICY IF EXISTS "Read approved, own, or admin reports" ON public.reports;
CREATE POLICY "Read approved, own, or admin reports"
  ON public.reports FOR SELECT TO authenticated
  USING (status = 'Approved' OR auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Users insert own reports" ON public.reports;
CREATE POLICY "Users insert own reports"
  ON public.reports FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own pending reports or admins update any" ON public.reports;
CREATE POLICY "Users update own pending reports or admins update any"
  ON public.reports FOR UPDATE TO authenticated
  USING ((auth.uid() = user_id AND status = 'Pending') OR public.is_admin())
  WITH CHECK ((auth.uid() = user_id AND status = 'Pending') OR public.is_admin());

DROP POLICY IF EXISTS "Users delete own pending reports or admins delete any" ON public.reports;
CREATE POLICY "Users delete own pending reports or admins delete any"
  ON public.reports FOR DELETE TO authenticated
  USING ((auth.uid() = user_id AND status = 'Pending') OR public.is_admin());

-- CLAIMS
DROP POLICY IF EXISTS "Read own claims or admins read all" ON public.claims;
CREATE POLICY "Read own claims or admins read all"
  ON public.claims FOR SELECT TO authenticated
  USING (auth.uid() = claimant_id OR public.is_admin());

DROP POLICY IF EXISTS "Users insert own claims" ON public.claims;
CREATE POLICY "Users insert own claims"
  ON public.claims FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = claimant_id);

DROP POLICY IF EXISTS "Users update own pending claims or admins update any" ON public.claims;
CREATE POLICY "Users update own pending claims or admins update any"
  ON public.claims FOR UPDATE TO authenticated
  USING ((auth.uid() = claimant_id AND status = 'Pending') OR public.is_admin())
  WITH CHECK ((auth.uid() = claimant_id AND status = 'Pending') OR public.is_admin());

DROP POLICY IF EXISTS "Users delete own pending claims or admins delete any" ON public.claims;
CREATE POLICY "Users delete own pending claims or admins delete any"
  ON public.claims FOR DELETE TO authenticated
  USING ((auth.uid() = claimant_id AND status = 'Pending') OR public.is_admin());

-- TAGS
DROP POLICY IF EXISTS "Authenticated users read tags" ON public.tags;
CREATE POLICY "Authenticated users read tags"
  ON public.tags FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage tags" ON public.tags;
CREATE POLICY "Admins manage tags"
  ON public.tags FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- REPORT_TAGS (M:N)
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

-- ============================================================================
-- SEED DATA (CATEGORIES & TAGS)
-- ============================================================================

INSERT INTO public.categories (name) VALUES
  ('Electronics'),
  ('Wallets & IDs'),
  ('Bags & Backpacks'),
  ('Keys & Cards'),
  ('Books & Notebooks'),
  ('Personal Accessories'),
  ('Other')
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.tags (name) VALUES
  ('Urgent'),
  ('High Value'),
  ('Contains ID'),
  ('Electronics'),
  ('Fragile')
ON CONFLICT (name) DO NOTHING;
