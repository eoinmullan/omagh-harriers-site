-- 0051: cash taken at training names the runner who handed it over.
--
-- Cash belongs to an account, and it used to be shown that way: £10 handed
-- over for one of two siblings read "£10 added" on both rows. A registrar
-- remembers "Aoife gave me £10", not "the Kellys did", so the row that shows
-- the money is now the row of the runner it came from, and a sibling's row
-- says Aoife added it (lib/training/sibling-cash.ts). The money still goes
-- into the account's one pot; `member_id` only says whose row it's on.
--
-- 1. Cash already taken is given a runner, once. The rule, for each row:
--    whoever on the account was signed in to that session; if several were,
--    or nobody was, whoever is in the session's squad; then surname, first
--    name. A runner who has since moved account still counts for money taken
--    while they were on it, which their own session charges show.
--
--    The ledger is append-only, so its trigger is switched off for this and
--    back on in the same transaction, as remove-zz-test-data.sql does. This is
--    a one-off on test data before go-live (12 December 2026): nothing else
--    should ever rewrite a ledger row.
--
-- 2. From now on cash at a session must name a runner. Cash with no session
--    (recorded by an admin) and card top-ups stay the account's.

ALTER TABLE public.credit_transactions DISABLE TRIGGER credit_transactions_append_only;

WITH cash_at_training AS (
  SELECT ct.id, ct.principal_id, ct.session_id, s.group_id
  FROM public.credit_transactions ct
  JOIN public.training_sessions s ON s.id = ct.session_id
  WHERE ct.type IN ('top_up_cash', 'refund')
    AND ct.member_id IS NULL
),
runner AS (
  SELECT
    cash.id,
    (
      SELECT m.id
      FROM public.members m
      WHERE m.principal_id = cash.principal_id
         OR EXISTS (
           SELECT 1 FROM public.credit_transactions charge
           WHERE charge.type = 'session'
             AND charge.principal_id = cash.principal_id
             AND charge.member_id = m.id
         )
      ORDER BY
        EXISTS (
          SELECT 1 FROM public.attendance a
          WHERE a.session_id = cash.session_id AND a.member_id = m.id
        ) DESC,
        EXISTS (
          SELECT 1 FROM public.member_groups mg
          WHERE mg.group_id = cash.group_id AND mg.member_id = m.id
        ) DESC,
        m.surname, m.first_name, m.id
      LIMIT 1
    ) AS member_id
  FROM cash_at_training cash
)
UPDATE public.credit_transactions ct
SET member_id = runner.member_id
FROM runner
WHERE ct.id = runner.id
  AND runner.member_id IS NOT NULL;

ALTER TABLE public.credit_transactions ENABLE TRIGGER credit_transactions_append_only;

DO $$
DECLARE
  v_left integer;
BEGIN
  SELECT count(*) INTO v_left
  FROM public.credit_transactions
  WHERE type IN ('top_up_cash', 'refund')
    AND session_id IS NOT NULL
    AND member_id IS NULL;

  IF v_left > 0 THEN
    RAISE EXCEPTION '% cash row(s) taken at training belong to an account with no member, so no runner can be named', v_left;
  END IF;
END;
$$;

ALTER TABLE public.credit_transactions
  ADD CONSTRAINT credit_transactions_cash_at_training_names_a_runner
  CHECK (type NOT IN ('top_up_cash', 'refund') OR session_id IS NULL OR member_id IS NOT NULL);
