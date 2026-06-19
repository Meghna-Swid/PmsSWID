
-- Enums
CREATE TYPE public.app_role AS ENUM ('employee','manager','coordinator','director','md');
CREATE TYPE public.review_status AS ENUM ('draft','submitted');
CREATE TYPE public.employee_status AS ENUM ('active','inactive');

-- Departments
CREATE TABLE public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.departments TO authenticated;
GRANT ALL ON public.departments TO service_role;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  employee_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  designation TEXT,
  reporting_manager_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status public.employee_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_profiles_department ON public.profiles(department_id);
CREATE INDEX idx_profiles_manager ON public.profiles(reporting_manager_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- User Roles (separate, security-critical)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security-definer role helper
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION public.is_management(_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('manager','coordinator','director','md')
  )
$$;

CREATE OR REPLACE FUNCTION public.get_highest_role(_user_id UUID)
RETURNS public.app_role LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.user_roles WHERE user_id = _user_id
  ORDER BY CASE role
    WHEN 'md' THEN 1 WHEN 'director' THEN 2 WHEN 'coordinator' THEN 3
    WHEN 'manager' THEN 4 WHEN 'employee' THEN 5 END
  LIMIT 1
$$;

-- Review Questions
CREATE TABLE public.review_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_text TEXT NOT NULL,
  order_index INT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.review_questions TO authenticated;
GRANT ALL ON public.review_questions TO service_role;
ALTER TABLE public.review_questions ENABLE ROW LEVEL SECURITY;

-- Reviews
CREATE TABLE public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reviewer_role public.app_role NOT NULL,
  period_month INT NOT NULL CHECK (period_month BETWEEN 1 AND 12),
  period_year INT NOT NULL CHECK (period_year BETWEEN 2000 AND 2100),
  status public.review_status NOT NULL DEFAULT 'draft',
  comments TEXT,
  submitted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reviewee_id, reviewer_id, period_month, period_year),
  CHECK (reviewee_id <> reviewer_id)
);
CREATE INDEX idx_reviews_reviewee ON public.reviews(reviewee_id);
CREATE INDEX idx_reviews_reviewer ON public.reviews(reviewer_id);
CREATE INDEX idx_reviews_period ON public.reviews(period_year, period_month);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO authenticated;
GRANT ALL ON public.reviews TO service_role;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Review Answers
CREATE TABLE public.review_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id UUID NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.review_questions(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (review_id, question_id)
);
CREATE INDEX idx_answers_review ON public.review_answers(review_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.review_answers TO authenticated;
GRANT ALL ON public.review_answers TO service_role;
ALTER TABLE public.review_answers ENABLE ROW LEVEL SECURITY;

-- Audit Logs
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_table TEXT,
  target_id UUID,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_actor ON public.audit_logs(actor_id);
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
CREATE TRIGGER trg_reviews_updated BEFORE UPDATE ON public.reviews
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ============ RLS POLICIES ============

-- departments: read all authenticated; manage by director/md
CREATE POLICY "departments_read" ON public.departments FOR SELECT TO authenticated USING (true);
CREATE POLICY "departments_write" ON public.departments FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'md') OR public.has_role(auth.uid(),'director'))
  WITH CHECK (public.has_role(auth.uid(),'md') OR public.has_role(auth.uid(),'director'));

-- profiles: read all authenticated; user updates own; md/director full manage
CREATE POLICY "profiles_read" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_self_update" ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());
CREATE POLICY "profiles_admin_all" ON public.profiles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'md') OR public.has_role(auth.uid(),'director'))
  WITH CHECK (public.has_role(auth.uid(),'md') OR public.has_role(auth.uid(),'director'));

-- user_roles: user sees own; management sees all; only md writes
CREATE POLICY "user_roles_self_read" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY "user_roles_md_write" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'md'))
  WITH CHECK (public.has_role(auth.uid(),'md'));

-- review_questions: all read; md manages
CREATE POLICY "questions_read" ON public.review_questions FOR SELECT TO authenticated USING (true);
CREATE POLICY "questions_md_write" ON public.review_questions FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'md'))
  WITH CHECK (public.has_role(auth.uid(),'md'));

-- reviews: reviewer or reviewee can see; management can see all
CREATE POLICY "reviews_read" ON public.reviews FOR SELECT TO authenticated
  USING (reviewer_id = auth.uid() OR reviewee_id = auth.uid() OR public.is_management(auth.uid()));
CREATE POLICY "reviews_insert_self" ON public.reviews FOR INSERT TO authenticated
  WITH CHECK (reviewer_id = auth.uid());
CREATE POLICY "reviews_update_self_draft" ON public.reviews FOR UPDATE TO authenticated
  USING (reviewer_id = auth.uid())
  WITH CHECK (reviewer_id = auth.uid());
CREATE POLICY "reviews_md_all" ON public.reviews FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'md'))
  WITH CHECK (public.has_role(auth.uid(),'md'));

-- review_answers: follow parent review permissions
CREATE POLICY "answers_read" ON public.review_answers FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.reviews r WHERE r.id = review_id
    AND (r.reviewer_id = auth.uid() OR r.reviewee_id = auth.uid() OR public.is_management(auth.uid()))
  ));
CREATE POLICY "answers_write_own" ON public.review_answers FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = review_id AND r.reviewer_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = review_id AND r.reviewer_id = auth.uid()));
CREATE POLICY "answers_md_all" ON public.review_answers FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'md'))
  WITH CHECK (public.has_role(auth.uid(),'md'));

-- audit_logs: insert by any authed; read by md only
CREATE POLICY "audit_insert" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (actor_id = auth.uid());
CREATE POLICY "audit_md_read" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'md'));

-- ============ SEED: Review Questions ============
INSERT INTO public.review_questions (question_text, order_index) VALUES
  ('Communication Skills', 1),
  ('Team Collaboration', 2),
  ('Leadership', 3),
  ('Problem Solving', 4),
  ('Responsibility', 5),
  ('Time Management', 6),
  ('Innovation', 7),
  ('Technical Skills', 8),
  ('Professional Behavior', 9),
  ('Overall Performance', 10);

-- ============ Scoring helper (weighted) ============
-- Per-question per-reviewee score for a period: 0.5 * avg(peer same-dept) + 0.5 * avg(management)
-- If a side has no reviews, fall back to the other side's average.
CREATE OR REPLACE FUNCTION public.calculate_weighted_score(
  _reviewee_id UUID, _question_id UUID, _year INT, _month INT
) RETURNS NUMERIC LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  peer_avg NUMERIC;
  mgmt_avg NUMERIC;
  reviewee_dept UUID;
BEGIN
  SELECT department_id INTO reviewee_dept FROM public.profiles WHERE id = _reviewee_id;

  SELECT AVG(ra.rating) INTO peer_avg
  FROM public.review_answers ra
  JOIN public.reviews r ON r.id = ra.review_id
  JOIN public.profiles p ON p.id = r.reviewer_id
  WHERE ra.question_id = _question_id
    AND r.reviewee_id = _reviewee_id
    AND r.period_year = _year AND r.period_month = _month
    AND r.status = 'submitted'
    AND r.reviewer_role = 'employee'
    AND p.department_id = reviewee_dept;

  SELECT AVG(ra.rating) INTO mgmt_avg
  FROM public.review_answers ra
  JOIN public.reviews r ON r.id = ra.review_id
  WHERE ra.question_id = _question_id
    AND r.reviewee_id = _reviewee_id
    AND r.period_year = _year AND r.period_month = _month
    AND r.status = 'submitted'
    AND r.reviewer_role IN ('manager','coordinator','director','md');

  IF peer_avg IS NULL AND mgmt_avg IS NULL THEN RETURN NULL;
  ELSIF peer_avg IS NULL THEN RETURN mgmt_avg;
  ELSIF mgmt_avg IS NULL THEN RETURN peer_avg;
  ELSE RETURN (peer_avg * 0.5) + (mgmt_avg * 0.5);
  END IF;
END; $$;
