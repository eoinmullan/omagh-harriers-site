-- 0033's trigger refused top-ups to an account nobody on is a member of, for
-- 'top_up_cash' and 'top_up_card'. There is no 'top_up_card': the card type
-- is 'top_up_stripe'. Leaving it out is right, so the name goes rather than
-- being corrected.
--
-- A card top-up is written by the Stripe webhook once the payment has been
-- taken. The top-up page refuses to open Checkout for such an account, but it
-- can lapse while Checkout is open, and refusing the row then would leave
-- money in Stripe that the ledger never heard of. It's recorded, and the
-- credit pays for sessions or the committee refunds it, like any credit a
-- lapsed account holds.

CREATE OR REPLACE FUNCTION public.top_ups_need_a_member()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.type = 'top_up_cash'
     AND public.account_in_good_standing(NEW.principal_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'Nobody on this account is a member, so it can''t take credit. Credit it already holds still pays for sessions.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
