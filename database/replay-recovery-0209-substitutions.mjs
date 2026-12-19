// REPLAY-RECOVERY-01 (migration 0209): the exact edits 0209 makes to the functions it forward-replaces.
//
// Every function 0209 re-creates is its origin migration's statement, verbatim, with only the edits listed here (the
// 0150 / 0183 precedent). `CREATE FUNCTION` becomes `CREATE OR REPLACE FUNCTION`, so the signature, owner and ACL are
// kept. verify-migration-0209 re-derives each statement from its origin file and these edits, requires the result to
// equal the statement written in 0209, and requires the live `prosrc` to equal that statement's body. An edit is
// [from, to] (it must match exactly once) or [from, to, n] (it must match exactly n times, and every match is edited).
// Nothing here is generated at deploy time; this module is the reviewable statement of the diff.
import { readFileSync } from 'node:fs';

const MIGRATIONS = new URL('./migrations/', import.meta.url);

// The comment lines every edit adds start with this tag, so a reader of the live body can find them.
export const TAG = 'REPLAY-RECOVERY-01 (0209';

// The digest an analytically ABSENT point carries: a fixed, content-free statement that no analytical state exists.
export const ABSENT_POINT_DIGEST_PREIMAGE = 'QANDEEL_REPLAY_ANALYTICAL_POINT_ABSENT_V1';

const MANIFEST_TURN = 'coalesce(i.personal_source_turn_id, cu.source_turn_id)';

export const SUBSTITUTIONS = [
  {
    key: 'capture',
    origin: '0183_s8b_02_voice_foundation_v1.sql',
    header: 'FUNCTION public.replay_capture_source_manifest_v1(',
    edits: [
      ["    PERFORM 1 FROM public.session_semantic_clocks c\n"
       + "      WHERE c.session_id = p_source_context_id AND c.user_id = u FOR SHARE;\n"
       + "    IF NOT FOUND THEN\n",
       "    PERFORM 1 FROM public.session_semantic_clocks c\n"
       + "      WHERE c.session_id = p_source_context_id AND c.user_id = u FOR SHARE;\n"
       + `    -- ${TAG}, §5): a selection that names no Conversation Unit names conversation TURNS - the source-first\n`
       + '    -- universe of everything the creator can see in this conversation, analysed or not. Units become an optional\n'
       + '    -- analytical binding of each turn (its highest committed Session Position, when it has one). No clock is\n'
       + '    -- required: a conversation whose analysis never committed is still the creator\'s conversation.\n'
       + '    IF NOT EXISTS (SELECT 1 FROM public.conversation_units cu WHERE cu.id = ANY(p_source_item_ids)) THEN\n'
       + '      IF NOT EXISTS (SELECT 1 FROM public.conversation_sessions s WHERE s.id = p_source_context_id AND s.user_id = u) THEN\n'
       + "        RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';\n"
       + '      END IF;\n'
       + '      SELECT count(*)::integer, count(*) FILTER (WHERE s.turn_id = ANY(p_source_item_ids))::integer\n'
       + '        INTO universe, locked\n'
       + '        FROM replay_private.personal_source_turns_v1(p_source_context_id, u) s;\n'
       + '      IF locked <> requested THEN\n'
       + "        RAISE EXCEPTION 'REPLAY_SOURCE_NOT_AVAILABLE' USING ERRCODE='P0002';\n"
       + '      END IF;\n'
       + '      SELECT coalesce(max(cu.session_position), 0) INTO frontier\n'
       + '        FROM public.conversation_units cu\n'
       + '       WHERE cu.session_id = p_source_context_id AND cu.user_id = u;\n'
       + '      INSERT INTO public.replay_source_manifest_versions\n'
       + '        (id, replay_id, manifest_revision, source_class, creation_authority_basis,\n'
       + '         personal_session_id, personal_owner_user_id, personal_frontier_session_position,\n'
       + '         item_count, authorized_universe_item_count, captured_at, personal_source_basis)\n'
       + "      VALUES (p_source_manifest_version_id, p_replay_id, p_manifest_revision, 'MY_WORLD', 'PERSONAL_SOURCE_OWNERSHIP',\n"
       + "              p_source_context_id, u, frontier, requested, universe, p_capture_instant, 'SOURCE_TURNS');\n"
       + '      INSERT INTO public.replay_source_manifest_items\n'
       + '        (manifest_version_id, source_item_ordinal, source_universe_rank, source_class, original_medium,\n'
       + '         captured_source_digest, personal_session_id, personal_source_turn_id,\n'
       + '         personal_session_position, personal_source_role)\n'
       + '      SELECT p_source_manifest_version_id,\n'
       + '             (row_number() OVER (ORDER BY s.source_rank))::integer, s.source_rank,\n'
       + "             'MY_WORLD', s.original_medium,\n"
       + "             'sha256:' || encode(sha256(convert_to(t.content, 'UTF8')), 'hex'),\n"
       + '             p_source_context_id, s.turn_id, s.analytical_position, s.source_role\n'
       + '        FROM replay_private.personal_source_turns_v1(p_source_context_id, u) s\n'
       + '        JOIN public.conversation_turns t ON t.id = s.turn_id\n'
       + '       WHERE s.turn_id = ANY(p_source_item_ids);\n'
       + '      RETURN QUERY SELECT requested, universe;\n'
       + '      RETURN;\n'
       + '    END IF;\n'
       + '    IF NOT FOUND THEN\n'],
    ],
  },
  {
    key: 'selection',
    origin: '0101_replay_authorized_draft_runtime_v1.sql',
    header: 'FUNCTION public.replay_resolve_selection_spec_v1(',
    edits: [
      ['coalesce(mi.personal_conversation_unit_id, mi.shared_material_id, mi.public_package_item_id)',
       'coalesce(mi.personal_conversation_unit_id, mi.personal_source_turn_id, mi.shared_material_id, mi.public_package_item_id)',
       4],
      ['  -- EVERY SELECTED IDENTITY IS AN ITEM OF THIS EXACT MANIFEST. An identity\n',
       `  -- ${TAG}, §5): a Personal identity is a unit or, source-first, a conversation turn; a turn is selected whole.\n`
       + '  -- EVERY SELECTED IDENTITY IS AN ITEM OF THIS EXACT MANIFEST. An identity\n'],
    ],
  },
  {
    key: 'build-projection',
    origin: '0103_replay_preview_finalization_runtime_v1.sql',
    header: 'FUNCTION public.build_replay_analytical_projection_v1(',
    edits: [
      ['  point_ref text;\n  total text;\n',
       '  point_ref text;\n  total text;\n'
       + `  -- ${TAG}, §6 / §7): each point's analytical state, and the sealed position a held point shows.\n`
       + '  states text[] := ARRAY[]::text[];\n'
       + '  helds integer[] := ARRAY[]::integer[];\n'
       + '  state text;\n'
       + '  held integer;\n'
       + '  live integer;\n'
       + '  source_first boolean;\n'
       + '  prefix_turns uuid[];\n'
       + '  prefix_held integer[];\n'],
      ['  FOR item IN\n'
       + '    SELECT si.selected_ordinal, si.source_item_ordinal, mi.personal_session_position AS represented_tc\n',
       `  -- ${TAG}, §6 / §7): NO MOMENT IS REFUSED FOR ITS ANALYSIS. A sealed coordinate binds its own canonical\n`
       + '  -- projection (OWN). The open Live Head is never frozen: its point HOLDS the latest sealed position before it, so\n'
       + '  -- nothing is shown that QANDEEL had not understood by then and nothing at the open head is ever bound (HELD). A\n'
       + '  -- source-first turn whose analysis never committed holds the latest sealed analysis of the conversation up to\n'
       + '  -- it in source order (HELD); with none, the point is ABSENT - no analysis is fabricated, and the turn is still\n'
       + '  -- replayed. A held point never moves later: newly committed analysis enters only a newly opened Replay.\n'
       + "  source_first := manifest.personal_source_basis IS NOT DISTINCT FROM 'SOURCE_TURNS';\n"
       + '  SELECT c.current_sp INTO live FROM public.session_semantic_clocks c\n'
       + '   WHERE c.session_id = manifest.personal_session_id AND c.user_id = u;\n'
       + '  IF source_first THEN\n'
       + '    SELECT array_agg(x.turn_id ORDER BY x.source_rank), array_agg(x.prefix ORDER BY x.source_rank)\n'
       + '      INTO prefix_turns, prefix_held\n'
       + '      FROM (SELECT s.turn_id, s.source_rank,\n'
       + '                   max(CASE WHEN s.analytical_position IS NOT NULL\n'
       + '                            THEN least(s.analytical_position, coalesce(live, 0) - 1) END)\n'
       + '                     OVER (ORDER BY s.source_rank ROWS UNBOUNDED PRECEDING) AS prefix\n'
       + '              FROM replay_private.personal_source_turns_v1(manifest.personal_session_id, u) s) x;\n'
       + '  END IF;\n'
       + '  FOR item IN\n'
       + '    SELECT si.selected_ordinal, si.source_item_ordinal, mi.personal_session_position AS represented_tc,\n'
       + '           mi.personal_source_turn_id AS source_turn\n'],
      ['  LOOP\n'
       + '    BEGIN\n'
       + '      SELECT * INTO projected\n'
       + '        FROM public.get_session_historical_projection_v1(manifest.personal_session_id, item.represented_tc);\n'
       + '    EXCEPTION WHEN OTHERS THEN\n'
       + "      RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000',\n"
       + "        DETAIL='The canonical historical projection is unavailable at a represented coordinate of this Replay; no analytical state is reconstructed from current rows.';\n"
       + '    END;\n'
       + '    IF projected.tc IS NULL THEN\n'
       + "      RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000';\n"
       + '    END IF;\n'
       + '    -- A SEALED COORDINATE, OR NOTHING. Migration 0072: the result is stable for\n'
       + '    -- a sealed TC and may legitimately evolve while TC is the open head, so an\n'
       + '    -- open head is retried later rather than frozen as history.\n'
       + '    IF NOT projected.sealed THEN\n'
       + "      RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_OPEN_HEAD' USING ERRCODE='40001',\n"
       + "        DETAIL='A represented point is the open Live Head, whose canonical analytical answer may still legitimately evolve; it cannot be frozen into an immutable Replay Version.';\n"
       + '    END IF;\n'
       + '\n'
       + '    point_ref := public.replay_analytical_projection_point_digest_v1(\n'
       + '      projected.tc, projected.emerging_focuses, projected.live_focus, projected.threads,\n'
       + '      projected.thread_reading_appearances, projected.readings, projected.reading_relations,\n'
       + '      projected.evidence_participations, projected.materials, projected.gaps,\n'
       + '      projected.questions, projected.question_appearances, projected.confidences);\n'
       + '\n'
       + '    ordinals := ordinals || item.selected_ordinal;\n'
       + '    item_ordinals := item_ordinals || item.source_item_ordinal;\n'
       + '    positions := positions || item.represented_tc;\n'
       + '    seals := seals || projected.sealed;\n'
       + '    heads := heads || projected.live_head;\n'
       + "    worlds := worlds || (projected.revision ->> 'worldVersion')::bigint;\n"
       + "    sequences := sequences || (projected.revision ->> 'sameSpEventSequence')::bigint;\n"
       + '    point_digests := point_digests || point_ref;\n'
       + "    tokens := tokens || (item.selected_ordinal::text || '@' || item.represented_tc::text || ':' || point_ref);\n"
       + '  END LOOP;\n',
       '  LOOP\n'
       + "    state := 'OWN';\n"
       + '    held := NULL;\n'
       + '    IF item.represented_tc IS NOT NULL THEN\n'
       + '      BEGIN\n'
       + '        SELECT * INTO projected\n'
       + '          FROM public.get_session_historical_projection_v1(manifest.personal_session_id, item.represented_tc);\n'
       + '      EXCEPTION WHEN OTHERS THEN\n'
       + '        IF NOT source_first THEN\n'
       + "          RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000',\n"
       + "            DETAIL='The canonical historical projection is unavailable at a represented coordinate of this Replay; no analytical state is reconstructed from current rows.';\n"
       + '        END IF;\n'
       + "        state := 'ABSENT';\n"
       + '      END;\n'
       + "      IF state = 'OWN' THEN\n"
       + '        IF projected.tc IS NULL THEN\n'
       + '          IF NOT source_first THEN\n'
       + "            RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000';\n"
       + '          END IF;\n'
       + "          state := 'ABSENT';\n"
       + '        ELSIF NOT projected.sealed THEN\n'
       + '          -- A SEALED COORDINATE, OR A HELD ONE. Migration 0072: the result is stable for a sealed TC and may\n'
       + '          -- legitimately evolve while TC is the open head, so the open head is never frozen: it holds the\n'
       + '          -- position before it, which is sealed.\n'
       + "          state := 'HELD';\n"
       + '          held := projected.live_head - 1;\n'
       + '        END IF;\n'
       + '      END IF;\n'
       + '    ELSE\n'
       + "      state := 'HELD';\n"
       + '      held := prefix_held[array_position(prefix_turns, item.source_turn)];\n'
       + '    END IF;\n'
       + "    IF state = 'HELD' AND (held IS NULL OR held < 1) THEN\n"
       + "      state := 'ABSENT';\n"
       + "    ELSIF state = 'HELD' THEN\n"
       + '      BEGIN\n'
       + '        SELECT * INTO projected FROM public.get_session_historical_projection_v1(manifest.personal_session_id, held);\n'
       + '      EXCEPTION WHEN OTHERS THEN\n'
       + '        IF NOT source_first THEN\n'
       + "          RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000';\n"
       + '        END IF;\n'
       + "        state := 'ABSENT';\n"
       + '      END;\n'
       + "      IF state = 'HELD' THEN\n"
       + '        IF projected.tc IS DISTINCT FROM held OR projected.sealed IS NOT TRUE THEN\n'
       + '          IF NOT source_first THEN\n'
       + "            RAISE EXCEPTION 'REPLAY_ANALYTICAL_PROJECTION_UNAVAILABLE' USING ERRCODE='0A000';\n"
       + '          END IF;\n'
       + "          state := 'ABSENT';\n"
       + '        END IF;\n'
       + '      END IF;\n'
       + '    END IF;\n'
       + '\n'
       + "    IF state = 'ABSENT' THEN\n"
       + '      held := NULL;\n'
       + "      point_ref := 'sha256:' || encode(sha256(convert_to('" + ABSENT_POINT_DIGEST_PREIMAGE + "', 'UTF8')), 'hex');\n"
       + '      seals := seals || false;\n'
       + '      heads := heads || coalesce(live, 0);\n'
       + '      worlds := worlds || 0::bigint;\n'
       + '      sequences := sequences || 0::bigint;\n'
       + '    ELSE\n'
       + '      point_ref := public.replay_analytical_projection_point_digest_v1(\n'
       + '        projected.tc, projected.emerging_focuses, projected.live_focus, projected.threads,\n'
       + '        projected.thread_reading_appearances, projected.readings, projected.reading_relations,\n'
       + '        projected.evidence_participations, projected.materials, projected.gaps,\n'
       + '        projected.questions, projected.question_appearances, projected.confidences);\n'
       + '      seals := seals || projected.sealed;\n'
       + '      heads := heads || projected.live_head;\n'
       + "      worlds := worlds || (projected.revision ->> 'worldVersion')::bigint;\n"
       + "      sequences := sequences || (projected.revision ->> 'sameSpEventSequence')::bigint;\n"
       + '    END IF;\n'
       + '\n'
       + '    ordinals := ordinals || item.selected_ordinal;\n'
       + '    item_ordinals := item_ordinals || item.source_item_ordinal;\n'
       + '    positions := positions || item.represented_tc;\n'
       + '    states := states || state;\n'
       + '    helds := helds || held;\n'
       + '    point_digests := point_digests || point_ref;\n'
       + '    -- An OWN point keeps the 0103 token, byte for byte; a held or absent point says so in its own token.\n'
       + '    tokens := tokens || CASE state\n'
       + "      WHEN 'OWN' THEN item.selected_ordinal::text || '@' || item.represented_tc::text || ':' || point_ref\n"
       + "      WHEN 'HELD' THEN item.selected_ordinal::text || '@' || coalesce(item.represented_tc::text, '-') || '~H'\n"
       + "                       || held::text || ':' || point_ref\n"
       + "      ELSE item.selected_ordinal::text || '@' || coalesce(item.represented_tc::text, '-') || '~A:' || point_ref END;\n"
       + '  END LOOP;\n'],
      ['     source_item_ordinal, represented_session_position, projection_sealed, projection_live_head,\n'
       + '     projection_world_version, projection_same_sp_event_sequence, point_digest)\n',
       '     source_item_ordinal, represented_session_position, projection_sealed, projection_live_head,\n'
       + '     projection_world_version, projection_same_sp_event_sequence, point_digest,\n'
       + '     analysis_state, held_session_position)\n'],
      ["  -- The canonical projection's OWN sealed answer is carried, never a constant:\n"
       + '  -- an unsealed point raised above, and if that refusal were ever weakened the\n'
       + '  -- 0102 CHECK would still refuse the row rather than freeze an open head.\n',
       "  -- The canonical projection's OWN sealed answer is carried, never a constant:\n"
       + `  -- ${TAG}): OWN and HELD points carry the sealed answer of the position they show (the 0209 CHECKs refuse an\n`
       + '  -- unsealed one and any point at the open head); only an ABSENT point, which binds no analysis, is unsealed.\n'],
      ['         x.is_sealed, x.head, x.world, x.seq, x.point_ref\n'
       + '    FROM unnest(ordinals, item_ordinals, positions, seals, heads, worlds, sequences, point_digests)\n'
       + '         AS x(ord, item_ord, tc, is_sealed, head, world, seq, point_ref);\n',
       '         x.is_sealed, x.head, x.world, x.seq, x.point_ref, x.state, x.held\n'
       + '    FROM unnest(ordinals, item_ordinals, positions, seals, heads, worlds, sequences, point_digests, states, helds)\n'
       + '         AS x(ord, item_ord, tc, is_sealed, head, world, seq, point_ref, state, held);\n'],
    ],
  },
  {
    key: 'render-contract',
    origin: '0195_s8b_07_replay_original_audio_source_truth_v1.sql',
    header: 'FUNCTION public.build_replay_render_contract_v1(',
    edits: [
      ['  IF nontext > 0 THEN\n',
       `  -- ${TAG}, §16): a source-first Replay is always bound to its source windows (V2), a text-only one with\n`
       + '  -- none, so every source-first Replay plays and exports on the one presentation clock. A spoken turn whose\n'
       + '  -- recording can no longer be read reaches here as its words (final decision 2: 0209 section 2): presented\n'
       + '  -- as words and said to be so, never as a spoken event, so no window is asked of it.\n'
       + '  IF nontext > 0 OR EXISTS (SELECT 1 FROM public.replay_source_manifest_versions m\n'
       + "                             WHERE m.id = projection.source_manifest_version_id AND m.personal_source_basis = 'SOURCE_TURNS') THEN\n"],
    ],
  },
  {
    key: 'truth-currency',
    origin: '0195_s8b_07_replay_original_audio_source_truth_v1.sql',
    header: 'FUNCTION public.derive_replay_version_truth_currency_v1(',
    edits: [
      ['  LOOP\n    BEGIN\n      SELECT * INTO projected\n'
       + '        FROM public.get_session_historical_projection_v1(manifest.personal_session_id, point.represented_session_position);\n',
       '  LOOP\n'
       + `    -- ${TAG}, §7): an ABSENT point binds no analysis and stays absent; a HELD point is current while its held\n`
       + '    -- (sealed) position still projects to the digest it bound.\n'
       + "    CONTINUE WHEN point.analysis_state = 'ABSENT';\n"
       + '    BEGIN\n      SELECT * INTO projected\n'
       + '        FROM public.get_session_historical_projection_v1(manifest.personal_session_id,\n'
       + '                                                        coalesce(point.held_session_position, point.represented_session_position));\n'],
    ],
  },
  {
    key: 'source-currency',
    origin: '0195_s8b_07_replay_original_audio_source_truth_v1.sql',
    header: 'FUNCTION public.derive_replay_source_manifest_currency_v1(',
    edits: [
      ['       WHERE i.manifest_version_id = manifest.id\n'
       + '         AND NOT EXISTS (SELECT 1 FROM public.conversation_units cu\n',
       '       WHERE i.manifest_version_id = manifest.id AND i.personal_conversation_unit_id IS NOT NULL\n'
       + '         AND NOT EXISTS (SELECT 1 FROM public.conversation_units cu\n'],
      ["      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_UNAVAILABLE'::text; RETURN;\n"
       + '    END IF;\n'
       + '    IF EXISTS (\n'
       + '      SELECT 1 FROM public.replay_source_manifest_items i\n'
       + '        JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id\n'
       + '       WHERE i.manifest_version_id = manifest.id\n'
       + "         AND ('sha256:' || encode(sha256(convert_to(cu.committed_text, 'UTF8')), 'hex')) <> i.captured_source_digest\n"
       + '    ) THEN\n'
       + "      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_CHANGED'::text; RETURN;\n"
       + '    END IF;\n',
       "      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_UNAVAILABLE'::text; RETURN;\n"
       + '    END IF;\n'
       + `    -- ${TAG}, §5): a source-first item is current while its turn is still an eligible turn of the creator in\n`
       + '    -- this Session, in the role and medium captured, and while its analytical binding (when it has one) is still a\n'
       + '    -- unit of that turn at that position.\n'
       + '    IF (SELECT count(*) FROM public.replay_source_manifest_items i\n'
       + '          JOIN replay_private.personal_source_turns_v1(manifest.personal_session_id, creator) s\n'
       + '            ON s.turn_id = i.personal_source_turn_id AND s.source_role = i.personal_source_role\n'
       + '           AND s.original_medium = i.original_medium\n'
       + '         WHERE i.manifest_version_id = manifest.id)\n'
       + '       <> (SELECT count(*) FROM public.replay_source_manifest_items i\n'
       + '            WHERE i.manifest_version_id = manifest.id AND i.personal_source_turn_id IS NOT NULL)\n'
       + '       OR EXISTS (SELECT 1 FROM public.replay_source_manifest_items i\n'
       + '                   WHERE i.manifest_version_id = manifest.id AND i.personal_source_turn_id IS NOT NULL\n'
       + '                     AND i.personal_session_position IS NOT NULL\n'
       + '                     AND NOT EXISTS (SELECT 1 FROM public.conversation_units cu\n'
       + '                                      WHERE cu.source_turn_id = i.personal_source_turn_id\n'
       + '                                        AND cu.session_id = i.personal_session_id AND cu.user_id = creator\n'
       + '                                        AND cu.session_position = i.personal_session_position)) THEN\n'
       + "      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_UNAVAILABLE'::text; RETURN;\n"
       + '    END IF;\n'
       + '    IF EXISTS (\n'
       + '      SELECT 1 FROM public.replay_source_manifest_items i\n'
       + '        JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id\n'
       + '       WHERE i.manifest_version_id = manifest.id\n'
       + "         AND ('sha256:' || encode(sha256(convert_to(cu.committed_text, 'UTF8')), 'hex')) <> i.captured_source_digest\n"
       + '    ) OR EXISTS (\n'
       + '      SELECT 1 FROM public.replay_source_manifest_items i\n'
       + '        JOIN public.conversation_turns t ON t.id = i.personal_source_turn_id\n'
       + '       WHERE i.manifest_version_id = manifest.id\n'
       + "         AND ('sha256:' || encode(sha256(convert_to(t.content, 'UTF8')), 'hex')) <> i.captured_source_digest\n"
       + '    ) THEN\n'
       + "      RETURN QUERY SELECT 'STALE'::text, 'SOURCE_CHANGED'::text; RETURN;\n"
       + '    END IF;\n'],
      ['        JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id\n'
       + '        LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = cu.source_turn_id\n',
       '        LEFT JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id\n'
       + `        LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = ${MANIFEST_TURN}\n`],
    ],
  },
  {
    key: 'lock',
    origin: '0195_s8b_07_replay_original_audio_source_truth_v1.sql',
    header: 'FUNCTION public.replay_lock_source_manifest_v1(',
    edits: [
      ['                         JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id\n'
       + '                         JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = cu.source_turn_id\n',
       `                         -- ${TAG}): a source-first item names its turn directly.\n`
       + '                         LEFT JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id\n'
       + `                         JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = ${MANIFEST_TURN}\n`],
    ],
  },
  {
    key: 'resolve-windows',
    origin: '0195_s8b_07_replay_original_audio_source_truth_v1.sql',
    header: 'FUNCTION public.replay_resolve_source_windows_v1(',
    edits: [
      ['           cu.source_turn_id AS turn_id, vs.turn_id AS voiced_turn,',
       '           coalesce(mi.personal_source_turn_id, cu.source_turn_id) AS turn_id, mi.personal_source_turn_id AS source_turn,\n'
       + '           vs.turn_id AS voiced_turn,'],
      ['      LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = cu.source_turn_id\n'
       + "     WHERE si.selection_spec_version_id = p_selection_spec_version_id AND mi.original_medium <> 'ORIGINAL_TEXT'\n",
       '      LEFT JOIN public.conversation_turn_voice_sources vs\n'
       + '        ON vs.turn_id = coalesce(mi.personal_source_turn_id, cu.source_turn_id)\n'
       + "     WHERE si.selection_spec_version_id = p_selection_spec_version_id AND mi.original_medium <> 'ORIGINAL_TEXT'\n"],
      ["    IF v_manifest.source_class <> 'MY_WORLD' OR v_item.original_medium <> 'ORIGINAL_AUDIO' OR v_item.unit_id IS NULL\n",
       `    -- ${TAG}, §5): a source-first item is its whole turn: no unit, and no partial-turn selection exists.\n`
       + "    IF v_manifest.source_class <> 'MY_WORLD' OR v_item.original_medium <> 'ORIGINAL_AUDIO'\n"
       + '       OR (v_item.unit_id IS NULL AND v_item.source_turn IS NULL)\n'],
      ['    ELSIF v_item.unit_user <> p_creator OR v_item.source_user <> p_creator THEN\n',
       '    ELSIF (v_item.unit_id IS NOT NULL AND v_item.unit_user <> p_creator) OR v_item.source_user <> p_creator THEN\n'],
      ["    ELSIF v_item.anchor_kind <> 'WHOLE_ITEM' OR v_item.selected_units <> v_item.turn_units THEN\n",
       "    ELSIF v_item.anchor_kind <> 'WHOLE_ITEM' OR (v_item.unit_id IS NOT NULL AND v_item.selected_units <> v_item.turn_units) THEN\n"],
      ['           vs.anchor_end_ms AS b, min(cu.source_role) AS unit_role, max(cu.source_role) AS unit_role_max\n',
       '           vs.anchor_end_ms AS b, min(coalesce(cu.source_role, mi.personal_source_role)) AS unit_role,\n'
       + '           max(coalesce(cu.source_role, mi.personal_source_role)) AS unit_role_max\n'],
      ['      JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id\n'
       + '      JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = cu.source_turn_id\n',
       '      LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id\n'
       + '      JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = coalesce(mi.personal_source_turn_id, cu.source_turn_id)\n'],
      ['      SELECT si.selected_ordinal AS ord, mi.original_medium, cu.source_turn_id AS turn_id\n',
       '      SELECT si.selected_ordinal AS ord, mi.original_medium, coalesce(mi.personal_source_turn_id, cu.source_turn_id) AS turn_id\n'],
      ['             (SELECT count(*)::integer FROM public.conversation_units x WHERE x.source_turn_id = vs.turn_id) AS units\n',
       `             -- ${TAG}): a source-first window binds its turn, never how much of it was analysed.\n`
       + "             CASE WHEN v_manifest.personal_source_basis = 'SOURCE_TURNS' THEN NULL::integer\n"
       + '                  ELSE (SELECT count(*)::integer FROM public.conversation_units x WHERE x.source_turn_id = vs.turn_id) END AS units\n'],
    ],
  },
  {
    key: 'window-binding',
    origin: '0195_s8b_07_replay_original_audio_source_truth_v1.sql',
    header: 'FUNCTION public.replay_derive_source_window_binding_v1(',
    edits: [
      ["                             || '|units=' || v_rows.unit_count::text || '|recording=' || lower(v_rows.recording_id::text)\n",
       `                             -- ${TAG}): a source-first window names its turn and no unit count.\n`
       + "                             || CASE WHEN v_rows.unit_count IS NULL THEN '|source=TURN'\n"
       + "                                     ELSE '|units=' || v_rows.unit_count::text END\n"
       + "                             || '|recording=' || lower(v_rows.recording_id::text)\n"],
    ],
  },
  {
    key: 'moments',
    origin: '0183_s8b_02_voice_foundation_v1.sql',
    header: 'FUNCTION replay_private.read_my_replay_moments_v1(',
    edits: [
      ['                THEN (SELECT cu.committed_text FROM public.conversation_units cu\n'
       + '                       WHERE cu.id = mi.personal_conversation_unit_id) END\n',
       `                -- ${TAG}): a source-first item's text is its turn's own text. A spoken turn is\n`
       + '                -- ORIGINAL_TEXT only once its recording can no longer be read (final decision 2): its words are\n'
       + '                -- then shown, and moments v2 says so (voice_unavailable); they never pass for its voice.\n'
       + '                THEN coalesce((SELECT cu.committed_text FROM public.conversation_units cu\n'
       + '                                WHERE cu.id = mi.personal_conversation_unit_id),\n'
       + '                              (SELECT t.content FROM public.conversation_turns t\n'
       + '                                WHERE t.id = mi.personal_source_turn_id)) END\n'],
    ],
  },
  {
    key: 'moment-analysis',
    origin: '0169_replay_personal_secure_integration_erasure_v1.sql',
    header: 'FUNCTION replay_private.read_my_replay_moment_analysis_v1(',
    edits: [
      ['v_point.represented_session_position', 'v_tc', 7],
      ['  v_digest text;\n', '  v_digest text;\n  v_tc integer;\n'],
      ['  IF NOT FOUND THEN\n    RETURN;\n  END IF;\n  IF v_view.viewing_state <> \'VIEWABLE\' THEN\n',
       '  IF NOT FOUND THEN\n    RETURN;\n  END IF;\n'
       + `  -- ${TAG}, §7): the position whose analysis this moment shows - its own, or the sealed one it holds.\n`
       + '  v_tc := coalesce(v_point.held_session_position, v_point.represented_session_position);\n'
       + '  IF v_view.viewing_state <> \'VIEWABLE\' THEN\n'],
      ['  SELECT m.personal_session_id INTO v_session FROM public.replay_source_manifest_versions m\n',
       "  IF v_point.analysis_state = 'ABSENT' THEN\n"
       + "    RETURN QUERY SELECT 'NOT_ANALYZED'::text, p_selected_ordinal, v_tc, NULL::jsonb;\n"
       + '    RETURN;\n'
       + '  END IF;\n'
       + '  SELECT m.personal_session_id INTO v_session FROM public.replay_source_manifest_versions m\n'],
    ],
  },
  {
    key: 'prepare-wrapper',
    origin: '0169_replay_personal_secure_integration_erasure_v1.sql',
    header: 'FUNCTION replay_private.prepare_my_replay_preview_v1(',
    edits: [
      ["                                       WHEN 'REPLAY_ANALYTICAL_PROJECTION_OPEN_HEAD' THEN 'MOMENT_NOT_SEALED'\n", ''],
    ],
  },
  {
    key: 'transient-reason',
    origin: '0206_s8b_07_replay_export_audio_v1.sql',
    header: 'FUNCTION voice_private.transient_unavailable_reason_v1(',
    edits: [
      ['      LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = cu.source_turn_id\n',
       `      -- ${TAG}): a source-first item names its turn directly.\n`
       + `      LEFT JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = ${MANIFEST_TURN}\n`],
    ],
  },
  {
    key: 'complete-job',
    origin: '0207_s8b_07_replay_distribution_delivery_v1.sql',
    header: 'FUNCTION public.server_complete_transient_media_job_v1(',
    edits: [
      ['                         JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id\n'
       + '                         JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = cu.source_turn_id\n',
       `                         -- ${TAG}): a source-first item names its turn directly.\n`
       + '                         LEFT JOIN public.conversation_units cu ON cu.id = i.personal_conversation_unit_id\n'
       + `                         JOIN public.conversation_turn_voice_sources vs ON vs.turn_id = ${MANIFEST_TURN}\n`],
    ],
  },
  {
    key: 'approvers',
    origin: '0208_s8b_07_replay_dist_01_v1.sql',
    header: 'FUNCTION public.derive_replay_distribution_required_approvers_v1(',
    edits: [
      ['      LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id\n'
       + '     WHERE si.selection_spec_version_id = version.selection_spec_version_id\n'
       + "       AND (mi.source_class IS DISTINCT FROM 'MY_WORLD'\n"
       + '            OR mi.personal_conversation_unit_id IS NULL\n',
       '      LEFT JOIN public.conversation_units cu ON cu.id = mi.personal_conversation_unit_id\n'
       + `      -- ${TAG}, §16): a source-first item is the creator's own turn of this Session, in its captured role.\n`
       + '      LEFT JOIN public.conversation_turns ct ON ct.id = mi.personal_source_turn_id\n'
       + '     WHERE si.selection_spec_version_id = version.selection_spec_version_id\n'
       + "       AND (mi.source_class IS DISTINCT FROM 'MY_WORLD'\n"
       + '            OR (mi.personal_conversation_unit_id IS NULL AND mi.personal_source_turn_id IS NULL)\n'
       + '            OR (ct.id IS NOT NULL AND (ct.user_id IS DISTINCT FROM creator\n'
       + '                                       OR ct.session_id IS DISTINCT FROM mi.personal_session_id\n'
       + '                                       OR ct.role IS DISTINCT FROM mi.personal_source_role))\n'],
    ],
  },
  {
    key: 'availability',
    origin: '0202_s8b_07_replay_historical_availability_v1.sql',
    header: 'FUNCTION public.server_read_replay_version_availability_v1(',
    edits: [
      ['      SELECT p.selected_ordinal AS ord, p.represented_session_position AS tc\n',
       `      -- ${TAG}, §7): a moment's analysis is placed at the position it shows (its own or the one it holds);\n`
       + '      -- an ABSENT moment has none to place.\n'
       + '      SELECT p.selected_ordinal AS ord, coalesce(p.held_session_position, p.represented_session_position) AS tc,\n'
       + '             p.analysis_state AS state\n'],
      ['           CASE WHEN v_session_state <> \'RECORDED\' THEN v_session_state\n',
       "           CASE WHEN pp.state = 'ABSENT' THEN 'NOT_ANALYZED'\n"
       + '                WHEN v_session_state <> \'RECORDED\' THEN v_session_state\n'],
      ["           CASE WHEN v_session_state <> 'RECORDED' OR k.sp IS NULL THEN NULL\n",
       "           CASE WHEN pp.state = 'ABSENT' OR v_session_state <> 'RECORDED' OR k.sp IS NULL THEN NULL\n"],
      ["           CASE WHEN v_session_state = 'RECORDED' AND k.sp IS NOT NULL THEN pc.n END,\n"
       + "           CASE WHEN v_session_state = 'RECORDED' AND k.sp IS NOT NULL THEN pc.at END\n"
       + '      FROM completing k LEFT JOIN placed pc ON pc.ord = k.ord\n',
       "           CASE WHEN pp.state <> 'ABSENT' AND v_session_state = 'RECORDED' AND k.sp IS NOT NULL THEN pc.n END,\n"
       + "           CASE WHEN pp.state <> 'ABSENT' AND v_session_state = 'RECORDED' AND k.sp IS NOT NULL THEN pc.at END\n"
       + '      FROM completing k JOIN points pp ON pp.ord = k.ord LEFT JOIN placed pc ON pc.ord = k.ord\n'],
    ],
  },
  {
    // RR-8 (a video for every Replay): a Replay of written messages alone has no recording run. Its export audio is the
    // silence of its written paces, laid out by the same rule; every other refusal of the layout is kept.
    key: 'export-layout',
    origin: '0206_s8b_07_replay_export_audio_v1.sql',
    header: 'FUNCTION voice_private.transient_export_layout_v1(',
    edits: [
      ['  IF v_runs = 0 OR v_pending THEN\n',
       `  -- ${TAG}, RR-8): a Replay of written messages alone is laid out on its paces alone; its parts are silence.\n`
       + '  IF (v_runs = 0 AND v_texts = 0) OR v_pending THEN\n'],
    ],
  },
  {
    // The Product Owner's final decision 1 (2026-12-01): a conversation's Replay list is its NEWEST 100, newest first. The
    // bound of 100 is approved and kept; nothing saved is deleted to make room, and an older Replay stays readable by id.
    key: 'conversation-list',
    origin: '0169_replay_personal_secure_integration_erasure_v1.sql',
    header: 'FUNCTION replay_private.list_my_conversation_replays_v1(',
    edits: [
      ['     ORDER BY r.created_at, r.id\n',
       `     -- ${TAG}, final decision 1): the newest 100, newest first; an older Replay is kept, only not listed.\n`
       + '     ORDER BY r.created_at DESC, r.id DESC\n'],
    ],
  },
  {
    // The Product Owner's final decision 3 (2026-12-01): every viewable Replay can be made into a video, a Replay left at
    // preview before 0209 included. The hint offers it; the preparation finalizes it through the engine (below).
    key: 'video-hint',
    origin: '0207_s8b_07_replay_distribution_delivery_v1.sql',
    header: 'FUNCTION replay_private.read_my_replay_video_availability_v1(',
    edits: [
      ['    JOIN public.replay_version_finalizations f ON f.replay_version_id = v.id AND f.replay_id = v.replay_id\n'
       + '    JOIN public.replay_render_contract_versions c\n'
       + '      ON c.id = v.render_contract_version_id AND c.source_window_binding_digest IS NOT NULL\n'
       + '   WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id;\n',
       '    JOIN public.replay_render_contract_versions c\n'
       + '      ON c.id = v.render_contract_version_id AND c.source_window_binding_digest IS NOT NULL\n'
       + '   WHERE v.id = p_replay_version_id AND v.replay_id = p_replay_id\n'
       + `     -- ${TAG}, final decision 3): every viewable Replay can be made into a video: a finalized\n`
       + '     -- version, or the current version of a Replay left at preview before 0209, which the engine\'s own finalization\n'
       + '     -- completes when the video is prepared (prepare_my_replay_video_package_v1). No retired command; nothing recreated.\n'
       + '     AND (EXISTS (SELECT 1 FROM public.replay_version_finalizations f\n'
       + '                   WHERE f.replay_version_id = v.id AND f.replay_id = v.replay_id)\n'
       + "          OR (r.current_lifecycle = 'PREVIEW_READY'\n"
       + '              AND EXISTS (SELECT 1 FROM public.replay_current_version_state cv\n'
       + '                           WHERE cv.replay_id = v.replay_id AND cv.current_replay_version_id = v.id)));\n'],
    ],
  },
  {
    // The Product Owner's final decision 3 (2026-12-01): the video of a Replay left at preview before 0209 finalizes its
    // exact current version first, by the frozen I-06B finalization the one act runs, under the one gate binding and with
    // its launch evidence, inside the preparation's own block: a refusal at any later step leaves nothing behind.
    key: 'video-prepare',
    origin: '0207_s8b_07_replay_distribution_delivery_v1.sql',
    header: 'FUNCTION replay_private.prepare_my_replay_video_package_v1(',
    edits: [
      ['  v_hint record;\nBEGIN\n', '  v_hint record;\n  v_unfinished boolean;\n  v_gate record;\n  v_finalize uuid;\nBEGIN\n'],
      ['  BEGIN\n    IF v_publish THEN\n      SELECT d.experience_id INTO v_experience\n',
       `  -- ${TAG}, final decision 3): a Replay left at preview before 0209 is finalized by the engine first.\n`
       + '  v_unfinished := NOT EXISTS (SELECT 1 FROM public.replay_version_finalizations f\n'
       + '                               WHERE f.replay_version_id = p_replay_version_id AND f.replay_id = p_replay_id);\n'
       + '  IF v_unfinished THEN\n'
       + '    SELECT * INTO v_gate FROM replay_private.bind_replay_launch_gate_v1();\n'
       + "    IF v_gate.verdict <> 'ALLOW' THEN\n"
       + "      RETURN QUERY SELECT 'NOT_AVAILABLE_NOW'::text, NULL::uuid, p_destination_action;\n"
       + '      RETURN;\n'
       + '    END IF;\n'
       + '  END IF;\n'
       + '  BEGIN\n'
       + '    IF v_unfinished THEN\n'
       + "      v_finalize := replay_private.derive_identity_v1('REPLAY_VIDEO_FINALIZE', v_user, p_command_id);\n"
       + '      PERFORM 1 FROM public.finalize_replay_version_v1(v_finalize, p_replay_id, p_replay_version_id);\n'
       + '      INSERT INTO replay_private.personal_replay_launch_evidence\n'
       + '        (command_kind, command_id, replay_id, capability_scope, restriction_version, feature_flag_state,\n'
       + '         launch_requirements_state, bound_at)\n'
       + "      VALUES ('FINALIZE', v_finalize, p_replay_id, 'PERSONAL_REPLAY', v_gate.restriction_version,\n"
       + '              v_gate.feature_flag_state, v_gate.launch_requirements_state, clock_timestamp())\n'
       + '      ON CONFLICT ON CONSTRAINT personal_replay_launch_evidence_pk DO NOTHING;\n'
       + '    END IF;\n'
       + '    IF v_publish THEN\n'
       + '      SELECT d.experience_id INTO v_experience\n'],
    ],
  },
];

function occurrences(text, part) {
  let n = 0;
  for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + part.length)) n += 1;
  return n;
}

export function extractStatement(sql, header) {
  const at = sql.search(new RegExp(`CREATE (?:OR REPLACE )?${header.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  if (at < 0) throw new Error(`no statement for ${header}`);
  const open = /\bAS\s+(\$[A-Za-z_]*\$)/u.exec(sql.slice(at));
  if (!open) throw new Error(`no body for ${header}`);
  const bodyStart = at + open.index + open[0].length;
  const bodyEnd = sql.indexOf(open[1], bodyStart);
  const end = sql.indexOf(';', bodyEnd + open[1].length);
  return { statement: sql.slice(at, end + 1), body: sql.slice(bodyStart, bodyEnd) };
}

export function substitutedStatement(substitution) {
  const origin = readFileSync(new URL(substitution.origin, MIGRATIONS), 'utf8');
  let { statement } = extractStatement(origin, substitution.header);
  statement = statement.replace(/^CREATE (?:OR REPLACE )?FUNCTION /u, 'CREATE OR REPLACE FUNCTION ');
  for (const [from, to, times = 1] of substitution.edits) {
    const n = occurrences(statement, from);
    if (n !== times) throw new Error(`${substitution.key}: an edit must match exactly ${times}, matched ${n}: ${from.slice(0, 80)}`);
    statement = statement.split(from).join(to);
  }
  return statement;
}

/** Whether 0209 is applied to the database `rows` reaches (its one-act open exists). */
export async function replayRecoveryApplied(rows) {
  const [{ applied }] = await rows("SELECT to_regprocedure('replay_private.open_my_replay_selection_v1(uuid,uuid,uuid,uuid,uuid)') IS NOT NULL AS applied");
  return applied;
}

/** The 0209 successor of a function an earlier migration's statement `header` (from `originPrefix`) created, if any. */
export function replayRecoverySuccessor(header, originPrefix) {
  return SUBSTITUTIONS.find((s) => s.header === header && s.origin.startsWith(originPrefix)) ?? null;
}

export function substitutedBody(substitution) {
  return extractStatement(substitutedStatement(substitution), substitution.header).body;
}
