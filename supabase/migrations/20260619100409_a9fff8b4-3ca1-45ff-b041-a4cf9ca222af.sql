
-- 1. Tighten profiles SELECT
DROP POLICY IF EXISTS profiles_read ON public.profiles;
CREATE POLICY profiles_read ON public.profiles
FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR reporting_manager_id = auth.uid()
  OR public.is_management(auth.uid())
  OR department_id IN (SELECT department_id FROM public.profiles WHERE id = auth.uid())
);

-- 2. Split review_answers write policy and enforce draft-only edits
DROP POLICY IF EXISTS answers_write_own ON public.review_answers;

CREATE POLICY answers_insert_own ON public.review_answers
FOR INSERT TO authenticated
WITH CHECK (EXISTS (
  SELECT 1 FROM public.reviews r
  WHERE r.id = review_answers.review_id
    AND r.reviewer_id = auth.uid()
    AND r.status = 'draft'
));

CREATE POLICY answers_update_own_draft ON public.review_answers
FOR UPDATE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.reviews r
  WHERE r.id = review_answers.review_id
    AND r.reviewer_id = auth.uid()
    AND r.status = 'draft'
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.reviews r
  WHERE r.id = review_answers.review_id
    AND r.reviewer_id = auth.uid()
    AND r.status = 'draft'
));

CREATE POLICY answers_delete_own_draft ON public.review_answers
FOR DELETE TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.reviews r
  WHERE r.id = review_answers.review_id
    AND r.reviewer_id = auth.uid()
    AND r.status = 'draft'
));

-- 3. Prevent MD from modifying their own role row (anti self-escalation/lockout)
DROP POLICY IF EXISTS user_roles_md_write ON public.user_roles;
CREATE POLICY user_roles_md_write ON public.user_roles
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'md'::public.app_role) AND user_id <> auth.uid())
WITH CHECK (public.has_role(auth.uid(), 'md'::public.app_role) AND user_id <> auth.uid());

-- 4. Lock down SECURITY DEFINER helpers that should not be callable by signed-in users
REVOKE EXECUTE ON FUNCTION public.calculate_weighted_score(uuid, uuid, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_highest_role(uuid) FROM PUBLIC, anon, authenticated;
