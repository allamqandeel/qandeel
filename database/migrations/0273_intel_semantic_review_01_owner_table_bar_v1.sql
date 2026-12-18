-- =====================================================================================================================
-- 0273 — INTEL-SEMANTIC-REVIEW-01 (ISR-01): THE PERSON'S OWN TABLES READ THE BAR (QAN-BL-INTEL-26, exit criterion (a)).
--        A separate migration; 0272 and every earlier migration are not edited.
--
-- Authority: the backlog item QAN-BL-INTEL-26 (the residue 0266 reported: "No barred item, and nothing of a conversation
-- under deletion, is readable by its owner through any table the Data API exposes"); the Stage 1 completion decision
-- DEC-11 ("Use of deleted knowledge is prevented at once, including derived knowledge"); DEC-14 / K5 (a kept item is
-- barred like the deleted content until its detach has run); 0247 §5 (a deleted conversation is not found from the
-- command's commit); the Product Owner's constraint on this item: row-level security is not weakened and no privacy
-- control is bypassed - this migration ONLY ADDS restriction.
--
-- THE GAP. Every table the Data API exposes to a signed-in person (schema public, SELECT granted to `authenticated`) has
-- one PERMISSIVE policy, "the row is mine" (user_id = auth.uid()). None reads the bar. A signed-in person - and the API,
-- which reads these tables with the person's own token - therefore read a deleted conversation's turns, Memories and
-- Readings until its erasure run erased them, and a barred item no run erases for good.
--
-- THE FIX. One additional RESTRICTIVE policy FOR SELECT TO authenticated on every exposed table that can hold a barred
-- subject or a row of a deleted conversation. PostgreSQL ANDs a restrictive policy with the permissive ones: a row is
-- read only if it is the person's own AND it is not barred. No existing policy, grant or function is changed.
--   - THE BAR'S ONE DEFINITION is read, not restated: cognition_private.barred_set_v1 (0259 / 0262 / 0263: the person's
--     marks, the closure of an open or finished owner deletion, the kept items until detached, the derived Readings, the
--     Readings of a marked conversation, the sensitive-inference exclusions).
--   - A GOVERNED DEFINER PATH. No application role may execute a cognition_private function, and none is granted here.
--     Two SECURITY DEFINER STABLE functions in a new schema the Data API does not expose (owner_read_bar_private) answer
--     the CALLER'S OWN barred ids - auth.uid() is read inside; there is no person parameter, so nothing about anyone else
--     can be asked. Without a signed-in person they answer the empty set. They return ids only, never content.
--   - PER QUERY, NOT PER ROW. Every policy reads the set through an uncorrelated scalar sub-select,
--     (SELECT owner_read_bar_private.my_barred_ids_v1('KIND')), which PostgreSQL plans as an InitPlan: evaluated once per
--     statement (and not at all when the statement's own quals already exclude every row), the same idiom the existing
--     policies use for (SELECT auth.uid()).
--   - NULL-SAFE. Every predicate is "(...) IS NOT TRUE": a row whose reference column is NULL stays readable.
--
-- WHAT IS HIDDEN (the rule: the rows the subject's erasure erases from that table, from the mark's commit instead of from
-- the run; and every row of a marked conversation):
--   conversation_sessions                          the marked conversation itself                      (SESSION)
--   conversation_turns, conversation_call_turns    its turns                                            (SESSION, session_id)
--   memory_control_commands, background_memory_commands   its command rows                              (SESSION, session_id)
--   memories                                       the barred Memory                                    (MEMORY)
--   memory_equivalence_dispositions, memory_person_labels, memory_retrieval_profiles, memory_retrieval_terms,
--   memory_subject_attributions, memory_typed_confirmations      the barred Memory's own rows          (MEMORY, memory_id)
--   hypotheses                                     the barred Reading                                   (READING)
--   hypothesis_updates                             its updates, and a kept Reading's link row citing a barred Memory
--                                                  (0237 step 1 erases exactly those)                   (READING; MEMORY ref)
--   hypothesis_lifecycle_transitions, hypothesis_evidence_withdrawal_reevaluations, understanding_contests,
--   understanding_discussion_focus                 the barred Reading's own rows                        (READING, hypothesis_id)
--   confidence_evaluations                         the barred Reading's evaluations                     (READING, target_id)
--   information_gaps                               the gaps about a barred Reading, by the erasure's three relations
--                                                  (0237: related_hypothesis_ids, information_gap_hypotheses, the
--                                                  evaluation's target)                                 (derived)
--   question_candidates                            the questions naming a barred Reading or asked for a hidden gap
--                                                  (0237 step 2)                                        (READING; derived)
--   him_measurement_events, him_measurement_observations, him_calculation_results, him_calibration_evaluations,
--   him_metric_snapshots                           the measurements taken in the marked conversation
--                                                  (context_kind CONVERSATION_SESSION, context_id)     (SESSION ref)
--   him_energy_calculation_supersessions           the supersessions of such a measurement event        (derived)
--   The two exposed views (him_current_energy_measurements, him_current_structured_measurements) are security_invoker:
--   they read the tables above as the caller, so they inherit the bar.
--
-- WHAT IS DELIBERATELY NOT HIDDEN (each a declared choice, reported; none weakens anything that held before):
--   - memory_control_commands / background_memory_commands BY THE MEMORY THEY NAME. The rows hold ids and an outcome, no
--     content of the Memory. The API's own readers decide "is a clarification still pending" by NOT EXISTS over these rows
--     (pending_memory_clarification_v1); hiding an answering command because its Memory was later forgotten would make an
--     answered question pending again. They are hidden by their conversation only.
--   - confidence_evaluations BY alternative_hypothesis_ids, hypotheses BY competing ids or by an evidence id in a list:
--     an id of a barred item inside a kept item's list is not the barred item; the erasure does not erase those rows, and
--     the Reading that RESTS on a barred Memory is already in the bar (0249 / 0263, derived).
--   - conversation_turns BY A UNIT MARK. A suppressed unit (the kept evidence an erased item was formed from, 0237 §4.6
--     step 4) is excluded from analysis; its words remain the person's own conversation, which the app shows.
--   - users, activity_preferences, interaction_preferences, activity_context_mutes, him_measurement_targets: no column
--     names a session, a Memory, a Reading or a topic (a HIM target's context is a goal / situation / decision /
--     relationship, never a conversation).
--   - activity_items: a personal item carries no reference at all (context_ref and entry_ref are NULL by its CHECKs), so
--     no bar can be evaluated on it. Whether a proactive item's body can restate a barred item is not decidable from the
--     row; reported as residue, not decided here.
--
-- WHAT DOES NOT CHANGE: the service role, the owner and every SECURITY DEFINER function owned by it are not subject to a
-- policy TO authenticated - the erasure, the bar's own readers and every server command read exactly what they read.
-- `authenticated` holds SELECT only on these tables, so there is no write path of its own to break. For a person with
-- nothing barred every set is empty and every row stays readable.
--
-- NOTHING IS ACTIVATED: no mode, consent text or copy changes; no table is created.
-- =====================================================================================================================

CREATE SCHEMA owner_read_bar_private;
REVOKE ALL ON SCHEMA owner_read_bar_private FROM PUBLIC;
GRANT USAGE ON SCHEMA owner_read_bar_private TO authenticated;
COMMENT ON SCHEMA owner_read_bar_private IS
  'ISR-01 0273: the governed definer path of the owner-table read bar. Not exposed by the Data API. Its functions answer the caller''s own barred ids (auth.uid() only), never content, never another person.';

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. The caller's own barred ids, by kind. The three bar kinds are read from the one definition; the three derived kinds
--    are the erasure's own relations over the barred Readings / the marked conversations.
-- ---------------------------------------------------------------------------------------------------------------------
CREATE FUNCTION owner_read_bar_private.my_barred_ids_v1(p_kind text)
RETURNS uuid[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  u uuid := auth.uid();
  v_ids uuid[];
  v_rd uuid[];
BEGIN
  IF u IS NULL THEN RETURN '{}'::uuid[]; END IF;
  CASE p_kind
  WHEN 'SESSION' THEN
    SELECT array_agg(DISTINCT b.id) INTO v_ids FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'SESSION';
  WHEN 'MEMORY' THEN
    SELECT array_agg(DISTINCT b.id) INTO v_ids FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'MEMORY';
  WHEN 'READING' THEN
    SELECT array_agg(DISTINCT b.id) INTO v_ids FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'READING';
  WHEN 'INFORMATION_GAP' THEN
    -- The gaps about a barred Reading: the erasure's three relations (0237), over the barred Readings.
    SELECT coalesce(array_agg(DISTINCT b.id), '{}') INTO v_rd FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'READING';
    IF cardinality(v_rd) > 0 THEN
      SELECT array_agg(g.id) INTO v_ids FROM public.information_gaps g
       WHERE g.user_id = u
         AND (g.related_hypothesis_ids && v_rd
              OR EXISTS (SELECT 1 FROM public.information_gap_hypotheses gh
                          WHERE gh.user_id = u AND gh.gap_id = g.id AND gh.hypothesis_id = ANY (v_rd))
              OR EXISTS (SELECT 1 FROM public.confidence_evaluations ce
                          WHERE ce.user_id = u AND ce.id = g.confidence_evaluation_id AND ce.target_id = ANY (v_rd)));
    END IF;
  WHEN 'HIM_MEASUREMENT_EVENT' THEN
    -- The measurement events taken in a marked conversation.
    SELECT array_agg(e.id) INTO v_ids FROM public.him_measurement_events e
     WHERE e.user_id = u AND e.context_kind = 'CONVERSATION_SESSION'
       AND e.context_id IN (SELECT b.id::text FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'SESSION');
  ELSE
    RAISE EXCEPTION 'OWNER_READ_BAR_KIND_INVALID' USING ERRCODE = '22023';
  END CASE;
  RETURN coalesce(v_ids, '{}'::uuid[]);
END
$$;

-- The same set as the text references other tables hold: a marked conversation as a HIM context id, a barred Memory as
-- a Reading's evidence id ('memory:<id>', the form 0237 step 1 erases).
CREATE FUNCTION owner_read_bar_private.my_barred_refs_v1(p_kind text)
RETURNS text[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  u uuid := auth.uid();
  v_refs text[];
BEGIN
  IF u IS NULL THEN RETURN '{}'::text[]; END IF;
  CASE p_kind
  WHEN 'SESSION_CONTEXT' THEN
    SELECT array_agg(DISTINCT b.id::text) INTO v_refs FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'SESSION';
  WHEN 'MEMORY_EVIDENCE' THEN
    SELECT array_agg(DISTINCT 'memory:' || b.id::text) INTO v_refs FROM cognition_private.barred_set_v1(u) b WHERE b.kind = 'MEMORY';
  ELSE
    RAISE EXCEPTION 'OWNER_READ_BAR_KIND_INVALID' USING ERRCODE = '22023';
  END CASE;
  RETURN coalesce(v_refs, '{}'::text[]);
END
$$;

COMMENT ON FUNCTION owner_read_bar_private.my_barred_ids_v1(text) IS
  'ISR-01 0273: the caller''s own barred ids of one kind (auth.uid() only; ids, never content). Read once per statement by the owner-table read bar policies.';
COMMENT ON FUNCTION owner_read_bar_private.my_barred_refs_v1(text) IS
  'ISR-01 0273: the caller''s own barred ids as the text references other tables hold (auth.uid() only). Read once per statement by the owner-table read bar policies.';

REVOKE ALL ON FUNCTION owner_read_bar_private.my_barred_ids_v1(text) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION owner_read_bar_private.my_barred_refs_v1(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION owner_read_bar_private.my_barred_ids_v1(text) TO authenticated;
GRANT EXECUTE ON FUNCTION owner_read_bar_private.my_barred_refs_v1(text) TO authenticated;

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. The restrictive policies. One per table, named <table>_owner_read_bar, FOR SELECT TO authenticated.
-- ---------------------------------------------------------------------------------------------------------------------
DO $policies$
DECLARE
  c_ids CONSTANT text := '((SELECT owner_read_bar_private.my_barred_ids_v1(%L))::uuid[])';
  c_refs CONSTANT text := '((SELECT owner_read_bar_private.my_barred_refs_v1(%L))::text[])';
  v_s text := format(c_ids, 'SESSION');
  v_m text := format(c_ids, 'MEMORY');
  v_r text := format(c_ids, 'READING');
  v_g text := format(c_ids, 'INFORMATION_GAP');
  v_e text := format(c_ids, 'HIM_MEASUREMENT_EVENT');
  v_sc text := format(c_refs, 'SESSION_CONTEXT');
  v_me text := format(c_refs, 'MEMORY_EVIDENCE');
  v_him text;
  r record;
BEGIN
  v_him := format('context_kind = ''CONVERSATION_SESSION'' AND context_id = ANY (%s)', v_sc);
  FOR r IN
    SELECT * FROM (VALUES
      ('conversation_sessions',                        format('id = ANY (%s)', v_s)),
      ('conversation_turns',                           format('session_id = ANY (%s)', v_s)),
      ('conversation_call_turns',                      format('session_id = ANY (%s)', v_s)),
      ('memory_control_commands',                      format('session_id = ANY (%s)', v_s)),
      ('background_memory_commands',                   format('session_id = ANY (%s)', v_s)),
      ('memories',                                     format('id = ANY (%s)', v_m)),
      ('memory_equivalence_dispositions',              format('memory_id = ANY (%1$s) OR primary_memory_id = ANY (%1$s)', v_m)),
      ('memory_person_labels',                         format('memory_id = ANY (%s)', v_m)),
      ('memory_retrieval_profiles',                    format('memory_id = ANY (%s)', v_m)),
      ('memory_retrieval_terms',                       format('memory_id = ANY (%s)', v_m)),
      ('memory_subject_attributions',                  format('memory_id = ANY (%s)', v_m)),
      ('memory_typed_confirmations',                   format('memory_id = ANY (%s)', v_m)),
      ('hypotheses',                                   format('id = ANY (%s)', v_r)),
      ('hypothesis_updates',                           format('hypothesis_id = ANY (%s) OR evidence_id = ANY (%s)', v_r, v_me)),
      ('hypothesis_lifecycle_transitions',             format('hypothesis_id = ANY (%s)', v_r)),
      ('hypothesis_evidence_withdrawal_reevaluations', format('hypothesis_id = ANY (%s)', v_r)),
      ('understanding_contests',                       format('hypothesis_id = ANY (%s)', v_r)),
      ('understanding_discussion_focus',               format('hypothesis_id = ANY (%s)', v_r)),
      ('confidence_evaluations',                       format('target_id = ANY (%s)', v_r)),
      ('information_gaps',                             format('id = ANY (%s)', v_g)),
      ('question_candidates',                          format('target_hypothesis_ids && %s OR information_gap_id = ANY (%s)', v_r, v_g)),
      ('him_measurement_events',                       v_him),
      ('him_measurement_observations',                 v_him),
      ('him_calculation_results',                      v_him),
      ('him_calibration_evaluations',                  v_him),
      ('him_metric_snapshots',                         v_him),
      ('him_energy_calculation_supersessions',         format('measurement_event_id = ANY (%s)', v_e))
    ) AS t(tbl, barred)
  LOOP
    EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR SELECT TO authenticated USING ((%s) IS NOT TRUE)',
                   r.tbl || '_owner_read_bar', r.tbl, r.barred);
  END LOOP;
END
$policies$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. Deploy guard: the census is exhaustive at this migration, nothing was weakened, the path is governed.
-- ---------------------------------------------------------------------------------------------------------------------
DO $guard$
DECLARE
  c_exempt CONSTANT text[] := ARRAY['users', 'activity_preferences', 'interaction_preferences', 'activity_context_mutes',
                                    'activity_items', 'him_measurement_targets'];
  v_bad text;
BEGIN
  -- Every table a signed-in person can read through a schema it may use is covered or declared exempt; no other schema
  -- exposes a table to it.
  SELECT string_agg(n.nspname || '.' || c.relname, ', ' ORDER BY 1) INTO v_bad
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
     AND has_schema_privilege('authenticated', n.oid, 'USAGE') AND has_table_privilege('authenticated', c.oid, 'SELECT')
     AND NOT (n.nspname = 'public' AND c.relname = ANY (c_exempt))
     AND NOT (n.nspname = 'public' AND c.relrowsecurity
              AND (SELECT count(*) FROM pg_policy p WHERE p.polrelid = c.oid AND NOT p.polpermissive AND p.polcmd = 'r'
                      AND p.polname = c.relname || '_owner_read_bar'
                      AND p.polroles = ARRAY[(SELECT r.oid FROM pg_roles r WHERE r.rolname = 'authenticated')]) = 1);
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'ISR-01 0273: a table readable by a signed-in person is neither covered by the read bar nor declared exempt: %', v_bad;
  END IF;
  -- Every exposed view reads as its caller (so it inherits the bar).
  SELECT string_agg(n.nspname || '.' || c.relname, ', ' ORDER BY 1) INTO v_bad
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE c.relkind IN ('v', 'm') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
     AND has_schema_privilege('authenticated', n.oid, 'USAGE') AND has_table_privilege('authenticated', c.oid, 'SELECT')
     AND NOT (c.relkind = 'v' AND coalesce(c.reloptions, '{}') @> ARRAY['security_invoker=true']);
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'ISR-01 0273: a view readable by a signed-in person does not read as its caller: %', v_bad;
  END IF;
  -- Only restriction was added: exactly the 27 policies, each restrictive, and no policy of a covered table is permissive
  -- beyond what it had (this migration creates none).
  IF (SELECT count(*) FROM pg_policy p WHERE p.polname LIKE '%\_owner\_read\_bar' AND NOT p.polpermissive AND p.polcmd = 'r') <> 27
     OR EXISTS (SELECT 1 FROM pg_policy p WHERE p.polname LIKE '%\_owner\_read\_bar' AND (p.polpermissive OR p.polcmd <> 'r')) THEN
    RAISE EXCEPTION 'ISR-01 0273: the read bar policies are not the declared restrictive ones';
  END IF;
  -- The governed path: definers owned by the migration owner, pinned search_path, STABLE, executable by `authenticated`
  -- only; no application role gained a cognition_private function or the schema.
  IF EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'owner_read_bar_private'::regnamespace
              AND (NOT p.prosecdef OR p.provolatile <> 's' OR p.proconfig IS DISTINCT FROM ARRAY['search_path=""']
                   OR NOT has_function_privilege('authenticated', p.oid, 'EXECUTE')
                   OR has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('service_role', p.oid, 'EXECUTE')))
     OR (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'owner_read_bar_private'::regnamespace) <> 2
     OR has_schema_privilege('anon', 'owner_read_bar_private', 'USAGE')
     OR has_schema_privilege('authenticated', 'cognition_private', 'USAGE')
     OR EXISTS (SELECT 1 FROM pg_proc p WHERE p.pronamespace = 'cognition_private'::regnamespace
                 AND (has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE'))) THEN
    RAISE EXCEPTION 'ISR-01 0273: the read bar''s definer path is not the governed one';
  END IF;
END
$guard$;
