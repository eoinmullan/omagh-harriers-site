-- Clear every safeguarding form, and the records of who looked at them,
-- before the safeguarding form goes live (Phase 8 review, D8-3).
--
-- Run once, in the Supabase SQL Editor, just before the WIP flag comes off
-- the safeguarding form. Until then every form is test data: placeholder
-- answers, ZZ children, the superuser's own checks. So is every Emergency
-- contacts opening and every admin view of a form, which were all made while
-- testing. It clears:
--
--   - every safeguarding form, and the emergency contacts and details the
--     forms gave (Klubfunder's contacts stay)
--   - every Emergency contacts opening (emergency_contact_openings)
--   - every admin view of a form (safeguarding_form_views)
--
-- The two logs are append-only, so their guarding triggers are switched off
-- inside this transaction and on again before it ends; nothing short of the
-- table owner can run it. Irreversible once committed. Supabase's daily
-- backup is the only way back.
--
-- Run as it is, it's a dry run: it clears everything, then stops with an
-- error listing what it cleared, and the error undoes all of it. It clears
-- for real only with the confirmation line uncommented. After go-live these
-- are real parents' forms and the logs are what makes looking at them
-- accountable, so never run it again.

BEGIN;

-- SET LOCAL omagh.confirm = 'clear safeguarding test data';

CREATE TEMP TABLE cleared ON COMMIT DROP AS
SELECT format(
  'forms %s, form contacts %s, emergency details %s, Emergency contacts openings %s, admin views of forms %s',
  (SELECT count(*) FROM public.safeguarding_forms),
  (SELECT count(*) FROM public.emergency_contacts WHERE source = 'form'),
  (SELECT count(*) FROM public.emergency_details),
  (SELECT count(*) FROM public.emergency_contact_openings),
  (SELECT count(*) FROM public.safeguarding_form_views)
) AS summary;

ALTER TABLE public.emergency_contact_openings DISABLE TRIGGER emergency_contact_openings_append_only;
ALTER TABLE public.emergency_contact_openings DISABLE TRIGGER emergency_contact_openings_no_truncate;
ALTER TABLE public.safeguarding_form_views DISABLE TRIGGER safeguarding_form_views_append_only;
ALTER TABLE public.safeguarding_form_views DISABLE TRIGGER safeguarding_form_views_no_truncate;

DELETE FROM public.emergency_contacts WHERE source = 'form';
DELETE FROM public.emergency_details;
DELETE FROM public.safeguarding_forms;
DELETE FROM public.emergency_contact_openings;
DELETE FROM public.safeguarding_form_views;

ALTER TABLE public.emergency_contact_openings ENABLE TRIGGER emergency_contact_openings_append_only;
ALTER TABLE public.emergency_contact_openings ENABLE TRIGGER emergency_contact_openings_no_truncate;
ALTER TABLE public.safeguarding_form_views ENABLE TRIGGER safeguarding_form_views_append_only;
ALTER TABLE public.safeguarding_form_views ENABLE TRIGGER safeguarding_form_views_no_truncate;

DO $$
DECLARE
  what_was_cleared text := (SELECT summary FROM cleared);
  kept text := format('Kept: Klubfunder emergency contacts %s', (SELECT count(*) FROM public.emergency_contacts WHERE source = 'klubfunder'));
BEGIN
  IF current_setting('omagh.confirm', true) IS DISTINCT FROM 'clear safeguarding test data' THEN
    RAISE EXCEPTION 'Dry run, nothing changed. Would clear: %. %.', what_was_cleared, kept;
  END IF;
END
$$;

COMMIT;

SELECT 'Cleared the safeguarding test data. Every child needs a form.' AS result;
