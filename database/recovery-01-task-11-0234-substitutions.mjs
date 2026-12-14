// RECOVERY-01 Task 11 (migration 0234, permanent voice messages): the exact edits 0234 makes to the functions it
// forward-replaces.
//
// Every function 0234 re-creates is its latest defining statement, verbatim, with only the edits listed here (the 0183 /
// 0186 / 0190 / 0191 / 0192 precedent). verify-migration-0234 re-derives each statement from its origin file and these
// edits, requires the result to equal the statement written in 0234, and the live `prosrc` to equal that statement's body.
// Earlier verifiers that pin one of these bodies byte for byte read `substitutedBody` once 0234 is applied.
import { readFileSync } from 'node:fs';
import { extractStatement } from './voice-foundation-0183-substitutions.mjs';

const MIGRATIONS = new URL('./migrations/', import.meta.url);

export const MIGRATION_0234 = '0234_recovery_01_task_11_permanent_voice_messages_v1.sql';

// The comment lines every edit adds start with this tag, so a reader of the live body can find them.
const TAG = 'RECOVERY-01 Task 11 (0234';

export const SUBSTITUTIONS = [
  {
    // A voice note accepted under VOICE_RECORDING_V4 has no automatic expiry: it stays until its owner deletes it or the
    // account is erased. A note accepted before 0234 keeps the 30 days its owner agreed to (the CHECK accepts both).
    key: 'accept-permanent-note',
    origin: '0183_s8b_02_voice_foundation_v1.sql',
    header: 'FUNCTION public.server_accept_voice_note_v1(',
    edits: [
      [
        "     SET recording_state = 'STORED', accepted_at = v_now, retention_expires_at = v_now + interval '30 days',\n",
        `     -- ${TAG}): accepted under VOICE_RECORDING_V4, a voice note has no automatic expiry.\n`
        + "     SET recording_state = 'STORED', accepted_at = v_now, retention_expires_at = 'infinity'::timestamptz,\n",
      ],
      [
        "  RETURN QUERY SELECT 'ACCEPTED'::text, v_now, v_now + interval '30 days';\n",
        "  RETURN QUERY SELECT 'ACCEPTED'::text, v_now, 'infinity'::timestamptz;\n",
      ],
    ],
  },
  {
    // The store's reconcile also knows the archived audio of QANDEEL's replies: a voice-reply key with no archive row is
    // unknown and queued for erasure; one with a row is kept.
    key: 'reconcile-reply-archives',
    origin: '0185_s8b_02_voice_media_lifecycle_v1.sql',
    header: 'FUNCTION public.server_enqueue_unknown_voice_media_v1(',
    edits: [
      [
        "   WHERE k ~ '^voice-(note|call)/[0-9a-f-]{36}$'\n",
        "   WHERE k ~ '^voice-(note|call|reply)/[0-9a-f-]{36}$'\n",
      ],
      [
        "  ON CONFLICT ON CONSTRAINT media_erasure_queue_pk DO NOTHING;\n",
        `     -- ${TAG}): the archived audio of a reply is known while its archive row exists.\n`
        + '     AND NOT EXISTS (SELECT 1 FROM voice_private.live_reply_archives a WHERE a.storage_key = k)\n'
        + '  ON CONFLICT ON CONSTRAINT media_erasure_queue_pk DO NOTHING;\n',
      ],
    ],
  },
  {
    // The governed account erasure: the archived reply audio is queued and tracked in media_pending like every voice
    // key, and its rows leave with the account's voice rows.
    key: 'erase-reply-archives',
    origin: '0186_s8b_03_personal_voice_notes_v1.sql',
    header: 'FUNCTION account_erasure_private.erase_voice_v1(',
    edits: [
      [
        '  DELETE FROM public.conversation_turn_voice_sources vs WHERE vs.user_id = p_user;\n',
        `  -- ${TAG}): the archived audio of QANDEEL's replies to the account's voice notes: queued, tracked, gone.\n`
        + '  INSERT INTO introduction_sharing_private.media_erasure_queue (storage_key, not_before)\n'
        + '  SELECT a.storage_key,\n'
        + "         CASE WHEN a.archive_state = 'PENDING_UPLOAD'\n"
        + '              THEN greatest(clock_timestamp(), a.upload_deadline + voice_private.late_upload_grace_v1())\n'
        + '              ELSE clock_timestamp() END\n'
        + '    FROM voice_private.live_reply_archives a WHERE a.user_id = p_user\n'
        + '  ON CONFLICT ON CONSTRAINT media_erasure_queue_pk DO NOTHING;\n'
        + '  INSERT INTO account_erasure_private.media_pending (deletion_id, storage_key)\n'
        + '  SELECT p_deletion_id, a.storage_key FROM voice_private.live_reply_archives a WHERE a.user_id = p_user\n'
        + '  ON CONFLICT DO NOTHING;\n'
        + '  DELETE FROM voice_private.live_reply_archives a WHERE a.user_id = p_user;\n'
        + '  DELETE FROM public.conversation_turn_voice_sources vs WHERE vs.user_id = p_user;\n',
      ],
    ],
  },
];

const occurrences = (text, needle) => text.split(needle).length - 1;

// One substitution's statement as 0234 writes it: the origin's statement with exactly the declared edits.
export function substitutedStatement(substitution) {
  const origin = readFileSync(new URL(substitution.origin, MIGRATIONS), 'utf8').replace(/\r\n/gu, '\n');
  let { statement } = extractStatement(origin, substitution.header);
  statement = statement.replace(/^CREATE (?:OR REPLACE )?FUNCTION /u, 'CREATE OR REPLACE FUNCTION ');
  for (const [from, to] of substitution.edits) {
    const n = occurrences(statement, from);
    if (n !== 1) throw new Error(`${substitution.key}: an edit must match exactly once, matched ${n}: ${from.slice(0, 80)}`);
    statement = statement.replace(from, () => to);
  }
  return statement;
}

// The body of one substitution's 0234 statement: what an earlier verifier that pins the function expects once 0234 is
// applied. Derived from the declared edits, never copied, so an earlier pin and 0234 cannot drift.
export function substitutedBody(key) {
  const substitution = SUBSTITUTIONS.find((s) => s.key === key);
  if (!substitution) throw new Error(`no 0234 substitution named ${key}`);
  return extractStatement(substitutedStatement(substitution), substitution.header).body;
}

// The 0234 successor of a function an earlier migration defines, or null.
export function permanentVoiceSuccessor(header) {
  return SUBSTITUTIONS.find((s) => s.header === header) ?? null;
}

// The voice_private functions 0234 adds (named in its ACL block and created there, not forward-replaced): what an earlier
// verifier that censuses voice_private counts once 0234 is applied.
export function voiceInternals0234() {
  const text = readFileSync(new URL(MIGRATION_0234, MIGRATIONS), 'utf8');
  const acl = text.indexOf('  FOREACH fn IN ARRAY ARRAY[');
  return [...text.slice(acl, text.indexOf('] LOOP', acl)).matchAll(/'(voice_private\.([a-z_0-9]+)\([^']*\))'/gu)]
    .filter((m) => text.includes(`CREATE FUNCTION voice_private.${m[2]}(`)).map((m) => m[1]);
}

// Whether migration 0234 is applied to the database `rows` reads (the probe every re-anchored verifier uses).
export async function permanentVoiceApplied(rows) {
  // The catalogue, readable by every role (a fixture may probe as service_role, which has no usage of voice_private).
  const [{ applied }] = await rows(`SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'voice_private' AND c.relname = 'live_reply_archives') AS applied`);
  return applied;
}
