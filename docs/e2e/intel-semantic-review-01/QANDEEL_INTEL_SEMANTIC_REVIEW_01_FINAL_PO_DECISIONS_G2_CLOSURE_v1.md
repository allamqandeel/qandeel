# QANDEEL — INTEL-SEMANTIC-REVIEW-01 — ARC 1 — Final PO Decisions & G2 Closure Directions (v1)

**Source:** the Product Owner's directive "ARC 1 — Final PO Decisions & G2 Closure Directions" (2026-12-15). It was given after the PO reviewed the Final Corrective Round closure report at `4ef141d8` and the DEC-22 proposed copy.

**Status:**
- STAGE 1: CONDITIONAL ENGINEERING ACCEPTANCE.
- ARABIC PRODUCT COPY: APPROVED WITH FOUR AMENDMENTS.
- G2: PENDING FINAL ACCEPTANCE, after the targeted verification below.
- ADDITIONAL BUDGET: NOT AUTHORIZED (cap USD 30.00, settled 18.5038, remaining 11.4962, additional 0.00; no new paid requests).
- STAGE 2: PENDING AUTHORIZATION. No activation of the new architecture, no merge to main before explicit authorization.

## 1. DEC-22: Product Copy Gate

The 31 Arabic rows are **APPROVED**. Four of them are replaced verbatim:

| Row | Approved Arabic |
|---|---|
| 19 | حذف المعرفة التي كوّنها قنديل عنك الآن |
| 22 | ستُسحب موافقتك وتُحذف المعرفة التي كوّنها قنديل عنك. تبقى محادثاتك وما طلبت منه صراحةً أن يتذكره. لا يمكن التراجع عن الحذف. |
| 28 | ستُحذف المعرفة التي كوّنها قنديل عنك. تبقى محادثاتك وما طلبت منه صراحةً أن يتذكره. لا يمكن التراجع عن الحذف. |
| 31 | أثناء المكالمات، يُرسل صوتك إلى Speechmatics لتحويله إلى نص. |

- The other 27 Arabic rows are approved exactly as proposed in `QANDEEL_INTEL_SEMANTIC_REVIEW_01_DEC22_PROPOSED_COPY_v1.md`.
- The English rows are to be submitted together, for verbatim approval, without reopening the Arabic.
- `VOICE_RECORDING_V5` is approved. Consent is re-asked before any voice processing that the new version covers.
- `COGNITIVE_ANALYSIS_V1` stays unchanged.

## 2. Sensitive categories

**Added:** ETHNIC_ORIGIN, GENDER_IDENTITY, CRIMINAL_HISTORY.

**Rules:**
- No sensitive personal knowledge may be formed unless it rests on the user's explicit disclosure.
- The protection must not restrict QANDEEL's natural conversation or its discussion of these subjects.

## 3. Provider binding

**Completed for:** the Reply Model, Query Embeddings, Shared World and Public World.

**Rules:**
- Coverage is checked **before** data is sent, never after a result arrives.
- Each service's consent is independent. Refusing cognitive analysis does not block authorized ordinary conversation.
- A provider refusal for missing consent is classified separately from technical failures, so it never leads to an automatic HELD.

## 4. HELD and operator reverts

- **Default:** OPERATOR bulk reverts stay held during HELD STEWARDSHIP.
- **Repair path:** an independent, authorized administrative repair path is allowed. It is subject to privacy, evidence integrity and review, and it does not restart the faulty writer.
- **No revival:** deleted knowledge is never revived.

## 5. Recognizer recovery

It is not acceptable for QANDEEL to stay unable to understand the user while the call continues because the recognizer failed. Automatic recovery of the speech recognizer happens **inside the same connection**:
- limited, deliberate recovery attempts;
- no duplicate or conflicting recognizers;
- call continuity, audio and barge-in protected;
- VAD is never a permanent substitute for recognition;
- if recovery fails, the call ends safely and clearly, under the governing contracts.

The user never has to reconnect to recover from a recoverable fault.

## 6. Remaining critical fixes, before G2

**A. Derived knowledge erasure.**
- A Reading that rests only on a Memory kept within an ongoing erasure run is handled.
- Derived knowledge from evidence that is no longer valid is never shown or used.

**B. Natural user commands during HELD.**
- Clear user commands to forget or correct stay executable during HELD, as a direct command or a natural conversational phrasing.
- User commands are separated from the stopped cognitive-analysis responsibility.
- A guess or an unconfirmed inference is never treated as the user's command.

## 7. Deferred, non-blocking improvements

- Secondary performance improvements and the remaining per-item paths go to the backlog, each with an owner and a due point.
- No real privacy gap may be deferred as a performance improvement.
- Erasure of real Public publications stays a mandatory condition before Public World launches in Stage 9. Stage 9 is not opened now.

## 8. Device verification

**One combined round on Android and iOS, after the copy approval, targeting:**
- the consent screen;
- pause, resume and withdraw;
- the deletion surfaces;
- the voice-consent update;
- call continuity and recognizer recovery.

**Limits:**
- The PO is not asked for a separate series of tests per fix.
- Any verification that needs paid requests needs prior authorization.

## 9. Execution efficiency

The approved efficiency policy continues:
- targeted tests for new changes and their dependencies;
- reuse of valid earlier results;
- no full API, mobile or verifier reruns without a technical reason;
- no unnecessary CI;
- no long report;
- no lowering of acceptance criteria and no skipping of critical tests.

## 10–11. Budget and final checkpoint

**Budget:** unchanged, as in the status above.

**Final checkpoint:** a short closure message covering:
1. the new fixes;
2. the targeted tests;
3. the English copy for approval;
4. G2 readiness;
5. device verification status;
6. real remaining blockers;
7. the exact budget required to start Stage 2.

Approved decisions are not reopened.
