
REVOKE EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_management(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_highest_role(UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.calculate_weighted_score(UUID, UUID, INT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_management(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_highest_role(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_weighted_score(UUID, UUID, INT, INT) TO authenticated;
