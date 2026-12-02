-- Clear every training session, sign-in, guest and ledger row before go-live.
-- Since 0040 that includes every guest's contact, the contacts that came to a
-- member when a test guest was linked to them, and the date each link
-- recorded on the member, since the nights it moved are cleared too. Since
-- 0041, who coached each session goes with the sessions; who is a coach, and
-- the associates, are people and stay.
--
-- Since 2 December 2026 it also removes whoever the Klubfunder export no
-- longer lists: every account the sync has stopped, every member it has
-- deactivated, and their stopped logins and sign-ins (see *Who Klubfunder no
-- longer lists*, below). Until the ledger and sign-ins are cleared they can't
-- go, because those rows name them.
--
-- Run once, in the Supabase SQL Editor, when the test nights are over and before
-- the club relies on any of it. It keeps everything that is real and current:
-- households, members, logins, roles, squads and who trains with which squad. Every
-- household's balance goes back to £0.00, because a balance is only the sum of
-- the ledger.
--
-- TRUNCATE doesn't fire the row triggers that guard the ledger and attendance,
-- so it can clear them; nothing short of the table owner can run it. It is
-- irreversible once committed. Supabase's daily backup is the only way back.
--
-- Run as it is, it's a dry run: it clears everything, then stops with an error
-- that lists what it cleared, and the error undoes all of it. The SQL Editor
-- shows only the last result, which is why the counts come back as an error.
-- It clears for real only with the confirmation line uncommented, because
-- pasting this by mistake after go-live would erase the club's money.

BEGIN;

-- SET LOCAL omagh.confirm = 'clear all training data';

CREATE TEMP TABLE cleared ON COMMIT DROP AS
SELECT format(
  'sessions %s, sign-ins %s, session coaches %s, guests %s, guest contacts %s, contacts given as a guest %s, ledger rows %s, households not at £0.00 %s',
  (SELECT count(*) FROM public.training_sessions),
  (SELECT count(*) FROM public.attendance),
  (SELECT count(*) FROM public.session_coaches),
  (SELECT count(*) FROM public.guests),
  (SELECT count(*) FROM public.guest_contacts),
  (SELECT count(*) FROM public.emergency_contacts WHERE source = 'guest'),
  (SELECT count(*) FROM public.credit_transactions),
  (SELECT count(*) FROM public.principal_balances WHERE balance_pence <> 0)
) AS summary;

TRUNCATE public.attendance_aliases,
         public.attendance,
         public.credit_transactions,
         public.session_coaches,
         public.training_sessions,
         public.guest_contacts,
         public.guests;

DELETE FROM public.emergency_contacts WHERE source = 'guest';
UPDATE public.members SET was_a_guest_until = NULL WHERE was_a_guest_until IS NOT NULL;

-- Who Klubfunder no longer lists -------------------------------------------
--
-- A Klubfunder account whose email has left the export is stopped by the
-- sync, and a member missing from it is deactivated. With the ledger and
-- sign-ins gone, nothing but a few stopped logins holds them, so they go:
-- the account, the member with their safeguarding form, emergency contacts,
-- details, seasons and squad places (all ON DELETE CASCADE), their coach
-- row, and each stopped login with its sign-in. Hand-added accounts and
-- members stay, whatever their state. If they come back to Klubfunder, the
-- sync adds them again as new.
--
-- Chosen by source and state, never by name or email, so nothing personal is
-- written here: the repository is public. Anything still in use is kept
-- rather than failing the clear-down: a login that's active or that sent a
-- form for a member who stays, the member that login belongs to, and an
-- account with a member or login that stays. The Emergency contacts and
-- form-view logs keep their rows, as they keep every row: they have no
-- foreign keys on purpose.

CREATE TEMP TABLE departed_members ON COMMIT DROP AS
  SELECT id FROM public.members WHERE source = 'klubfunder' AND NOT is_active;

CREATE TEMP TABLE departed_accounts ON COMMIT DROP AS
  SELECT id FROM public.principals WHERE source = 'klubfunder' AND NOT is_active;

-- A stopped login goes with its departed account, or with its departed
-- member, but never while it's a member's who stays.
CREATE TEMP TABLE departed_logins ON COMMIT DROP AS
  SELECT id, principal_id, member_id, auth_user_id FROM public.logins
  WHERE NOT is_active
    AND (principal_id IN (SELECT id FROM departed_accounts) OR member_id IN (SELECT id FROM departed_members))
    AND (member_id IS NULL OR member_id IN (SELECT id FROM departed_members));

DELETE FROM departed_logins d
 WHERE EXISTS (
   SELECT 1 FROM public.safeguarding_forms f
   WHERE f.submitted_by = d.id AND f.member_id NOT IN (SELECT id FROM departed_members)
 );

DELETE FROM departed_members m
 WHERE EXISTS (SELECT 1 FROM public.logins l WHERE l.member_id = m.id AND l.id NOT IN (SELECT id FROM departed_logins));

-- And then none of a member's logins goes while the member stays.
DELETE FROM departed_logins d
 WHERE d.member_id IS NOT NULL AND d.member_id NOT IN (SELECT id FROM departed_members);

DELETE FROM departed_accounts a
 WHERE EXISTS (SELECT 1 FROM public.members m WHERE m.principal_id = a.id AND m.id NOT IN (SELECT id FROM departed_members))
    OR EXISTS (SELECT 1 FROM public.logins l WHERE l.principal_id = a.id AND l.id NOT IN (SELECT id FROM departed_logins));

-- A login chosen only for its account goes no further than the account.
DELETE FROM departed_logins d
 WHERE d.principal_id NOT IN (SELECT id FROM departed_accounts)
   AND (d.member_id IS NULL OR d.member_id NOT IN (SELECT id FROM departed_members));

CREATE TEMP TABLE departed ON COMMIT DROP AS
SELECT format(
  'no longer in Klubfunder: accounts %s, members %s, logins %s',
  (SELECT count(*) FROM departed_accounts),
  (SELECT count(*) FROM departed_members),
  (SELECT count(*) FROM departed_logins)
) AS summary;

-- A form names the login that sent it, so a departed member's form goes
-- before the logins; their contacts, details and seasons go with the member.
DELETE FROM public.safeguarding_forms WHERE member_id IN (SELECT id FROM departed_members);
DELETE FROM public.coaches WHERE member_id IN (SELECT id FROM departed_members);
DELETE FROM public.logins WHERE id IN (SELECT id FROM departed_logins);
DELETE FROM public.members WHERE id IN (SELECT id FROM departed_members);
DELETE FROM public.principals WHERE id IN (SELECT id FROM departed_accounts);
DELETE FROM auth.users u
 WHERE u.id IN (SELECT auth_user_id FROM departed_logins WHERE auth_user_id IS NOT NULL)
   AND NOT EXISTS (SELECT 1 FROM public.logins l WHERE l.auth_user_id = u.id);

DO $$
DECLARE
  what_was_cleared text := (SELECT summary FROM cleared);
  who_left text := (SELECT summary FROM departed);
  kept text := format('Kept: households %s, members %s, associates %s, coaches %s, squads %s, squad places %s',
    (SELECT count(*) FROM public.principals),
    (SELECT count(*) FROM public.members),
    (SELECT count(*) FROM public.associates),
    (SELECT count(*) FROM public.coaches),
    (SELECT count(*) FROM public.groups),
    (SELECT count(*) FROM public.member_groups));
BEGIN
  IF current_setting('omagh.confirm', true) IS DISTINCT FROM 'clear all training data' THEN
    RAISE EXCEPTION 'Dry run, nothing changed. Would clear: %; %. %.', what_was_cleared, who_left, kept;
  END IF;
END
$$;

COMMIT;

SELECT 'Cleared the training data. Every balance is now £0.00.' AS result;
