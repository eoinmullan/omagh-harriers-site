-- members lose their status (Phase 13)
--
-- `status`, paid or lapsed, was one value every Klubfunder sync overwrote,
-- which turned everybody lapsed at the end of a year. Since 0033 a membership
-- belongs to a season (`memberships`), standing is worked out from those and
-- the grace periods, and nothing reads or writes `status`. The last paid
-- members were copied into `memberships` as 2026 by 0033 before this ran.

ALTER TABLE public.members DROP COLUMN status;
