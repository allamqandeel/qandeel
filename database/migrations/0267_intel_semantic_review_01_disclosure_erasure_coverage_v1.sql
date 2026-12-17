-- INTEL-SEMANTIC-REVIEW-01 (ISR-01) ARC 1, G2 closure integration (2026-12-15): account erasure coverage of 0265's
-- disclosure decisions.
--
-- 0265 created disclosure_private.decisions (the person's agreement or refusal to a provider disclosure; ids, versions
-- and times only). It references public.users ON DELETE CASCADE, so an account's decisions are removed with the account,
-- but 0265 did not register the relation in account_erasure_private.coverage_registry, the completeness census every
-- relation that references the account must appear in (0169's A08). This registers it as ACCOUNT_CASCADE, exactly like
-- 0262's operator_repair_reviews. Nothing else changes.

DO $guard$
BEGIN
  IF to_regclass('disclosure_private.decisions') IS NULL THEN
    RAISE EXCEPTION '0267: disclosure_private.decisions (0265) is missing';
  END IF;
  IF EXISTS (SELECT 1 FROM account_erasure_private.coverage_registry WHERE relation = 'disclosure_private.decisions') THEN
    RAISE EXCEPTION '0267: disclosure_private.decisions is already registered';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    WHERE c.conrelid = 'disclosure_private.decisions'::regclass AND c.contype = 'f'
      AND c.confrelid = 'public.users'::regclass AND c.confdeltype = 'c'
  ) THEN
    RAISE EXCEPTION '0267: disclosure_private.decisions does not cascade from public.users';
  END IF;
END
$guard$;

INSERT INTO account_erasure_private.coverage_registry (relation, coverage) VALUES
    ('disclosure_private.decisions', 'ACCOUNT_CASCADE');
