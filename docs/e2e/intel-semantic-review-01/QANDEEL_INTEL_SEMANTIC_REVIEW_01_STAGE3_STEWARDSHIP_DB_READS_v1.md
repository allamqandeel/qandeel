# Stewardship (ISR-01 ARC 1 Stage 3, WP3.1): proposed database reads for the integration owner

> **Realized (integration owner, 2026-12-20).** Read 1 is `public.server_read_stewardship_world_v1` in 0281 section 5,
> with the shape below. `actsThisEpisode` uses the better option: the act takes an optional `episodeId`, and 0281
> records it in the act decision's `subject_ids`, so the count is exact. `acts` reads 0281's act membership table.
> `embedding` is always `null` for now: the similarity signal works from text alone.

Lane A coded against a mockable port (`StewardshipStore` in `stewardship.repository.ts`). It wrote no migration. This
note is for the owner of `database/migrations/0281*`. Everything below is a **proposal**. Nothing here exists in the
database until 0281 (or a later migration) adds it.

## Read 1: `public.server_read_stewardship_world_v1`

```sql
public.server_read_stewardship_world_v1(p_user_id uuid, p_session_id uuid, p_episode_id uuid) RETURNS jsonb
-- SECURITY DEFINER, service_role only (REVOKE from PUBLIC, anon, authenticated), STABLE, search_path pinned.
```

### Gate

The read returns `NULL` (and the worker does nothing) unless every one of these holds, decided in the read's own
transaction:

- the person's STEWARDSHIP activation mode is SHADOW or ACTIVE (LEGACY and HELD return `NULL`);
- understanding and knowledge are usable;
- analysis is permitted under current consent;
- the person is not barred (deletion or suppression);
- the episode belongs to the person and to `p_session_id`, and it has ended.

The read never returns another person's rows.

### Shape

The repository's `readStewardshipWorld` parses this shape defensively. A malformed row is dropped, never guessed.

```jsonc
{
  "now": "<timestamptz, the read's clock>",
  "episode": { "episodeId": "uuid", "sessionId": "uuid", "endedAt": "<timestamptz>" },
  "topics": [{                          // topics in force for the person (not retired/merged away), bounded (proposal: 200, newest revision first)
    "threadId": "uuid",
    "name": "text|null", "gist": "text|null",          // current name / gist in force
    "headRevisionId": "uuid|null",                     // cognition_private.revision_head_v1 for the topic (the act's basis)
    "establishedAt": "<timestamptz>",
    "revisedAt": "<timestamptz|null>",                 // newest ledger revision naming the topic (any author)
    "revisingEpisodeOpen": true,                       // see "Episode openness" below; omitted = treated as OPEN
    "personNamed": false,                              // the name in force was set by a PERSON revision
    "personReinstated": false,                         // a PERSON revision in force reinstated the topic
    "personEvidenceItems": 0,                          // count of evidence items in force citing a USER unit of this topic with a supporting owner
    "embedding": [0.0] | null,                         // optional: the topic's stored embedding if one exists; null is fine
    "units": [{                                        // committed units attributed to the topic in force, bounded (proposal: newest 40)
      "cuId": "uuid", "speaker": "USER|ASSISTANT", "text": "text",
      "sessionId": "uuid", "ordinal": 0, "committedAt": "<timestamptz>",
      "hearingDoubtful": false,                        // voice hearing doubt of the unit, as Stage 2 reads it
      "attributionAuthor": "INTERPRETATION|RECONCILIATION|CONSOLIDATION|STEWARDSHIP|PERSON|OPERATOR|null",
      "attributionRevisedAt": "<timestamptz|null>",    // the attribution revision in force, null if never revised
      "attributionEpisodeOpen": false,
      "evidence": [{ "itemId": "uuid", "itemKind": "CODE", "subjectThreadId": "uuid|null", "owner": "STATED|IMPLIED|CONFIRMED|DENIED|REPORTED|..." }]
    }]
  }],
  "relations": [{ "threadId": "uuid", "relatedThreadId": "uuid", "relation": "PART_OF|CONTAINS|RELATED|NOT_RELATED|...", "author": "..." }],
  "acts": [{                                           // STEWARDSHIP and PERSON acts, newest first, bounded (proposal: 50)
    "actId": "uuid", "author": "STEWARDSHIP|PERSON", "kind": "MERGE|...", "committedAt": "<timestamptz>",
    "threadIds": ["uuid"], "cuIds": ["uuid"]           // every topic and unit the act touched
  }],
  "actsThisEpisode": 0                                 // see below
}
```

### Semantics the worker relies on

- **Episode openness.** For an anchored revision, the revising episode is its anchor session's episode. For an
  unanchored revision, it is open if any of the person's episodes that was open at its commit is still open.
  `revisingEpisodeOpen` / `attributionEpisodeOpen` = that episode has not ended. The service's §2.3 window is
  "that episode has ended AND `now - max(establishedAt, revisedAt) >= window`" (24 h by default).
- **`actsThisEpisode`.** The number of STEWARDSHIP act decisions with outcome APPLIED or SHADOW_ONLY recorded for this
  episode. The 0281 act carries no episode link. Proposal: count those recorded at or after `episode.endedAt` and
  before the person's next episode ended. Better still, let 0281 store the triggering episode id on the act's decision
  record. The service bounds acts at 3 per episode either way; this count makes the bound hold across processes.
- **`acts`.** Act-level history needs `act_id` (and the act kind) visible on the ledger rows the act wrote. That is
  what the "no reversal without a unit committed after it" rule compares against.
- **Order and bounds.** These are needed so one call stays bounded. The service further bounds what it sends to the
  model: 12 units per topic and 3 candidate destinations.
- **No content leaves the function except unit text.** The worker sends that text, behind refs, to the STEWARDSHIP
  role only.

## Read 2: none beyond the 0281 act writer

The worker writes through `public.server_record_understanding_act_v1(p_user_id uuid, p_act jsonb)` as 0281 built it.
That call returns `(outcome, reason_code, revision_ids uuid[], established_thread_id uuid)`. The repository reads
`outcome` and `reason_code` from the first row only. No other write is used.

## Item 3: feature family (a proposed 0281 widening, not a read)

STEWARDSHIP's provider calls are accounted under the existing `CONSOLIDATION` ledger family. The 0270 CHECK, and
`AI_FEATURE_FAMILIES` that mirrors it (pinned by `tests/s8b-02-voice-foundation-contract.test.mjs`), have no
`STEWARDSHIP` family. If the integration owner wants stewardship costs separable, 0281 should:

1. add `'STEWARDSHIP'` to the CHECK;
2. add it to `AI_FEATURE_FAMILIES`;
3. re-anchor the s8b-02 test;
4. change the literal in `stewardship-binding.ts` and the `ADAPTER_CENSUS` entry in
   `tests/ai-cost-01-provider-neutral-cost-credit-ledger-contract.test.mjs`.

## Item 4: act encoding as built (to be checked against the 0281 writer)

- **Allowed keys.** Every act uses only the 0281 allowed keys. A STEWARDSHIP act never carries `sessionId` or
  `sourceCuId`.
- **Basis.** The basis names exactly:
  - MERGE: `threadId` and `intoThreadId`;
  - REINSTATE, RETIRE, RENAME, REDESCRIBE, RELATE: `threadId`;
  - SPLIT: `fromThreadId`;
  - MOVE: `toThreadId`;
  - DETACH: `{}`.
- **Subjects and moves.** Subjects are `[{cuId}]`. RETIRE moves are `[{cuId, toThreadId|null}]`.
- **Statements.** The SPLIT and REDESCRIBE statement is `evidence.statement`. There is no top-level `statement`.
- **Evidence item.**
  - Shape: `{itemId, responsibility:'STEWARDSHIP', itemClass, itemKind, subjectId, sessionId, sourceCuId,
    promptVersion, references:[{cuId, owner}]}`.
  - `itemClass` is IDENTITY for MERGE (its references are the person's own units only) and KNOWLEDGE otherwise.
  - CONFIRMED is recorded as STATED (consolidation's rule).
  - The item's `sessionId` / `sourceCuId` are those of the first USER unit cited.
- **Item kinds.** TOPIC_IDENTITY_MERGE, TOPIC_REINSTATEMENT, TOPIC_RETIREMENT, TOPIC_SPLIT, UNIT_ATTRIBUTION,
  UNIT_DETACHMENT, TOPIC_NAME, TOPIC_GIST, TOPIC_RELATION. 0238 checks item kinds by pattern only
  (`^[A-Z][A-Z0-9_]{2,63}$`), so no widening is needed.
