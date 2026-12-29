# ANDEEL: Protection & Memory Control Completion, proposed scope v1

**Status:** `PROPOSED (2026-12-28). NOT AUTHORIZED.` Prepared at the Product Owner's direction (Stage 7 merge authorization, section 7). Nothing here permits code, a migration, a paid request, a push or CI (BG-07).
**Base:** `main` `1f29b64814b8f3acab4a8642998172fc5feddc06` (Stage 7 integrated). Next free migration `0316`.

## 1. Result for the person

1. What I delete or ask ANDEEL to forget is gone: from everything it is given, from what it shows me, and, for a photo, from storage.
2. When I withdraw permission, what it knew stops being used.
3. When I correct something, the correction stays, and nothing true is lost on the way.

It adds no feature and does not try to make the conversation cleverer. No text rule decides meaning: Luna understands; engineering enables and protects.

## 2. The five parts

| Part | Defect | Owner item | What is known today |
|---|---|---|---|
| **A. Photo deletion** | A removed Introduction photo stays in storage | `QAN-BL-MATCH-07` | See section 3. Cause **not proven** |
| **B. Deleted conversations and forgetting** | B1: between a conversation's deletion and its erasure, ANDEEL's own opening in it can be given to the search for what to forget. B2: the person's own screens and map still show an understanding that rests partly on what was forgotten | `QAN-BL-INTEL-47` | B1, by reading the code: in `forget_items_v1` the check for a deleted conversation is applied only to messages that are *not* mandatory to read; a message not yet reflected on is mandatory, so it passes. B2 is the Product Owner's decision 1 of 2026-12-25, not built |
| **C. Withdrawal of permission** | C1: an earlier reply that repeats stored knowledge still reaches the model. C2: so does an earlier memory question with no command record. C3: a withdrawal between the last check and the sending | `QAN-BL-INTEL-52` (a) to (c) | Which stored facts a reply was given is already recorded, by identifier (`turn_memory_supplies`, `0293`) |
| **D. Knowledge held for good** | After a correction, what rested on the old fact is held "for review", and the review is never shown it | `QAN-BL-INTEL-52` (j) | 1 of 66, 3 of 72, 1 of 73 and 4 of 78 facts at the end of four synthetic runs |
| **E. Control of memory** | E1: a confirmed "forget it" with several matches is left unfinished. E2: a "yes" said in the person's own words is not understood, and an ordinary number word is read as a choice. E3: where analysis is off, a correction said in conversation does not last. E4: confirming a forgetting can repeat the whole forgotten text | `QAN-BL-INTEL-52` finding 2, (d), (e), (f), (h), wording | The "yes" is a fixed list of words in `memory-control.interpreter.ts`. In the paid checks Luna offered to save such a correction in 0 of 4 and 0 of 9 cases |

## 3. Photo deletion: a lead, not a finding

On GitHub the storage log shows a listing after the removal and **no delete request at all**. The code allows one explanation that fits: the worker takes the 25 oldest due keys from one queue shared with voice recordings, and the proof's worker has no voice store, so it postpones voice keys without contacting storage. If earlier steps on the same database leave 25 or more older voice keys, the photo is not taken in that turn.

- **If shown:** the photo is deleted in a later turn, not kept for good; the proof must then clean or allow for the queue, and the product question becomes whether a queue of one kind may delay another. That is corrected only if real.
- **If not shown:** the search goes on from evidence. No assertion is weakened in either case, and this is not called environmental before it is proven.

First act of the package: count the queue on one database in GitHub's order. Free and local.

## 4. Proposed direction and acceptance

| Part | Direction | Accepted when (each with a negative control that fails without the correction) |
|---|---|---|
| **A** | Prove the cause, correct it where it lies | After one removal the object is gone, HEAD answers 404 and no key or handle is left, also with 100 older voice keys waiting. The proof passes on the four PostgREST versions in CI |
| **B1** | The deleted conversation's bar applies to every message, mandatory or not | From the moment of deletion, 0 items of a deleted conversation in any request, for every reader of conversation text, with openings, unread messages and a forgetting under way |
| **B2** | The person-facing readers ask the same question the model's supply already asks | After a confirmed forgetting, 0 understandings that rest on it on the person's knowledge screens and map. Unrelated understandings are unchanged. Historical Replay keeps its approved guarantees |
| **C1, C2** | After a withdrawal, a reply that was given stored knowledge, or asked about it, is withheld by its record, not by its words | 0 such replies in any later request; the person's own messages and unrelated replies stay. Replies with no record are treated as not known to be clean, and withheld |
| **C3** | Permission is read once more immediately before sending | A withdrawal committed before that read stops the request. What was already sent cannot be recalled, and the record says so |
| **D** | Reflect is shown what is held, marked as such, with what changed; Luna decides keep, change or retire | 0 facts stay held after a successful review that covered them. Nothing forgotten, deleted or withdrawn comes back. Until then nothing held is used |
| **E1** | The open question survives until answered, or Luna names which facts are meant | Every one of the prepared cases ends in the right facts forgotten, or in a question still open; never "done" when it is not |
| **E2** | Luna reads the answer against the one open question; engineering checks only that the question is open and unchanged. The word lists go | Prepared answers in Arabic and English, own words included: no change on a no, an unclear answer or ordinary talk |
| **E3** | A direct correction by the person on the knowledge screen, which does not depend on what Luna offers | The corrected fact is the one used from the next message, with analysis on or off, and the old one does not return |
| **E4** | The confirmation names the matter briefly and does not quote the stored text | No confirmation contains the stored sentence. New wording passes the Copy Gate |

## 5. Order and dependencies

1. **A** first: a release blocker, free and separate from the rest.
2. **B1, C, D**: the server and database. D comes after B1, so that what is shown again is already safe.
3. **E1, E2, E4**, on one path for an open question.
4. **B2 and E3**: the person's screens, last.

- Migrations from `0316`, forward only, none earlier changed.
- E3 may need a small mobile change; it is the only part that would start native builds. If so, it needs one check on a real device.
- E2 changes what Luna is asked to return. It is needed for the protection, and it is not a refinement of her style or thinking.

## 6. Minimum verification

- One database verifier for each migration, in GitHub's order **on one database**, with the check that no function was left changed (the lesson of `0314` T7).
- Unit tests of what changed, the neighbouring verifiers, the contracts, and forward safety once at the end.
- Everything unchanged keeps its existing evidence. One push and one CI cycle at the end, each on its own approval.
- **Real model, one short check at the end, not requested now.** `INTEL-47` cannot close without one real conversation, and D and E2 depend on what Luna really does. It checks protection and control only and compares nothing. Its cases and a hard ceiling are to be proposed after the free work.

## 7. Not in this package

| Left out | Why |
|---|---|
| `QAN-BL-INTEL-45`, `-50`, `-51` | What is worth keeping, timing of openings, very large vaults: not protection defects. They stay open |
| `QAN-BL-INTEL-22`, `-26` | Privacy, due before consent is activated, and written before the one unified path. They stay blockers. Proposed: a free reading of what still holds, inside this package; any correction by a separate decision |
| `QAN-BL-ACCT-01`, `-03`, `QAN-BL-PUB-ERASE-01`, voice, iOS gates, `QAN-BL-CI-17` | Other owners and due points |
| Hosted database, activation, real personal data, general privacy certification | Not authorized, and not claimed by completing this |

## 8. Decisions for the Product Owner

1. **Scope:** the five parts as one package (recommended).
2. **E3:** a direct correction on the knowledge screen (recommended: it does not depend on Luna offering), or leave it until analysis is on for everyone.
3. **`INTEL-22` and `-26`:** include the free reading (recommended), or leave them whole for later.

On approval the items named in section 2 are re-owned to this task; until then their owner is unchanged.
