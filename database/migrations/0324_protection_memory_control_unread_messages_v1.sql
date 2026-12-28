-- Protection & Memory Control Completion (QAN-BL-INTEL-47): a message whose words were forgotten is not given back as one that still waits to be read.
-- Since 0303 the next reply is told which of the last messages of its conversation are not worked through yet (notWorkedThrough), in their own words. It read them
-- without asking what was withheld: until such a message was divided (and for as long as that failed) the request to forget went to the model again, matter and all,
-- after the forgetting was done. The history beside it has asked since 0297. Now this asks the same question, at the same moment:
--   * a message withheld whole is left out; of one withheld in part, what is not withheld is said, with the mark, as everywhere else;
--   * nothing depends on the division, the search for the words or any other work having finished.
-- Untouched: the messages themselves, their screen, the map and Replay; a request that is not confirmed yet; and every message nothing was forgotten of. Forward only.

DO $migration$
DECLARE
  v_definition text := replace(pg_get_functiondef('public.server_reply_continuity_v1(uuid,uuid,text)'::regprocedure), E'\r', '');
  v_edits text[] := ARRAY[
    $e$'notWorkedThrough', (SELECT pg_catalog.jsonb_agg(left(w.content, 300) ORDER BY w.created_at, w.id) FROM ($e$,
    $e$'notWorkedThrough', (SELECT pg_catalog.jsonb_agg(left(shown.words, 300) ORDER BY w.created_at, w.id) FROM ($e$,
    $e$AND t.status <> 'CANCELLED' AND t.content <> '') w
        WHERE w.n BETWEEN 2 AND 4 AND NOT EXISTS$e$,
    $e$AND t.status <> 'CANCELLED' AND t.content <> '') w
        CROSS JOIN LATERAL (SELECT cognition_private.shown_words_v1(p_user_id, w.id, w.content) AS words) shown /* 0324 */
        WHERE w.n BETWEEN 2 AND 4 AND btrim(shown.words) <> cognition_private.withheld_mark_v1() AND NOT EXISTS$e$];
BEGIN
  FOR i IN 1..2 LOOP
    v_edits[2 * i - 1] := replace(v_edits[2 * i - 1], E'\r', '');
    IF (length(v_definition) - length(replace(v_definition, v_edits[2 * i - 1], ''))) / length(v_edits[2 * i - 1]) <> 1 THEN
      RAISE EXCEPTION '0324: the function is not the text this migration edits: %', left(v_edits[2 * i - 1], 80);
    END IF;
    v_definition := replace(v_definition, v_edits[2 * i - 1], replace(v_edits[2 * i], E'\r', ''));
  END LOOP;
  EXECUTE v_definition;
END$migration$;
