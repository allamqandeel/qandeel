# QANDEEL — INTEL-SEMANTIC-REVIEW-01 — ARC 1 — Knowledge Identity Amendment (v1)

**Status:** governing amendment, written with migration `0256` (provisional number) in the Stage 1 Final Corrective
Round, package c2. It implements decisions the Product Owner already took and decides nothing new.

**Authority:** DEC-14 and DEC-15 of
[`QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE1_FINAL_CORRECTIVE_DECISIONS_v1.md`](QANDEEL_INTEL_SEMANTIC_REVIEW_01_STAGE1_FINAL_CORRECTIVE_DECISIONS_v1.md)
(blocker B-2). Those decisions bind over DEC-05 (conversation deletion, 0247) and over the Phase C contract wherever they
differ. **Delete-on-origin is NOT approved.**

## 1. What it amends

Before this amendment, a topic's identity and a Memory's subject attribution were tied to the conversation that founded
them:

- The topic id is the uuid_v5 of its grounding Emerging Focus.
- The anchors were NOT NULL, immutable and held by RESTRICT keys: the grounding focus and the establishing (Session,
  unit, SP), on the topic and on its Home.
- The attribution named the command or analysis run of its conversation.

Deleting the founding conversation (0247) therefore erased every topic and every Memory formed in it.

## 2. The governing rules (DEC-14)

1. **A topic is an independent entity.** When its founding conversation is deleted, the topic is judged on the evidence
   left outside the deletion:
   - It is **kept** when independent valid evidence remains. That evidence is one of:
     - a current unit result on a USER unit of a surviving conversation;
     - a current focus binding on such a unit;
     - a 0238 evidence item that passes 0238's own rule, with a person-owned USER reference.
   - It is **erased** when no such evidence remains.

   A topic that originated from an erased topic is judged the same way. It is no longer erased because of where it came
   from.
2. **A Memory is judged the same way.** It is kept when the person's own act in a surviving conversation supports it:
   - a remember, reconfirm or correct command resulting in it;
   - a background correction creating it;
   - a typed confirmation of it;
   - its capture there;
   - a 0238 item as in rule 1.
3. **The identity stays continuous.** A kept topic keeps:
   - its id and its Home;
   - its relations understood in surviving conversations;
   - its aliases;
   - its revisions that do not rest on the deletion.
4. **The origin becomes erasable provenance, not identity.**
   - For a kept topic, the anchors from the deleted conversation become NULL, all together.
   - QANDEEL's first name and the topic's name vector, both written in the deleted conversation, are deleted.
   - The name falls back by the frozen precedence: the person's alias, then a NAME revision that does not rest on the
     deletion, then the neutral NONE. No copy is invented.
   - For a kept Memory, the attribution loses the ids of the deleted command or run. Its subject stays.
   - All of this happens in one place: inside 0237's governed erasure boundary, as the only UPDATE the immutability
     guards admit.
5. **Deleted content never returns.**
   - The erased focus stays refused by the resurrection guard, so the old uuid_v5 can never be re-derived.
   - Readers serve a detached topic's origin as `null`.
   - A deleted conversation is never listed on a topic's conversations page.
   - Until the detach runs, a kept item is barred like the deleted content itself (DEC-11: no gap).
6. **Replay stays protected.**
   - Every surviving conversation's Replay digest re-derives byte for byte (A1-H1).
   - 0246's withdraw-and-rebuild exception is unchanged: a Replay that showed the deleted content is withdrawn and rebuilt
     without it.
7. **Unchanged:**
   - A consent erasure keeps nothing.
   - The person's deletion of a topic or a Memory erases that subject.

## 3. Deleting the open conversation (DEC-15)

**Server side:**
- The person may delete the conversation that is open now, after a clear confirmation.
- 0247's command first ends a live call on that conversation through the existing server end path
  (`end_call_v1(…, 'SERVER_ENDED', 'RECOVERY')`). The queue, permits and latency are unchanged.
- The same transaction then suppresses and deletes the conversation.
- 0236's fence and epoch refuse every late result: a reply, capture, analysis, establishment, attention, embedding or
  Replay.

**Mobile:**
- The open conversation has its own **PROPOSED** confirmation, which says that it ends.
- Once it is deleted, the surface opens a new conversation through the existing switch.

## 4. Proof

- `database/verify-migration-0256.mjs` (`npm run verify:intel-semantic-review-01:knowledge-identity`, CI step after the
  revision readers).
- Re-anchored verifiers: `verify-migration-0247` K2 and `verify-migration-0249` C0.
- The execution record's row for 0256.
