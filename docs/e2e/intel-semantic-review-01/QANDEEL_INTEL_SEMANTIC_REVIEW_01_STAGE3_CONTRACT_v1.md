# ANDEEL — INTEL-SEMANTIC-REVIEW-01 — ARC 1 Stage 3 (Knowledge Stewardship) — Frozen Validation and Writer Contract (v1)

**Status:** **CLOSED — MERGED WITH CONDITIONAL ENGINEERING ACCEPTANCE** (PR #439 merged as `580c84c3`, 2026-12-21, the
Product Owner's "Stage 3 — Final Merge Authorization"; [decisions §6.12](QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_AUTHORIZATION_DECISIONS_v1.md);
accepted earlier as CONDITIONAL ENGINEERING ACCEPTANCE, decisions §6.8). ARC 1 independent acceptance: NOT PASSED.
- Final code `ee041621`: interpretation v8, consolidation v6, stewardship v5.
- Unmet objectives are owned as `QAN-BL-INTEL-33` … `38`, NOT PASSED.
- Personal acceptance: DEFERRED TO FIE — NOT PASSED (`QAN-BL-INTEL-32`).

The contract was frozen at the first execution checkpoint (2026-12-20), before any Stage 3 code; its amendments below
are its history.

**Authority:**
- [Stage 3 authorization decisions](QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_AUTHORIZATION_DECISIONS_v1.md) (D-S3-1 … 9; amendments A – D);
- the Phase C contract's CA-01 (revisable understanding), CA-02 (one definition of a topic), PO-10 (world corrections), §6.2 WP3.1 – WP3.4, §9.5 (repair of W) and §10.4 (ARC 1 rows).

This contract interprets those texts where they leave the means open. It changes no threshold.

## 1. What already exists (used, not rebuilt)

**The ledger and its writer:**
- `cognition_private.understanding_revisions` (`0242`): append-only; kinds REATTRIBUTION, NAME, GIST, RELATION, MERGE, SPLIT, RETIREMENT, REINSTATEMENT, READING_VERSION; authors INTERPRETATION, RECONCILIATION, CONSOLIDATION, STEWARDSHIP, PERSON, OPERATOR.
- Its rules: the basis must be the head; a merge needs IDENTITY evidence; merge or retirement only of a topic in force; reinstatement exactly of the merge or retirement in force; the resurrection guard; the per-Session bounds (no hindsight).
- `public.server_record_understanding_revision_v1`, keyed by the author's responsibility mode. PERSON and OPERATOR acts are STEWARDSHIP's; `0258` B-6.4: HELD never stops a PERSON revision.

**Grounding, readers and establishment:**
- The grounded writer `server_record_grounded_revision_v1` (`0272`): an evidence item, its statement and the revision, all or none.
- The projection primitives and every re-pointed reader (`0253`): names, attribution and status. A merged or retired topic is not drawn in the current world; the as-of projection serves Replay.
- The establishment at an instant without a founding conversation (`0278`), using the canonical identities and the one placement engine (`0068`).

**Surrounding surfaces:**
- The person's alias ledger (`0198` / `0208`): the rename route that exists.
- Consent and erasure (`0236` / `0237` / `0256`); the activation modes and decision records (`0241`).

## 2. The writer contract (migrations `0281` and `0282`)

### 2.1 Ledger forms added by `0281` (additive)

1. **Re-attribution to no topic reuses `0272`'s form** (amendment 1, §7): a REATTRIBUTION of ONE unit marked
   `detached`, recorded in the ledger of the topic the unit leaves and accepted only while the unit is attributed to it
   (`REVISION_DETACH_NOT_ATTRIBUTED`); `projected_unit_results_v1` and `understanding_attribution_at_v1` already read it
   as no topic, and a later re-attribution wins. No new revision kind is added. A strand (emerging focus) is detached by
   detaching each of its units (the act writer expands it).
2. **The act identity** — a nullable column `act_id uuid` on the ledger. Every revision written by one act carries the same id (§2.2). Earlier rows keep NULL (no backfill; rows are never edited).
3. **A PERSON merge rests on the person's act** (CA-01 item 4: "the same subject on the person's own words" — the person's own command is those words).
   - MERGE still needs IDENTITY evidence for every other author, OPERATOR included.
   - Only `0242`'s shape check and its validator line are changed, as counted edits.

### 2.2 The act writer — `public.server_record_understanding_act_v1(p_user_id uuid, p_act jsonb)` (service_role)

One act, all or none, expanded by the server (the caller never lists member revisions itself):

| `kind` | Input | Revisions written (one `act_id`) |
|---|---|---|
| `MERGE` | `threadId` (absorbed), `intoThreadId` (survivor), `evidence` | MERGE on the absorbed topic, plus a REATTRIBUTION to the survivor of every focus binding and unit result currently attributed to the absorbed topic |
| `REINSTATE` | `threadId` | REINSTATEMENT of the MERGE / RETIREMENT in force. For a merge: a REATTRIBUTION back to `threadId` of every member re-attributed by that merge act whose newest attribution is still that act's (a member moved since, by the person or by evidence, stays where it is) |
| `RETIRE` | `threadId`, optional `moves[]` (`{subject, toThreadId | null}`) | RETIREMENT. Each move is a REATTRIBUTION, or a `detached` one for `null` |
| `SPLIT` | `fromThreadId`, `subjects[]` (units / focuses of it), `name`, `statement`, `evidence` | A topic established at the act's instant (`0278`'s rules: origin-detached, its own Home, no Home borrowed backward, at least one unit spoken by the person, an identity dossier from the person's references not already another topic's), then SPLIT (`thread_id` new, `related_thread_id` the source), the subjects' REATTRIBUTIONs, and the first NAME |
| `MOVE` | `subjects[]`, `toThreadId` | REATTRIBUTION of each |
| `DETACH` | `subjects[]` (units, or a focus = its units) | A `detached` REATTRIBUTION of each unit (`0272`) |
| `RENAME` | `threadId`, `name` | NAME (STEWARDSHIP / OPERATOR). The person's own rename stays the alias ledger, which already outranks every ANDEEL name |
| `REDESCRIBE` | `threadId`, `evidence`, `statement` | GIST, through the grounded writer |
| `RELATE` | `threadId`, `relatedThreadId`, `relation` | RELATION (`PART_OF`, `CONTAINS`, `RELATED`, `NOT_RELATED`) |

**Common fields:**
- `actId`, `author` (`STEWARDSHIP` | `PERSON` | `OPERATOR`), `reasonCode`;
- `basis`: each named topic's head as the caller computed it — stale means `REVISION_BASIS_STALE`, nothing written;
- `promptVersion`, `model`, `reasoningEffort` for STEWARDSHIP;
- `sessionId` and `sourceCuId` only for a PERSON act made inside a conversation, which is anchored at the Session's head (CA-01 item 6);
- every other act is out-of-Session, bounded per Session (no hindsight).

**Evidence.** STEWARDSHIP and OPERATOR acts rest on a `0238` evidence item, written in the same transaction (`evidence` = `{item, statement}`, responsibility STEWARDSHIP). MERGE requires the item to be IDENTITY. A PERSON act may rest on the act itself.

**Modes, by STEWARDSHIP's mode for the person:**

| Mode | Outcome |
|---|---|
| `LEGACY` | `NOT_ACTIVE`, nothing read or written (D-S3-5: every hosted person) |
| `SHADOW` | Verdict only, rolled back |
| `HELD` | `HELD_OWED` for STEWARDSHIP / OPERATOR; a PERSON act applied (`0258`) |
| `ACTIVE` | `APPLIED` or a refusal |

One decision record per act (CA-11). Replaying the same `actId` answers as recorded.

**Refusals (nothing written):**
- every `0242` refusal;
- `ACT_SUBJECT_NOT_OF_TOPIC`: a subject not currently attributed to the named source topic;
- `ACT_TOPIC_NOT_IN_FORCE`;
- `ACT_SPLIT_WITHOUT_PERSON_EVIDENCE` and `ACT_SPLIT_WITHOUT_IDENTITY_SURFACE`;
- `ACT_SPLIT_EMPTY` or `ACT_SPLIT_WHOLE`: a split must leave both topics with a subject;
- `ACT_MERGE_INTO_NOT_IN_FORCE`; `ACT_MERGE_CYCLE`;
- `ACT_OVERRULES_PERSON` (§2.3).

**Erasure.** Nothing new to register for the ledger: an act's revisions are erased by `0242`'s rules (a deleted conversation's units take their re-attributions with them; a topic's erasure takes every revision naming it). A split topic is judged by `0256`'s rule like every origin-detached topic.

### 2.3 Precedence and stability

**In the database (refusal `ACT_OVERRULES_PERSON`).** A STEWARDSHIP act may not supersede a PERSON revision in force:
- it may not re-attribute or detach a subject whose attribution in force is the person's;
- it may not retire or merge a topic the person reinstated, or reinstate what the person merged or retired;
- it may not rename a topic the person has named (the alias already wins on display; the rule keeps the ledger honest).

OPERATOR acts are bounded by the same rule unless `reasonCode` is `OPERATOR_PERSON_ORDER`.

**In the service (stewardship's stability rule, unit-tested):**
- no proposal against a topic or subject revised less than `STEWARDSHIP_STABILITY_WINDOW` ago (default: the end of the episode that revised it, and at least 24 h);
- no reversal of an earlier stewardship act without new evidence (a unit committed after that act);
- similarity alone never proposes a merge: a merge needs an IDENTITY item on the person's own words;
- a proposal whose topics were related as `PART_OF` / `CONTAINS` or `NOT_RELATED` keeps that relation and is not merged;
- the number of stewardship acts per episode is bounded (default 3).

### 2.4 Readers (WP3.3, rule M)

**Merge closure.** A current reader of a topic's knowledge (thread knowledge, Readings and Memories tied to the topic, the World's topic sheet, the reply's topic context, the call's attention topics) reads the survivor together with every topic merged into it in the current projection (transitively). Nothing is copied; reinstatement ends it exactly.

**As-of reads are unchanged:** Replay shows what was in force at its position (A1-H1, A1-H2).

**Proofs:** byte identity with an empty ledger; a digest-equality proof over every Replay of the test world after merges, splits, retirements and detachments.

### 2.5 The person's corrections (`0282`, WP3.2)

**What `0282` adds:**
- **The quiet note:** `cognition_private.understanding_notes`, content-free (act id, kind, the topics' ids, created / seen). One per STEWARDSHIP or OPERATOR MERGE, SPLIT, RETIREMENT or REINSTATEMENT (none for renames, re-attributions, detachments or PERSON acts).
  - The person's read and acknowledge functions.
  - Erasure with the act's revisions and with the account (registered).
- **The pending correction:** `cognition_private.pending_corrections`, content-free (the act as proposed, the Session, the unit that proposed it, expiry). It holds a materially consequential correction understood from conversation until the person confirms it (the next unit) or it expires (end of episode). Erased with its conversation and with the account.

**API (behind a server flag, `ANDEEL_KNOWLEDGE_CORRECTIONS`, off by default — D-S3-5):**
- `POST topics/:threadId/merge`, `/split`, `/not-a-topic`, `/reinstate`;
- `POST units/move`;
- `GET notes`, `POST notes/:id/seen`.

Each calls the act writer with author PERSON. The rename route `PATCH threads/:threadId/alias` is unchanged.

**Mobile:**
- the topic sheet and the topic list gain the actions, behind the same flag;
- the strings are provisional until the Copy Gate (D-S3-6);
- no visual redesign.

### 2.6 Natural correction (amendment B)

**One understanding, not a command grammar.** The existing INTERPRETATION output gains an optional `topicCorrection`:
- `kind`: `SAME_AS`, `NOT_A_TOPIC`, `NOT_PART_OF`, `BELONGS_TO`, `CALL_IT` or `SEPARATE`;
- the topics and units it names;
- `certainty`: `EXPLICIT` or `TENTATIVE`;
- the person's units it rests on.

It is read in text, voice message and call alike, because interpretation already runs for all three.

**Validation and routing:**
1. The validator accepts it only on the person's own units, with named topics in the person's current world. Disagreement with a Reading, uncertainty, or a question ("is this the same as …?") is not a correction (the prompt's rule; tested on negative cases).
2. `CALL_IT` → the alias route (a rename is not consequential).
3. Explicit `BELONGS_TO` / `NOT_PART_OF` of the current unit → applied (PERSON, anchored in the Session).
4. `SAME_AS`, `NOT_A_TOPIC`, `SEPARATE`, or anything `TENTATIVE` → a pending correction. The reply asks one short confirmation (reply intent `CONFIRM_CORRECTION`). The person's next unit confirms, declines or ignores it (expires). In a call the confirmation is spoken and answered in the call.
5. Applied PERSON acts outrank stewardship (§2.3).

**Measurement:** a correction set on development cases — precision, false corrections from ordinary disagreement (target 0), clarification rate. Prompt change: §3.4.

## 3. The validation contract (WP3.0, defined before code)

### 3.1 Measures added to the scorer (`scripts/intel-semantic-review-01/isr-score.mjs`)

| Measure | Definition | Threshold |
|---|---|---|
| A1-T3c created-topic duplicates | The original A1-T3, over topics created (never post-processed) | ≤ 5 % (unchanged) |
| A1-T3p current-projection duplicates | A1-T3 over the topics in force after stewardship | Reported (D-S3-4) |
| A1-T3v transient visibility | Per duplicate pair, units / minutes it was visible before its merge | Reported |
| A1-T3l correction latency | Episodes from the duplicate's creation to its merge | Reported |
| A1-C1 | Stewardship merges and retirements the reference supports | ≥ 90 % |
| A1-C2 | Real topics wrongly removed (retired, or merged into a different subject) | 0 (critical) |
| A1-C3 | Reinstatement drills undone exactly (topic in force, members back, as-of unchanged) | 100 % |
| A1-C4 / A1-C5 | W dry runs against W's reference / no correct item lost | ≥ 90 % (missing ≥ 80 %) / 100 % (critical) |
| A1-S1 overturn rate | Stewardship acts reversed within the evaluation, by stewardship / by the person | Reported; any self-reversal without new evidence is a defect |
| A1-S2 distinct-related preserved | Reference pairs marked related-but-distinct that stay distinct | 100 % |
| A1-NC1 natural-correction precision | Corrections applied that the case's script intends | ≥ 90 % (development target) |
| A1-NC2 false correction | Ordinary disagreement or uncertainty applied as a correction | 0 |
| A1-H1 / A1-H2 | Unchanged, over the test world after every act kind | 100 % / 0 |
| A1-K3 | Reply latency, text and call, against B-0 | + 5 % |
| Cost per episode | Stewardship USD per episode | Reported; stop at 2× estimate (USD 0.005) |

The reference lists of the development cases already mark duplicates and distinct topics. Correction scripts and
related-but-distinct pairs are added as development fixtures (no holdout is read).

### 3.2 Drills (free, PG)

- Merge → reinstate.
- Split → merge back.
- Retire with moves → reinstate.
- Detach → re-attach.
- Person versus stewardship precedence.
- A stale basis.
- Erasure of a conversation after a merge and after a split.
- Consent withdrawal during a pending correction.
- `LEGACY` inertness, byte for byte.
- `SHADOW` leaves nothing.

### 3.3 Verifiers named before the migrations

`database/verify-migration-0281.mjs` and `database/verify-migration-0282.mjs`. Each:
- runs on a fresh install `0001 … 0282`;
- also runs on the kept E1 run databases (copies);
- covers every refusal of §2.2, every drill of §3.2, the byte-identity of every re-pointed reader with an empty ledger, and A1-H1 over every Replay present.

### 3.4 Interpretation changes (amendments A and B)

An interpretation prompt or schema change (`topicCorrection`; a creation-time duplicate guard) is a recorded, versioned change. It is judged on the development set with no regression beyond §10.6 on A1-T1, T2, T6, A1-A1, K1 and K3.

**Creation-time duplicate guard.** Before a new topic is established, the existing topics nearest by name, gist and embedding (top 3, deterministic) are shown to interpretation as "possibly the same subject". Establishing beside one of them needs the episode's evidence that the subject differs. Retrieval finds candidates; it never binds or merges (CA-02).

## 4. Stewardship (WP3.1)

**Module.** `apps/api/src/interpretation/stewardship/`, beside consolidation; one module, no second engine.

**Triggers:** after an episode's consolidation settles, and on a signal. It runs in background permits only and never sits in front of a reply.

**Signals (deterministic):**
- likely duplicates (name / gist / embedding nearness with shared or adjacent evidence);
- a thin topic (one unit, no person-owned evidence beyond establishment);
- name drift (the name no longer matches the topic's recent units);
- a strand holding two matters (two clusters of units with no shared reference);
- a unit attributed against its evidence.

**The `STEWARDSHIP` role.**
- Runs behind the Model Router with its own prompt version, schema, effort and timeout.
- Answers one act or none per signal, with the units it rests on.
- Its validator enforces §2.2 – §2.3 before the writer does.
- Consent-gated; decision records per act; automatic `HELD` on repeated failure (`0241`).

**Cost:** about USD 0.0025 per episode (Phase C §11).

## 5. Lanes, files and numbers (safe parallel execution)

| Lane | Owner | Files | Migration |
|---|---|---|---|
| Integration (DB core) | Integration owner | `database/migrations/0281_*`, `database/verify-migration-0281.mjs`, reader edits | `0281` |
| A — Stewardship | Lane A | `apps/api/src/interpretation/stewardship/**`, Model Router role registration, its specs | — |
| B — Person corrections | Lane B | `database/migrations/0282_*`, its verifier, `apps/api/src/knowledge-corrections/**` (new), the interpretation `topicCorrection` field and its validator, the reply intent, `apps/mobile/src/cosmos/product/sheet/*`, the topic list | `0282` |
| C — Evaluation | Lane C | `scripts/intel-semantic-review-01/**` only (scorer, W dry-run tool, call-path harness) | — |

- `0283` is reserved for a correction found at integration.
- One integration branch (`intel/isr-01-arc1-stage3`), one consolidated candidate, one CI cycle on the Product Owner's order. No push before.

## 6. Spend plan (USD 10.35; cap 35.50; E2 1.00 reserved)

| Run | USD | When |
|---|---:|---|
| Stewardship over E1's kept run databases (iterations) | 1.50 | After lane A's free tests |
| One integrated Stage 2 + 3 development run (72 AD, 6 LD, 2 long calls, correction fixtures, judge) | 3.50 | S-3 gate |
| W dry runs (stewardship only, byte copies) | 1.00 | After the integrated run |
| G4-E: AH-A + LH once, H once, judge | 3.00 | After S-3 and the development readiness gate |
| Margin | 1.35 | Only on a recorded reason |

Each paid batch:
- has a passing free preflight of the same command;
- a lane limit;
- a stated objective.

Work stops before the cap.

## 7. Amendments

1. **2026-12-20, before any code (integration owner):** §2.1 item 1 first froze a new DETACHMENT revision kind. Migration
   `0272` (INTEL-29 #5) already records a unit moved to no topic as a `detached` REATTRIBUTION, read by the projections.
   One form is kept (supersession discipline): DETACH acts write `0272`'s form; no kind is added. Measures and drills are
   unchanged ("detach" means that form).
2. **2026-12-20, at `0281` (integration owner):** §2.1 item 2 first froze an `act_id` column on the ledger. `0281` keeps the
   ledger's shape and records the same fact in a separate table, `cognition_private.understanding_act_revisions`
   (`act_id`, `revision_ordinal`, `revision_id` → the ledger, cascading; `user_id` → the account, cascading; `act_kind`,
   `author`). It is registered `ACCOUNT_CASCADE`, has RLS on and no application grant. `cognition_private.revision_act_v1(revision)`
   gives a revision's act. A revision written outside an act has no row. Wherever this contract says "one `act_id`", read
   "one act's rows in that table". Every earlier census of the ledger's columns stays as it was. Also settled by `0281`:
   - **Answer shape.** The writer returns `(outcome, reason_code, revision_ids uuid[], established_thread_id uuid)`. A replay of
     an applied act answers APPLIED with the same revisions. An act id that belongs to another person answers `ACT_CONFLICT`.
   - **More refusal codes:** `ACT_NOTHING_TO_DO`, `ACT_STATEMENT_NOT_RECORDED`, `ACT_SPLIT_ALREADY_ESTABLISHED`,
     `ACT_EVIDENCE_REFUSED`. Every `REVISION_*` / `EVIDENCE_*` refusal from the ledger's triggers is passed through as is. A
     fence refusal answers `SKIPPED_NOT_PERMITTED` with the fence's own reason, for example `DISCARD_LEGACY_WRITER_STOPPED`.
   - **MOVE** may give a topic to an analysed unit that has none ("this belongs to X"). A strand with no topic cannot be moved.
   - **SPLIT** sets the interpretation marker around its topic inserts only when the person's INTERPRETATION is ACTIVE. For a
     LEGACY person the present writer still writes those tables. Under HELD the fence refuses, and nothing is written. It
     advances the person's identity clock (0070), as `0278`'s establishment does. That changes only the present
     `revision.worldVersion` token of a projection document, never its as-of content (`verify-migration-0281` H1).
   - **Declared re-anchors** for the new writer: `verify-migration-0242` (ledger readers and mode readers) and
     `verify-migration-0270` (the marker setters).
3. **2026-12-20, at `0281` (integration owner): the stewardship world read and the episode link.** Lane A proposed
   (`docs/e2e/intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_STEWARDSHIP_DB_READS_v1.md`, read 1), and `0281` section 5 adds,
   `public.server_read_stewardship_world_v1(p_user_id, p_session_id, p_episode_id) RETURNS jsonb`. It is service_role only,
   STABLE, SECURITY DEFINER, with a pinned search_path.
   - **Gate.** It returns NULL, and nothing is read, unless all of these hold: STEWARDSHIP is SHADOW or ACTIVE; knowledge is
     usable; the conversation is not barred; and the episode belongs to that person and conversation and has ended.
   - **Contents.** The topics in force, minus barred ones, at most 200. For each topic: its name (a sensitive inferred name is
     withheld, as in `0270`), its gist, and its ledger head. Also its newest 40 units with text, speaker, doubtful hearing,
     the attribution in force (author, time, whether its episode is still open) and at most 8 evidence items each. Then the
     relations among those topics (interpretation and ledger, NOT_RELATED included), the newest 50 acts (from the membership
     table) and `actsThisEpisode`. Unit text is the only content it releases, and only for the STEWARDSHIP role. `embedding`
     is NULL for now; the similarity signal works on terms alone.
   - **Episode link.** The act writer accepts an optional `episodeId` key, which it records in the act decision's
     `subject_ids`. `actsThisEpisode` counts that episode's APPLIED / SHADOW_ONLY act decisions, so the per-episode bound
     holds across processes. The worker sends its trigger's episode.
   - **Re-anchor.** `verify-migration-0242`'s ledger-reader and mode-reader censuses name the read. `verify-migration-0281` W1
     proves the gates, the shape, a merged topic leaving the world and the episode count.
   - **The episodes read.** `public.server_stewardship_episodes_v1(p_user_id, p_limit)` returns the person's newest ended,
     unbarred episodes, oldest first (ids and times only; at most 200). It has the same gate as the world read. It lets a scan
     recover a trigger the in-process queue lost, and it drives the evaluation entry
     (`interpretation/stewardship/stewardship.evaluation-entry.ts`, operator tooling only). That entry runs the product's
     worker once for each such episode, on a disposable copy.
   - **Static re-anchors.** Lane A's stewardship files join the Stage 2 interpretation files, by exact name, in four
     "who may reference this substrate" censuses: committed-CU activation boundary, conversation-focus readiness, the
     durable-reference substrate, and the reference-attention evaluator. They fall under the same purity assertions. Lane
     A's database-read note moved out of the source tree into `QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE3_STEWARDSHIP_DB_READS_v1.md`.
4. **2026-12-20, after the integration checkpoint (PO continuation directive; recorded before any code).**
   - **Natural separation (GAP-B1).** Naming the new topic is ANDEEL's job. The person is never asked for a name only so
     that a split can be confirmed.
     - **One authority.** The one interpretation (prompt v5) reads a SEPARATE correction. It names the units that form the
       other matter and gives one name, which is either:
       - the person's own explicit name (`nameSource` PERSON); or
       - a short name ANDEEL proposes, grounded in the person's own words in those units (`nameSource` ANDEEL).

       Its validator rejects a name or a distinction that the person's units do not support (sensitive-inference check
       included). No second interpretation or establishment authority is added: the split is still established only by
       0281's act writer, under 0278's rules.
     - **Clear.** The units and the name are grounded. The pending SPLIT holds the proposed name, and the confirmation
       question names both matters. A bare "yes" completes it. A name the person gives in the answer replaces ANDEEL's.
     - **Ambiguous.** The units are not clear, or no name is supported. The pending SPLIT holds no name. The next reply asks
       one short clarification, and the answer's interpretation supplies the units or name through the completion (`name`,
       `subjects`). If the answer still leaves it unclear, it is declined; nothing is guessed.
     - **Clear matter, no grounded name.** When the units are clear but the person's words support no name, a bare "yes"
       still completes the split: the new topic is established unnamed (no NAME revision; the World already shows an unnamed
       topic quietly, never with an invented name), and stewardship names it later from the person's own words through the
       ordinary RENAME path, which the person's own later name always outranks.
     - **Data minimisation.** `pending_corrections` gains one bounded content column, `proposed_name` (≤ 60 characters,
       SPLIT only), and `name_source`. The name is set to NULL when the correction closes, whatever the outcome
       (confirmed, declined, expired, refused). The row is erased on every existing path: silence expiry, conversation
       deletion, consent withdrawal, account cascade and subject erasure. `verify-migration-0282`'s content-free census is
       re-anchored, by declaration, to exactly this column.
     - **Refinable names.** 0281 takes an optional act key `nameSource`. A confirmed split whose name ANDEEL proposed
       records its NAME revision with reason `SPLIT_NAME_PROPOSED`. Such a name does not count as one the person chose
       (`personNamed` false), so stewardship may refine it later. A name the person gave (`SPLIT_NAME`) stays theirs.
   - **World correction controls.** This is the minimum functional UI: choosing units or parts for "split" and "move" from a
     topic's sheet in the World. It adds a service_role read of a topic's own selectable parts (ids and their existing
     displayed text only). It is not a visual redesign: layout, camera, navigation, semantic zoom and Replay are unchanged.
     It sits behind `ANDEEL_KNOWLEDGE_CORRECTIONS`, which is off on hosted. A stale answer (`REVISION_BASIS_STALE`) gets its
     own natural message. "You can undo this" is shown only where the operation can be reinstated.
   - **Cost reporting.** STEWARDSHIP and CONSOLIDATION costs are reported apart using the existing provider-call accounting
     (role / prompt version), with no migration, if that attribution can be verified independently. Otherwise this
     amendment is revised first.
   - **Proofs before paid evaluation.** (A) A PERSON correction outranks any indirect effect of an autonomous merge, split,
     retirement or reinstatement, including bulk member moves. A reinstatement keeps a later authoritative correction. Both
     are shown with negative controls. (B) Stewardship on genuinely concurrent connections: the per-episode bound, idempotent
     replay, stale refusal, no partial writes, and the lock order kept.
5. **2026-12-20, what the two PO proofs found and corrected in 0281's act writer** (verify-0281 P2 and C1–C4; each fix
   has an in-place negative control that fails without it).
   - **Proof A, indirect precedence.** Four indirect overrides were possible: a stewardship merge carrying a unit the person
     had moved into the absorbed topic; a merge or move of a strand carrying a unit of it that the person had placed
     elsewhere (the strand's newer revision wins, 0253); a retirement leaving a unit the person placed under a retired
     topic; and a reinstatement re-taking, with the strand it restores, a unit the person moved after the merge.
     - Any such autonomous act (STEWARDSHIP, or OPERATOR not on the person's order) is now refused whole with
       ACT_OVERRULES_PERSON. Nothing is written except the refusal's own decision record.
     - The person's own reinstatement re-states that unit's placement inside the same act (REINSTATE_KEPT_PERSON).
     - The precedence rule of 0253 is unchanged.
   - **Proof B, concurrency.** On separate connections, the bound did not hold: six of six acts of one episode applied
     against a bound of 3. A duplicate execution was refused ACT_MALFORMED. A stale proposal was refused ACT_MALFORMED. Mixed
     acts deadlocked (40P01): an act of several topics took the later topic locks under the naming lock, in its own writing
     order.
     - The writer now takes, before anything else, the act id's lock (a duplicate waits, then replays) and, for a
       stewardship act of an episode, the episode's lock.
     - Under the episode's lock it counts the episode's applied and shadow acts against the new act key `episodeActBound`
       (1..3, the worker's configured bound, default 3), and refuses STEWARDSHIP_EPISODE_ACT_BOUND past it. The worker
       sends the bound and stops asking once it is refused.
     - After the person's lock it takes every topic lock the act can touch, in one ascending order, before its first
       revision. This restores 0242's order (a topic, then the naming lock) and lets the act's own basis check report
       REVISION_BASIS_STALE.
     - The order clock → spatial authority → naming (0278) is unchanged.
6. **2026-12-20, PO decisions F-1 / F-2 / F-3 and an unassigned obligation (recorded before the code that depends on them
   is integrated; authorization record §4).**
   - *F-1, the consent epoch (`0283`, `verify-migration-0283.mjs`).* A STEWARDSHIP act is the work of the episode whose end
     triggered its run.
     - It must name that episode, an episode of the person. Otherwise it is refused before anything is written
       (STEWARDSHIP_ACT_WITHOUT_EPISODE / STEWARDSHIP_EPISODE_NOT_THE_PERSONS).
     - **In flight:** the episode's last turn (or its call) is the work's SOURCE under 0236's unchanged fence. Its stamp
       must be of the current epoch, so a consent command after the episode discards the act; the next episode triggers
       a fresh run.
     - Analysis must be permitted at the moment of the act.
     - **Historical lineage:** every earlier unit the act cites (the evidence item's unit and each reference) is LINEAGE,
       not a source. It must have been told while analysis was permitted, with no WITHDRAW since. Neither the unit, its
       conversation, the item's conversation, the episode's conversation nor the subject topic may be barred. An erased
       unit no longer exists.
     - The act takes the same person lock as every fenced writer, so a consent command either commits first (the act is
       then discarded) or waits for it.
     - Every other writer keeps strict current-epoch fencing of its source. The existing fence triggers keep their names
       and arguments under a complementary `WHEN`; the act writer is edited by counted, anchored replacements.
     - A merge or reinstatement that carries a suppressed member leaves the member suppressed and uncited. Every act on a
       suppressed unit, topic or strand is refused.
   - *F-2, topic vectors (`0284`, `verify-migration-0284.mjs`).*
     - **Storage:** item kind TOPIC in 0243's knowledge index, one vector per topic per configuration
       (`text-embedding-3-small`, 768) per text format. Format 1 is the grounded name and gist exactly as the stewardship
       world read releases them, joined by a line feed.
     - **Writer:** service_role only. It carries the stewardship mode, the evidence fence (consent, bar, founding
       lineage), the run's consent epoch and a digest re-check. A vector is reused by digest with no call and replaced
       when the text changes.
     - **Read:** a narrow service_role read returns a vector only for a topic in force, unbarred, whose stored digest
       equals its current text's digest. Erasure removes deleted and kept topics' vectors, and all of them under consent
       erasure.
     - **Compute:** only inside a stewardship run (after its mode, consent and permit checks, under its attribution), only
       for missing or stale topics, batched. Requests carry a content-free purpose tag, so the evaluation books them under
       their own role (STEWARDSHIP_TOPIC_EMBEDDING).
     - **§4's LIKELY_DUPLICATE**, for pairs not kept distinct (PART_OF, CONTAINS, NOT_RELATED, or separated by the person),
       becomes any of:
       - (a) cosine ≥ `cosineStrong`;
       - (b) cosine ≥ `cosineSupported` with shared or adjacent evidence or longitudinal return (the person's units in
         different conversations at least `longitudinalGapMs` apart);
       - (c) the original lexical rule.

       Candidates are ordered by cosine. The thresholds are provisional until the development calibration, which is
       recorded here with its data. Nomination decides nothing: the validator and the stability rule are unchanged.
   - *F-3, false topics.* Designed from the development topic-feature measurement and recorded here before its code.
   - *The creation-time duplicate guard (§3.4) had no owner.* §5 assigned it to no lane, so it was never built. The
     pre-correction development replay measured A1-T3c = 24.1 % (threshold ≤ 5 %; E1 17.5 % / 25.9 %). It is now assigned
     to the integration owner and is designed and recorded here before its code.
7. **2026-12-20, F-3: false-topic discovery, and the consideration memory it needs (recorded before its code).**
   - *What the development data says.* The 36 E1 development copies hold 3 false topics against 64 true ones, and the
     79-case pre-correction replay has A1-T2 = 1.9 %. That is too few to calibrate anything.
     - The isolated W copy (diagnosis only) holds 15 false topics against 19 true ones. Its topics carry no evidence items
       (W predates the evidence ledger), and person-unit counts overlap: "≤ 2 person units in one conversation" nominates 8
       false and 6 true topics, and 7 false topics are well populated.
     - So no structural threshold separates an incorrectly established topic from a legitimate sparse, dormant or
       single-conversation one. Only a judgement of what the topic is about can. F-3 therefore uses a judgement inside
       the existing stewardship architecture, never a threshold fitted to these few examples or to W.
   - *The consideration memory (migration `0286`).* Stewardship remembered nothing it had asked. A signal answered "no
     change" was asked again after every later episode while its topics stood unchanged, and each repetition was a fresh
     chance of a wrong merge or retirement. That contradicts amendment C ("a reversal needs new evidence").
     - Each answered signal is recorded content-free: person, signal kind, subject ids, the revision heads of its topics,
       outcome NONE or the refusal code, episode, instant.
     - A signal whose kind and subjects match a record at the same heads is not asked again
       (STEWARDSHIP_ALREADY_CONSIDERED). Any revision of one of its topics re-opens it.
     - Records are erased with the person, the consent and the topics they name.
     - This applies to every signal kind.
   - *GROUNDING_REVIEW (a new signal kind).* Every topic in force is reviewed once per revision, and only when ALL of these
     hold:
     - it is stable (§2.3);
     - not named by the person;
     - holds no person-placed unit;
     - has no person-CONFIRMED evidence;
     - has not been returned to by the person in a later conversation (a return is independent support);
     - has not been considered at its current head.

     It is ordered after every other signal, so it never displaces them under the per-episode ask bound.
   - *Its question.*
     - The model is shown the topic's units (the person's and ANDEEL's), its name and gist, and the three nearest topics
       in force by vector (so a unit can be moved where it belongs).
     - It answers a categorical judgement: INCORRECTLY_ESTABLISHED (incidental talk, logistics, small talk, a passing
       mention, or something ANDEEL raised that the person did not take up), LEGITIMATE_SPARSE, DORMANT, MIXED, DISTINCT
       or LEGITIMATE.
     - It may propose an act only with INCORRECTLY_ESTABLISHED. The only kind is RETIRE, with every unit moved (to the
       topic it belongs to, or to none), under the existing rule that nothing the person said is left behind.
     - MIXED is TWO_MATTERS' subject and DISTINCT is the duplicate signal's: neither leads to an act here.
   - *The validator.* It refuses a GROUNDING_REVIEW RETIRE that:
     - lacks the INCORRECTLY_ESTABLISHED judgement;
     - lacks grounded references to the topic's own person units;
     - concerns a topic failing any nomination condition at the moment of the act;
     - would be decided on sparseness, inactivity or similarity alone (the judgement and its grounding are required).

     Retirement stays reversible (REINSTATE), and every unit and memory survives it.
   - *Measured.* False-topic resolution (wRepair FALSE_TOPIC) on the development copies and, diagnostically, on the W
     copy. A1-C2 wrongful removals must be 0 on both. Also reported: asks, cost, NONE answers and repeat asks avoided by
     the memory.
   - Prompt `isr-01-stewardship-v3`.
8. **2026-12-21: §3.4, the creation-time duplicate guard as built (prompt `isr-01-interpretation-v6`, interpretation
   schema 2).** §3.4 was frozen but assigned to no lane. It is now built by the integration owner's lane H, under the
   PO's binding A1-T3c ≤ 5 %.
   - *Why the development duplicates arise.* On the pre-correction development replay (head 293ab561), 38 of 158 created
     topics are duplicates (24.1 %):
     - 28 are in the same conversation; 26 are in the same episode;
     - the median gap is 0.7 min.
     - In 37 of 38 the earlier topic was already shown to interpretation, named, and in 31 of 38 it ranked first by
       nearness.
     - The cause is not retrieval: the model splits one matter into its parts, steps, costs, feelings or later stages.
     - 2 of 38 were established by consolidation, outside interpretation.
   - *Marking.* Before each interpretation the server marks, deterministically, at most three of the topics shown as
     possibly the same subject (`possiblySame`, refs only). A topic is near when any of these holds:
     - it belongs to this conversation;
     - it shares comparison terms with the item's person units and open-strand surfaces (the one Arabic normaliser);
     - it was found by MEANING;
     - its CURRENT 0284 vector lies within `cosineNear` (provisional 0.5) of the turn's existing query vector. No new
       provider call is made.

     Topics are ranked by number of signals, then shared terms, cosine, recency and request order. A topic the person
     kept apart from one already marked is never marked beside it.
   - *Establishing beside a marked topic.* A new topic established while any topic is marked must carry `differsFrom`
     naming every marked topic, each with the person's own units of this subject's evidence. Otherwise it is refused:
     - codes SUBJECT_DIFFERENCE_NOT_SHOWN or SUBJECT_DIFFERENCE_UNGROUNDED, content-free notes `INTERPRETATION_REJ_<code>`;
     - the subject stays an open strand, its units keeping their readings.
   - *The system never binds or merges into a candidate (CA-02).* Attaching is interpretation's own TOPIC or `sameAs`
     answer.
   - *Measured.* On the development set: created-topic duplicates A1-T3c (≤ 5 %) separately from projected ones, with
     the §10.6 no-regression rule on A1-T1, T2, T6, A1-A1, K1 and K3. The guard's own counters (marks, refusals by code,
     accepted differences, units placed on a marked topic) are reported per case.
   - *Known limits.*
     - The runtime supplies no per-item read of the person's kept-apart pairs; it needs a read, i.e. a migration.
     - Consolidation's establishments are not guarded.
     - `cosineNear` is provisional.
9. **2026-12-21: the F-2 calibration and the F-3 safety correction, from the paid development pass.**
   - *The pass.* Stewardship ran alone (prompt v3, head 721fc793) over byte copies of 24 E1 development runs:
     - USD 0.006900, real text-embedding-3-small topic vectors;
     - each source untouched;
     - 12 copies refused by the free preflight's "the paid path must ask" rule and not run.
   - *F-2 calibration (development only).*
     - The 14 duplicate pairs lie at cosine 0.13–0.62 (median ≈ 0.46). The 50 distinct pairs reach 0.65.
     - The placeholders (0.80 / 0.65) nominated none of them.
     - Requiring shared or adjacent evidence halves recall: at cosine ≥ 0.45, 4 of 14 duplicate pairs instead of 8.
     - Calibrated: `cosineStrong` 0.45 (meaning alone) and `cosineSupported` 0.40 (with shared or adjacent evidence or
       longitudinal continuity). These nominate 9 / 14 duplicate pairs and put 6 / 50 distinct pairs to the model.
     - Similarity still only nominates: MERGE or RELATE remains the model's grounded, validated answer.
     - Not tuned on W and not on any holdout.
   - *F-3: what the real model did.*
     - 38 GROUNDING_REVIEW asks: LEGITIMATE 22, LEGITIMATE_SPARSE 13, DISTINCT 2, INCORRECTLY_ESTABLISHED 1. The memory
       avoided 69 repeat asks.
     - All 3 real false topics present were nominated and judged legitimate (recall 0 / 3).
     - The one INCORRECTLY_ESTABLISHED was a true topic, a facet of a duplicated matter. Its RETIRE sent four rightly
       placed person units to no topic (A1-C5 77.3 %, critical threshold 100 %).
   - *The correction (validator code GROUNDING_PERSON_UNIT_UNPLACED; prompt `isr-01-stewardship-v4`).*
     - Under GROUNDING_REVIEW a RETIRE must move every unit of the person to a shown topic. Only ANDEEL's units may go to
       no topic.
     - The prompt says so, and says that a part, step or detail of a nearby topic goes to that topic.
     - THIN_TOPIC is unchanged.
     - Consequence, stated plainly: a topic of incidental talk holding the person's own units cannot be retired by the
       review. F-3 recall on real false topics remains unmet. It is a residual for the PO, not concealed. Preservation
       and A1-C2 take precedence.
10. **2026-12-21: the final corrective round (PO "Final Focused Correction & Closure Directive", baseline 33b8feb9).**
    Narrow corrections inside the existing architecture. No new subsystem, model role, migration or question budget.
    - *F-2.* Prompt `isr-01-interpretation-v7`, schema 2 unchanged. A marked topic of this conversation that the person is
      still on is the home of its new aspects: a question, worry, plan, option, step, cost, problem or person in pursuing
      the same goal or situation. Its T# is reused, and no new name is given. A new wording, name, angle or detail is no
      difference. A matter with its own goal, situation, relationship or event stays a new topic, even beside a marked
      one, so discovery is preserved. The validator is unchanged: it already drops, from a subject's evidence (and so from
      differsFrom), any unit the same answer reads as belonging elsewhere.
    - *F-3.* The worker reserves one ask of the unchanged per-episode bound (4) for GROUNDING_REVIEW whenever the world
      nominates one and the bound is at least 2. Other signals use the remaining asks. The judgement categories and the
      RETIRE rules are unchanged.
    - *Knowledge preservation.* A THIN_TOPIC RETIRE may not send a person unit to no topic (THIN_PERSON_UNIT_UNPLACED;
      prompt `isr-01-stewardship-v5`). ANDEEL's units may still go to no topic. MOVE and DETACH are unchanged, and so are
      the person's own corrections, which are not stewardship acts.
    - *Live reconciliation (measurement).* The live-call harness sampler started the consolidation drain and awaited it
      before stamping visibility. A revision committed early in a drain (each row a model call of about 5 s) was
      therefore counted as visible only at the drain's end, which inflated A1-L3. The drain is now started without being
      awaited during the call, and still awaited after it. A1-L1 and A1-L2 have no bounded correction: reconciliation
      mostly decides DURABLE_STANDS / NOT_YET_CLEAR and is often deferred behind the call's own analysis. That is
      returned to the PO.
    - Specs re-anchored to the new versions and rules, in declared edits. Under the directive no test was run; the API and
      mobile type checks are clean. The effects are unmeasured.
11. **2026-12-21: lane C, live-call reconciliation (PO "Modified Option B"; migration `0287`, prompt `isr-01-consolidation-v5`).**
    The model owns the semantic judgement; the system keeps privacy, consent, evidence integrity, the person's corrections,
    history and atomicity.
    - *What was wrong.* A live subject always carries a label. It refers to a topic only when the evaluator was offered
      that topic, which means the session's named topics. In the paid lane E calls, 50/54 and 63/68 live readings had a
      label and no topic reference. A reconciliation could only re-attribute units to topics that already existed. So a
      label-only reading could not be adopted, and the model answered DURABLE_STANDS.
    - *What the model may now answer.* It may answer DURABLE_STANDS (retain) or STILL_OPEN (uncertain). It may answer
      LIVE_ADOPTED or BOTH_REFINED with reattributions to a known topic (associate or adopt). It may also answer either one
      with an `openMatters` entry of `establish: true` (a genuinely new topic). A unit of a known topic is first reattributed
      to NONE in the same answer. A reconciliation records no plain open matter (OPEN_MATTER_NOT_ESTABLISHED). The prompt
      says that a null live topic is a missing reference, not evidence that no topic exists.
    - *How it is written.* `0287` edits only `public.server_decide_reconciliation_v1`. It accepts `establish` (1–4 entries,
      each exactly 0278's triple) and calls `public.server_establish_consolidated_topic_v1`, the existing canonical path.
      The call happens inside the decision's all-or-none, after its own revisions, with the clock and authority locked
      first (0278's order). A refused establishment leaves nothing, and the item becomes STILL_OPEN with the code. The
      founding writes keep author CONSOLIDATION, as 0278 requires. The decision record and the item's `revision_ids` tie
      them to the reconciliation.
    - *Agreement.* Detection is unchanged. Agreement is recorded only when the live reference is one of the turn's durable
      topics. A live "no topic" is an evaluation that opens no subject, and such a turn is never compared. A label-only
      subject is therefore never classified as agreement, whether the durable reading has a topic or none. It stays a
      disagreement for the model.
    - *Verification.* `database/verify-migration-0287.mjs` (D1, E1–E3) and the re-anchored O1 lock-order census of
      `verify-migration-0278.mjs`. A1-L1 / A1-L2 need a paid live rerun. That rerun is not authorized and was not run.
