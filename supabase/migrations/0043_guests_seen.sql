-- Each guest's sign-ins and when they last came (2 December 2026, review
-- round 7, G8).
--
-- Members lists guests seen or added in the last twelve months, and worked
-- that out by reading every guest sign-in the club has ever recorded, which
-- grows by every guest every night. This returns one row per guest who has
-- come, sized by guests as squad_regulars is sized by membership.
--
-- security_invoker, so the caller's RLS decides what it returns. Only the
-- admin pages read it, with the service role, so no login is given it.

CREATE VIEW public.guests_seen
  WITH (security_invoker = true)
AS
SELECT
  attendance.guest_id,
  count(*)::integer AS sessions,
  max(training_sessions.starts_at) AS last_seen
FROM public.attendance
JOIN public.training_sessions ON training_sessions.id = attendance.session_id
WHERE attendance.guest_id IS NOT NULL
GROUP BY attendance.guest_id;

COMMENT ON VIEW public.guests_seen IS
  'One row per guest who has signed in: how many sessions, and when they last came. Read by the admin pages.';

REVOKE ALL ON public.guests_seen FROM anon, authenticated;
