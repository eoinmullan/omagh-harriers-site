-- When each member last trained (4 December 2026), for the Klubfunder sync's
-- dry run to say whose details are due to be removed (0046). A member who
-- trains as a lapsed member is still involved with the club, so their two
-- years count from their last night, not their last season.
--
-- One row per member who has trained, as guests_seen (0043) is one per guest,
-- rather than every sign-in the club has recorded.
--
-- security_invoker, so the caller's RLS decides what it returns. Only the
-- sync reads it, with the service role, so no login is given it.

CREATE VIEW public.members_last_trained
  WITH (security_invoker = true)
AS
SELECT
  attendance.member_id,
  max(training_sessions.starts_at) AS last_trained
FROM public.attendance
JOIN public.training_sessions ON training_sessions.id = attendance.session_id
WHERE attendance.member_id IS NOT NULL
GROUP BY attendance.member_id;

COMMENT ON VIEW public.members_last_trained IS
  'One row per member who has signed in: when they last trained. Read by the Klubfunder sync.';

REVOKE ALL ON public.members_last_trained FROM anon, authenticated;
