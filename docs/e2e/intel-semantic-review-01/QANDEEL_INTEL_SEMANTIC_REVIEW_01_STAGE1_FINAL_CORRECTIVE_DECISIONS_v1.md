# QANDEEL — INTEL-SEMANTIC-REVIEW-01 — ARC 1 — Stage 1 Final Corrective Round — PO decisions (v1)

**Source:** the Product Owner's directive "ARC 1 — Stage 1 Final Corrective Round" (2026-12-15). It was given after the
PO reviewed `STAGE1_FOUNDATION_COMPLETION_G2_READINESS_REPORT_v1` and `STAGE1_DRILLS_v1.json`.

**Status:**
- STAGE 1 FINAL CORRECTIVE ROUND: AUTHORIZED.
- G2: PENDING ACCEPTANCE (not accepted yet).
- ADDITIONAL PAID BUDGET: NOT AUTHORIZED.
- STAGE 2: NOT AUTHORIZED TO START.
- PRODUCTION RELEASE: NOT AUTHORIZED.

These decisions bind over the Phase C contract, the approval annex and DEC-01 … DEC-13
(`…_STAGE1_COMPLETION_DECISIONS_v1.md`) wherever they differ. Decisions already taken are not reopened.

## Decisions

| ID | Decision |
|---|---|
| DEC-14 | **Independent knowledge identity.** The model that ties a topic's and a Memory's identity to the conversation that founded it is re-engineered. A knowledge topic is an independent entity: deleting its founding conversation does not end its identity. The binding rules follow this table. **Delete-on-origin is NOT approved as the solution.** |
| DEC-15 | **Deleting the open conversation** is allowed. It requires a clear confirmation, and the conversation is then ended safely. No late result may re-create its deleted content or knowledge. |
| DEC-16 | **RETRIEVAL is its own engineering responsibility.** It is subject to consents, privacy, Activation Modes, HELD and decision records. It is NOT a new agent, brain, or extra LLM request per retrieval. Retrieval stays unified, and context stays shared effectively. |
| DEC-17 | **Erase-now without prior consent.** A person who never granted cognitive-analysis consent can erase their existing knowledge at once, including knowledge left from the transition period. |
| DEC-18 | **Provider binding and disclosure.** The approved `COGNITIVE_ANALYSIS_V1` text stays byte-exact. Cognitive analysis is bound to OpenAI, the provider the consent names. Sending analysis data to any other provider without the matching consent is prevented. The Speechmatics disclosure is to be checked within the voice-processing consent; if it is insufficient, the additional wording is to be proposed for approval. The approved text is never changed without the Product Copy Gate. |
| DEC-19 | **Consent presentation.** The s1c presentation choices are APPROVED. The binding rules follow this table. |
| DEC-20 | **Call silence.** The approved and the not-approved behaviours follow this table. |
| DEC-21 | **Historical FORGET:** the dry-run result (zero items) is approved. **No actual deletion in this round.** |
| DEC-22 | **Product copy.** Every new proposed string is collected into ONE short message in Arabic, covering consent settings, pause / resume / withdraw, deletion confirmations, deleting topics / Readings / conversations, and privacy states and notices. It goes up for one verbatim approval and does not stop other engineering work. |

### DEC-14: what the re-engineered identity model must do

- Keep knowledge that is supported by independent, valid evidence.
- Remove deleted evidence and re-evaluate the knowledge.
- Keep the topic's identity, relations and lawful history continuous.
- Prevent deleted content from returning through the identity or through derived evidence.
- Delete knowledge that no longer has valid evidence.
- Protect historical Replay under the approved deletion exceptions.
- Implement the governing change to the identity model without losing correct knowledge.

### DEC-19: the approved presentation rules

- A withdrawal is respected: consent is not re-requested automatically.
- A pause is respected.
- The screen is not shown over a live call or Replay.
- A decline is respected without nagging.
- If analysis resumes while a newer consent version exists, the required consent is obtained BEFORE resuming.
- A failed recording of a decline is never implied consent.

### DEC-20: call silence

Approved:
- A recognizer failure is not real silence, and there is a mechanism to handle the failure.
- MUTE is not conversational activity.
- The call ends after 5 minutes of real silence, with technical slack of at most 1 s.
- A successful reconnect starts a fresh clock.

**NOT approved:** keeping the call up to 60 minutes because a playout-end confirmation was lost. Use an independent, time-bounded check of the audio playout state, so that a lost signal never leaves the call hanging.

Preserve audio quality, call continuity, barge-in and the governing contracts.

## Mandatory G2 blocker resolution

- **B-1 Retrieval performance.**
  - **Build:** set-based privacy filtering, instead of the costly per-item check.
  - **Measured now at 50k items:** hybrid 14.4 s, per-item filter 9.8 s. Unacceptable.
  - **Re-measure** at 500 / 5,000 / 50,000 items with p50, p95, query plans and concurrency effect.
  - **Must not:** weaken privacy or retrieval accuracy, or impose an artificial cap on the size of QANDEEL's knowledge.
  - **Prove:** semantic and security equivalence of the old and new bar, including deletion and consent races.
- **B-2 Knowledge identity.** Implement DEC-14 in full, with tests proving:
  - a valid topic survives deletion of its origin conversation when independent evidence exists;
  - unsupported knowledge is deleted;
  - identity does not change without need;
  - no deleted content is restored;
  - relations, history and Replay stay intact.
- **B-3 Provider binding.** Implement DEC-18. Test that processing by any provider not covered by the consent in force is refused BEFORE data is sent.
- **B-4 Sensitive inference.**
  - **Prevent:** forming sensitive cognitive hypotheses that are not grounded in an explicit disclosure by the user.
  - **Applies to:** knowledge and hypothesis formation, storage and use, not final capture only.
  - **Limit:** this protection must not become a general restriction that stops QANDEEL understanding or talking with the user naturally.
- **B-5 Public and shared Replay erasure.**
  - **Complete:** erasure reach to the public and shared Replay recordings QANDEEL holds, and re-arming of owed erasure work after a call ends.
  - **Keep:** the user's rights to publish and export their own Replay.
  - **Distinguish:** copies under QANDEEL's control from files the user already exported outside the system.
- **B-6 Complete HELD semantics.** Close all seven open items:
  1. the legacy writer pre-check;
  2. memory capture, information gaps and indexers;
  3. live attention settlement;
  4. PERSON revisions;
  5. owed-work retention;
  6. Replay analysis protection;
  7. the live-call analysis-worker harness.

  Under HELD:
  - The legacy writer does not resume automatically.
  - The user's correction and deletion commands are never disabled because a cognitive responsibility is stopped.
  - Owed cognitive work is kept without bypassing the consent and deletion rules or the approved retention periods.

## Verification and acceptance

Keep every frozen acceptance criterion.
- Re-test the affected paths.
- Complete the eight drills, including the gaps the report found.
- Re-run the drills that rest on synthetic data once the real cognitive writers exist at their stages.
- Keep historical Replay intact.
- Verify every consent-text promise.
- Verify the Android and iOS UIs at the appropriate checkpoint.
- Record the three proven environmental failures, never counted as a pass and never weakening a test.

Also:
- No CI after every change.
- No repeated phone tests asked of the PO.
- Do not activate the consent or the new architecture before their conditions are complete.

## Budget

- Cumulative hard cap: USD 30.00.
- Guard-settled spend: USD 18.5038.
- Remaining: USD 11.4962.
- Additional: USD 0.00.

Local, free tests only: no holdout and no new paid request.

## Next checkpoint: "Stage 1 — Final Corrective Closure & G2 Readiness"

It must cover:
- B-1 … B-6 closure results;
- performance before and after;
- proof of knowledge-identity independence;
- completeness of privacy, consent and deletion protection;
- test and drill results;
- the new copy for approval;
- G2 and Stage 2 readiness;
- the next budget and why.

No Stage 2 and no merge to main without an explicit order.
