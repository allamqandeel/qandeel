# ANDEEL — Unified Architecture — Controlled Activation Plan v1

**Date:** 2026-12-24. **Status:** PREPARED, NOT EXECUTED. Each phase needs the Product Owner's own authorization.
**Authority:** the Product Owner's "Final PO Decision — A+ Unified Architecture Adoption & Integration Authorization" (2026-12-24), section 6.
**Scope:** one test account of the Product Owner. It authorizes no general activation, no public user and no production gate.

## 1. What "on" means

A person is on the unified architecture (Reply, Read, Reflect) only when all three hold:

1. the server process hosts it: `ISR_UNIFIED_WORKER=on`;
2. the person has agreed to the cognitive-analysis text, and seven responsibilities are `ACTIVE` for them;
3. `server_set_unified_v1(person, true)` answered `ENABLED`.

The database enforces part of this. It answers `PREREQUISITES_NOT_ACTIVE` unless `INTERPRETATION`, `CONSOLIDATION`, `STEWARDSHIP` and
`READING_FORMATION` are `ACTIVE`. **It checks neither the server switch nor the consent**, so section 5 checks them.

**With any of the three missing, the person is on the transitional path, which is not an approved configuration.** A session that fails
section 5 is stopped, not continued.

**Real personal conversations are not covered (corrected 2026-12-24).** The code allows OpenAI for synthetic content only until `QAN-BL-AI-01` is closed.
A real conversation of the Product Owner needs his separate decision on that item. Phase 2 cannot start before it. The first application of phase 1 is the
[Integrated Intelligence Activation step](ANDEEL_INTEGRATED_INTELLIGENCE_ACTIVATION_STEP_v1.md).

## 2. Exact settings

**Server** (the values of the measured runs; keys live only in the server's own secret store):

| Setting | Value |
|---|---|
| `ISR_UNIFIED_WORKER` | `on` |
| `ISR_CONSOLIDATION_WORKER`, `ISR_STEWARDSHIP_WORKER`, `ISR_FORMATION_EPISODE_WORKER` | `on` |
| `ISR_REFLECTION_QUIET_MS`, `ISR_FORMATION_EPISODE_QUIET_MS` | unset (five minutes) |
| `MODEL_PROVIDER` | `openai` (the only provider the consent text names) |
| `OPENAI_QUALIFICATION_MODE` | `SYNTHETIC_ONLY` (added 2026-12-24: without it, or with `NODE_ENV=production`, the server refuses OpenAI) |
| `READING_EMBEDDINGS`, `READING_MEANING_DOOR` | `openai`, `open` |
| `LIVE_CALL_PROVISIONAL_ATTENTION` | `ON` (added 2026-12-24: without it no live-call reconciliation ever opens) |
| `ANDEEL_KNOWLEDGE_CORRECTIONS` | `on` (added 2026-12-24: without it a separation the person asks for is recorded and never confirmed) |
| `NODE_ENV` | neither `test`, which switches the workers off, nor `production`, which refuses OpenAI |

**Person** (run by the database owner, in this order; `:person` is the test account's `public.users.id`):

```sql
-- 1. Once per database: the approved text, naming its provider.
SELECT * FROM cognition_private.install_consent_text_v2('COGNITIVE_ANALYSIS_V1', :text_ar, :text_en, ARRAY['OPENAI']);
-- 2. The person agrees in the app's own consent screen. Nobody grants it for them.
-- 3. The responsibilities.
SELECT r, m.* FROM unnest(ARRAY['INTERPRETATION','CONSOLIDATION','RECONCILIATION','STEWARDSHIP','READING_FORMATION','PICTURE','RETRIEVAL']) r
  CROSS JOIN LATERAL cognition_private.operator_set_activation_mode_v1(:person, r, 'ACTIVE', 'PO_PRIVATE_TEST') m;
-- 4. The unified path. It must answer ENABLED.
SELECT public.server_set_unified_v1(:person, true);
```

This sequence was rehearsed on a disposable copy of the final schema with synthetic people (2026-12-24, free). It was refused before the
responsibilities, `ENABLED` after them, still refused for a second person, and the stop of section 6 worked.

## 3. Two environments

**Phase 1, recommended first: a private environment on the Product Owner's computer and phone.** The harness of the Real Experience
sessions (Tasks 10 and 11) runs the complete API, its database and storage locally. No hosted migration or public address is needed. It
must be brought to the merged commit and migration `0302`, on a PostgreSQL with pgvector.

**Phase 2: hosted.** This is a larger, separate task (`HOSTED-DEPLOY-01`). **The last approved check on record found the hosted database at
migration `0074`.** The final schema is `0302`. The current hosted position must be read again before anything is planned in detail.

## 4. Prerequisites

| Prerequisite | Phase 1 | Phase 2 |
|---|---|---|
| Product Owner decisions of section 7 | Yes | Yes |
| All migrations applied in order, up to `0302`, before the API starts (`QAN-BL-PROD-15`) | Yes, local | Yes: every one after the hosted position |
| pgvector in the schema `extensions` (`0216`) | Yes | Yes |
| Backup taken and a restore of it tested | Copy of the local cluster | Yes, on the hosted project |
| The Data API retry gate proven on the project itself (`QAN-BL-PROD-06`) | No | Yes |
| Account-deletion coverage check (`QAN-BL-PROD-09`) and the other `HOSTED-DEPLOY-01` items | No | Yes |
| The identity cut-over (`0278` to `0280` and the external provider settings) | Local only | Yes |
| A new server build from the merged commit, on a separate non-public address | Local | Yes |
| Voice and other public feature gates | As the session needs, local only | Stay closed |
| A spending cap for real conversations | Yes | Yes |

A hosted rehearsal on a separate project, never on the project that will serve people, is the safer form of phase 2.

## 5. Checks that the right architecture runs

**Before the first message** (each in its own statement):

1. `server_unified_v1(:person)` is true; `unified_people` holds exactly one enabled person.
2. The seven responsibilities are `ACTIVE` for that person, and none is `ACTIVE` for anybody else.
3. The person's consent is `GRANTED` on the current text, whose providers are `{OPENAI}`.
4. The server process reports the four worker switches on and `MODEL_PROVIDER=openai`.

**After the first exchange, and after five quiet minutes** (counts only, no content):

| Evidence | Shows |
|---|---|
| A `cognition_private.turn_supplies` row for the reply | Reply was given living knowledge |
| A `cognition_private.read_starts` row, then a `learned_turns` row | Read ran and learned the exchange |
| A `cognition_private.reflections` row in state `DONE` | Reflect ran |
| The provider ledger: about 2.2 generation requests a message | No second set of background passes runs beside it |
| The versions recorded with the work: `andeel-personal-reply-v4`, `isr-01-interpretation-v10`, `andeel-reflection-v3` | The approved candidate is what runs |

**Protection checks in the same session:** forget something and see it absent from the next replies; delete a conversation; pause and
withdraw the consent, and see analysis stop.

## 6. Stop and recovery

| Need | Act | What it gives |
|---|---|---|
| Stop analysis at once | Set the seven responsibilities to `HELD`, or the person withdraws consent | No new knowledge; the conversation still answers |
| Leave the unified path | `server_set_unified_v1(:person, false)` | **The transitional path, not the old one.** For stopping only, never for continued use |
| Return to the architecture before Stage 5 | Stop the server; deploy the code of tag `andeel-recovery-pre-stage5-main` (`19627b06`) | The old path on the migrated database |
| Undo the database too | Restore the backup | The state before the migrations; everything written since is lost |

**Limits of the recovery evidence.** `main`'s code was run on the `0302` schema locally with a simulated provider: 22 turns, no HTTP failure,
the same outcome as on its own schema. It was not run after a person had used the unified path, not with real provider answers, and not on
a hosted project. There are no down-migrations. Part of the protection of forgotten words (`0297`, `0301`) is in the new application
code, which the old code does not have. **Before old code serves a person who has forgotten something on the new architecture,
that gap must be tested or the backup restored.**

## 7. Decisions needed before phase 1

1. **Scope.** Authorize phase 1 for one named test account.
2. **Consent text.** `COGNITIVE_ANALYSIS_V1` is approved but, by the Product Owner's order, not installed until everything it promises is
   proven. It also still says «قنديل». Either allow it in the private database as it is, or approve a version 2 that says «أنديل».
3. **Three activation blockers.** `QAN-BL-INTEL-22` (sensitive inference), `QAN-BL-INTEL-26` (the person's own tables) and `QAN-BL-INTEL-29`
   (interpretation) say "before anyone is activated". The clarification of 2026-12-24 covers `QAN-BL-INTEL-45` only. Recommended: accept
   them as known limitations for this one account in the private environment, each staying open for everybody else.
4. **Spending.** A cap for real conversations. The measured USD 1.56 per 1,000 messages covers that workload only; speech is extra.

Phase 2 needs its own authorization after the hosted position is read.
