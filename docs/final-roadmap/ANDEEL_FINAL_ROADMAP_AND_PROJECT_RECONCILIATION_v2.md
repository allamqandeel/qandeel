# ANDEEL — Final Roadmap and Project Reconciliation, v2

**Date:** 2026-12-29 · **Task:** R1 — Project Control Reset · **Basis:** the
[Product Owner's decisions](ANDEEL_FINAL_ROADMAP_PO_DECISIONS_2026-12-29.md) · **Product code changed:** none · **Spent:** USD 0.00

**Status:** APPROVED by the Product Owner on 2026-12-29. Its fourteen questions are answered in the
[R1 final approval](ANDEEL_R1_FINAL_APPROVAL_PO_DECISIONS_2026-12-29.md); the text below is kept as it was read. The live state is in the governing documents.

Version 1 was a proposal. This version applies the decisions. The official plan is the [Roadmap](../../QANDEEL_PRODUCT_ROADMAP.md);
this report explains how it was reached and what still needs a decision.

---

## 1. Where ANDEEL is

ANDEEL is a large working product in development. It is not hosted, not released and not cleared for real personal data.

| Checked against the approved scope | Functions and moments |
|---|---|
| Complete in the code | 60 |
| Built, but switched off or not qualified for real use | 45 |
| Partly built | 25 |
| Missing | 24 |
| **Total** | **154** |

- **Most complete:** first use, Personal conversation, the Map, settings, notifications inside the app.
- **Built and waiting behind gates:** voice notes, calls, Replay, most of Shared World, Matching and Introductions.
- **Not built:** plans, Credits and payment; reporting and blocking; several Public functions; store release and the final brand.
- **The intelligence programme is closed.** Its architecture is official, its formal acceptance is NOT MET, and it was not
  conclusively shown to give better conversations. R4 judges it by experience.
- **An important finding:** when the consent text and settings are not installed, the app still answers through the older path. R3
  must prove that the running app uses Reply, Read and Reflect over One Living Knowledge (`INTEL-53`).

**State of pull request 445.** Merged into `main` as `491785e4`. API and Mobile CI passed on its tested version. The iPhone
live-call gate failed on two cases, and the World gate did not complete, although no case in it failed. Those exceptions were accepted
for engineering integration only and stay mandatory in R4.

**Checks on `main` for `491785e4`.** When this was written, API CI and the iPhone World gate were still running, and one of the World gate's phone jobs had been cancelled. Mobile CI had failed because its iOS build never received a machine; its Android parts passed. The iPhone live-call gate had failed at `ITG-03`, a second connection loss for silence, and seven later cases were not reached; whether the app or the simulator caused it is not established. `main` is therefore **not fully green**.

---

## 2. What was closed on existing evidence

| Item | Why |
|---|---|
| `AI-02` | Superseded. Every structured role and the reply go through one provider selection (`apps/api/src/model-router/brain-provider.ts`, `reply-router.factory.ts`), as the Product Owner's OpenAI Intelligence Adoption decided (2026-12-04). No per-adapter binding is left; the data-terms half stays in `QAN-BL-AI-01`. |
| `AI-03` | Superseded. The item concerns the price of a provider that is not selected. The live need, reviewed price rates for the providers in use, is `QAN-BL-ECON-02`. If that provider is ever selected again, its rate is part of the same item. |
| `CI-09` | Completed. The check reads both instants from the database clock (`database/verify-migration-0130.mjs:522-524`, commit `8fe87a81`), merged through PR #445 as `491785e4`. |
| `INTEL-27` | Completed. The exit condition is met: `verify-migration-0259` finishes in CI (7 min 22 s, run 51337441231) and API CI passed whole on `0d7fdc7a` (run 52505948308). |
| Log 003, 004 | the present mechanism and its measurements answer them |

Of the 27 needs found in version 1, one was fixed in R1 (document checks that skipped silently), two were settled by review (the journey
matrix; old references without a definition), and the others are now owned items. Finished stages are not reopened.

---

## 3. The 22 improvement entries

| No. | Entry | Status | Where it lives now | What remains |
|---|---|---|---|---|
| 001 | Keeping to preferences | VERIFICATION REQUIRED | R3, `INTEL-54` | Measure dialect, brevity, humour, explanation style on Luna with v8, across long conversations |
| 002 | Who said what in group talk | VERIFICATION REQUIRED | R8a, `SHARED-01` | One Shared attribution measurement on Luna; ANDEEL's earlier replies still reach the model without the person answered |
| 003 | Saying done before it is done | RESOLVED | closed; wrong target stays in `INTEL-52` | Confirm in the integrated real experience. The wrong target (A10, not met) is a different defect and stays open |
| 004 | A forgotten fact returning | RESOLVED | closed; reconcile `INTEL-47` | Not hosted. INTEL-47 is still listed open and must be reconciled with 0324 |
| 005 | Incomplete or future facts stored as current | VERIFICATION REQUIRED | R3, `INTEL-54` | No recorded test aimed at future-stored-as-current (e.g. a future employer). Related retention and state weaknesses are measured and real |
| 006 | Correct facts refused | SUPERSEDED | core R3, `INTEL-54`; improvement stays in the log | Improvement half: capture recall, 6-facts and 280-character bounds, Read excerpts refused in about 1 exchange in 5 (re-read, not lost) |
| 007 | Gender and name of the person | VERIFICATION REQUIRED | R3, `INTEL-54` | Short Arabic check on Luna: female user, corrected gender, unknown name. No trusted stored source of gender found |
| 008 | Joking after being asked not to | VERIFICATION REQUIRED | R3, `INTEL-54` | Include in the 001 measurement; no separate task |
| 009 | Knowledge lost to an invalid answer | SUPERSEDED | core R3, `INTEL-54`; improvement stays in the log | Improvement half: lower the refusal rate and cost of the second request. 19 of 379 facts lost to EVIDENCE_UNKNOWN were corrected at engineering level only |
| 010 | Recall coverage in Shared World | VERIFICATION REQUIRED | core R8a, `SHARED-01`; improvement stays in the log | Recall quality on Luna never measured, nor behaviour above 48 KB. Improvement half: two-level retrieval for very large Worlds |
| 011 | A withdrawn position kept as current | VERIFICATION REQUIRED | R8a, `SHARED-01` | Test withdrawal WITHOUT a new position: "revises" needs a new place, so this case has no explicit route (design reading, not an observed failure) |
| 012 | Finding a disclosure | VERIFICATION REQUIRED | R8a, `SHARED-01` | Measure leaks on Luna; last figures (36/90 leaks) are DeepSeek. Depends on INTEL-44 fix |
| 013 | Facts credited to their owner | VERIFICATION REQUIRED | R8a, `SHARED-01` | Same single Luna measurement as 012; attribution outside spans rests on the checker alone |
| 014 | Dialects and hints | VERIFICATION REQUIRED | R8a, `SHARED-01` | Dialect and hint cases in the 012 measurement |
| 015 | Too much withheld | VERIFICATION REQUIRED | core R8a, `SHARED-01`; improvement stays in the log | False blocks and naturalness on Luna after the INTEL-44 fix. Improvement half: fewer false blocks, more natural mention |
| 016 | Reliability of the checker | CORRECTION REQUIRED | R3, `INTEL-44`; then R8a, `SHARED-01` | Fix the schema, then the never-run Level 2 end-to-end proof. Refusal is expected for Shared, not observed there |
| 017 | The language of the original topic | VERIFICATION REQUIRED | R8b, `PUB-LANG-01` | Small Arabic / dialect / English run on Luna. |
| 018 | Faster stop when interrupted (Android) | STAYS DEFERRED | stays in the log | nothing before launch |
| 019 | Echo on a real iPhone | VERIFICATION REQUIRED | R4, `VOICE-08` | Core AEC proven on one phone. Unproven: Bluetooth, earpiece, lock screen, noise, other iPhones; speaking over the loudspeaker not reliably detected |
| 020 | Sound cue at Replay intervals | STAYS DEFERRED | stays in the log | nothing before launch |
| 021 | Map memory retention | STAYS DEFERRED | stays in the log, same reopening conditions | nothing before launch |
| 022 | First tap after a fresh install | STAYS DEFERRED | stays in the log | nothing before launch |

- **Resolved:** 003, 004. **Superseded in their core:** 006, 009. **Correction required:** 016. **Verification required:** 001, 002, 005,
  007, 008, 010, 011, 012, 013, 014, 015, 017, 019.
- These are **three measurements and one correction**, not 14 tasks: one Personal, one Shared, one
  Public, and the checker's request, plus the real-phone sound checks of 019 inside R4.
- Shared results in 002 and 012 to 016 came from an earlier model. They are neither current measurements nor proof.

### The Future Improvements list now

| No. | Deferred part |
|---|---|
| 006 | accuracy and rate of capture, beyond correct storage |
| 009 | rare model failures and the cost of a second request |
| 010 | scale, speed and cost of recall in very large Worlds |
| 015 | less remaining over-withholding and more natural mention |
| 018 | stopping within 50 ms when interrupted on Android |
| 020 | an audible cue at Replay intervals |
| 021 | memory kept by the Map's drawing library; original reopening conditions kept |
| 022 | the first tap right after a fresh install |

The [Word file](../future-improvements/QANDEEL_FUTURE_IMPROVEMENTS.docx) was updated, and its earlier version is in the archive.

---

## 4. Remaining obligations

The register held 210 items, 144 of them open. After matching, merging and adding needs that had no owner:

| | Count |
|---|---|
| Items in the index, including every old one | 242 |
| **Open obligations** | **126** |
| of which block launch | 49 |
| Added now because nobody owned them | 32 |
| Merged into another item, with their exit condition | 46 |
| Closed now on evidence | 4 |

| Class | Open items |
|---|---|
| 1 — Mandatory functional completion | 28 |
| 2 — Mandatory safety, privacy & reliability | 24 |
| 3 — Production & launch readiness | 24 |
| 4 — Required verification & acceptance | 25 |
| 5 — Parallel engineering improvement | 11 |
| Proposed for deferral or closure, awaiting approval | 11 |
| Waiting for an answer from the Product Owner | 3 |

Merging hides nothing: each merged item is named by its carrier, and a result of NOT MET stays NOT MET. The largest merge joins 14
separate acceptance checks into the one Personal acceptance in R4 (`INTEL-32`).

---

## 5. The final roadmap

| Step | Size | Open items | Blockers | Needs first |
|---|---|---|---|---|
| R1 — Project Control Reset | limited to medium | 0 | 0 | — |
| R2 — CI & Engineering Efficiency | medium | 8 | 2 | its contract approved |
| R3 — Functional Corrections & Core Readiness | long | 26 | 5 | R1; the trust repairs of R2 strongly preferred |
| R4 — Final Integrated Real Experience | long | 19 | 5 | R3 |
| R5 — Legal, Consent, Safety & Providers | medium, external | 7 | 5 | may be prepared now |
| R6 — Production Foundation | long, external | 11 | 9 | a hosting decision |
| R7 — Data Rights & User Protection | medium to long | 7 | 4 | the Worlds it covers |
| R8a — Shared World Completion | long | 11 | 3 | R4 |
| R8b — Public World & Replay Publishing Completion | very long | 11 | 3 | R4, parts of R7 |
| R8c — Matching & Introductions Completion | long | 5 | 2 | R4, R5 |
| R9a — AI Economy & Cost Audit | medium | 1 | 1 | R4; hosted costs need R6 |
| R9b — Plans, Credits & Payment | long, external | 2 | 2 | R9a |
| R10 — Capacity, Performance & Reliability | long, external | 4 | 2 | R6; ends after R8 |
| R11 — Brand, Complete Product Experience & Store Readiness | medium to long, external | 9 | 5 | ends after R8 and R9b |
| R12 — Final Integrated Product Acceptance & Launch | long | 1 | 1 | everything |
| E1 — Controlled Engineering Cleanup | limited to medium | 4 | 0 | each replacement proven |

- **Product stream:** R1 → R3 → R4 → R8a, R8b and R8c → R12.
- **Engineering stream:** R2, R5, R6, R7, R9a, R9b, R10, R11.
- **Can run side by side now, if authorized:** R2 with R3 when they do not touch the same files; preparation for R5, R6, R10 and R11.
- **Knowledge World Scalability, Navigation & Live Understanding** has its own section, criteria and owner in the Roadmap, §5.
- **Replay's** no-regression gate is kept in the Roadmap, §6.

### Expected long or hard work

1. **R8b, Public World and publishing:** the longest step. Discovery lenses, reactions, voice replies and reporting are not built.
2. **R9b, payment:** none of it exists, and it depends on stores and measured cost.
3. **R10, capacity:** 1,000 simultaneous calls depend on provider capacity that must be requested early. It may decide the launch date.
4. **R5, permission to serve real people:** depends on legal and safety reviewers outside engineering.
5. **R8a, the Shared timeline** (`CW-07`), if it stays in the first release.
6. **R4:** its length depends on what the experience shows.

---

## 6. Deferral proposals for one approval

Nothing here has been deferred. Each stays required until approved.

| Item | Function | Evidence that the core is complete | What would wait | Effect on the person | Reason | Reopens when |
|---|---|---|---|---|---|---|
| `OPEN-06` | Timeline of a conversation | Preview, step, inspect and return are built and wired (`CosmosTimelineRail.tsx:190-212`) | A personal bookmark on a moment | The person finds an old moment by the timeline or the conversation list | Stage 6 itself ruled "defer beyond v1" | People ask to return to named moments |
| `OPEN-08` | Timeline of a conversation | As above; the frozen requirement is equal reach, not coarse steps | A larger time step | Long conversations take more gestures | Same Stage 6 ruling | Evidence that long timelines are hard to cross |
| `OPEN-09` | Timeline of a conversation | As above | Jump from an item to its earlier version | The earlier version is reached through the timeline | Same Stage 6 ruling | People ask how one idea changed |
| `NAV-01` | Time across conversations | Each conversation has a timeline, and "all my topics now" spans conversations | One timeline over months | No single line; topics and the list serve instead | Excluded by design in T-07; a new navigation system, not a missing part | The Product Owner opens a cross-conversation time contract |
| `NAV-04` | Details of a topic in the Personal World | The approved v1 is the summary sheet with its conversation and Replay entries | A full detail page | The person opens the conversation to see everything behind a topic | The Product Owner fixed "V1 = the PEEK" | R4 shows people cannot reach the detail they need |
| `CW-06` | An ended Shared World | It stays readable as a conversation | Its map, read-only | Former members reread the words, not the map | The Product Owner kept the existing reading unchanged (2026-10-08) | A decision on what an ended map shows |
| `CW-08` | Sources in the Shared map | Every source is shown in full | A jump to the message's place in the conversation | The person scrolls to find it | A shortcut, recorded as such at closure | The Shared acceptance shows people need it |
| `CTX-01` | The map and relevance to the present talk | The map is complete, and the choice of related knowledge for replies is built | The World rearranges around the talk | The map stays still; it claims nothing false | P4 calls it a "future capability". R4 still judges the relevance of replies | Before any function claims such rearrangement |
| `VOICE-20` | Listening in calls | Calls are built and accepted on both platforms | Very quiet words outside a paused reply | A very soft sentence may wait for the next louder one | Narrow and low severity; the Product Owner limited the earlier correction (2026-12-13) | R4 shows it happens in normal use |

**Two proposed closures.** `OPEN-19` (a notice that nothing changed): the freeze record finds no v1 failure without it. `IP-01` (personal style in public): CW2-04 §21 forbids Personal context there.

---

## 7. Decisions still needed

**Now, to close R1**

| No. | Question | Recommendation |
|---|---|---|
| 1 | Approve the nine deferrals and two closures in §6? | Yes |
| 2 | Is a reminder at an exact time part of the first release? | Yes, in R3. The approved notification rules presume it and the Settings text already mentions it. |
| 3 | Is a timeline of the Shared World part of the first release? | The definition names it, and a later decision separated it. It stays required in R8a unless you defer it explicitly. It is one of the largest single items left. |
| 4 | Should ANDEEL's own words found a place on the Shared map? | Keep human words only, and close. The map then shows what the members said. |
| 5 | Can a person stop a reply that is still being written? | Yes, in R3. The server already supports it |
| 6 | Should the app show maintenance and "please update" messages? | Yes, in R11 (`OPS-01`) |
| 7 | Calls between people in a Shared World were approved but not as a launch condition. Does the full-scope decision change that? | Keep them for after launch, and record them in the log |
| 8 | Choosing ANDEEL's voice? | One voice at launch, as decided before; record the choice in the log |
| 9 | Naming a goal or situation as the subject of a talk? | No separate screen; ANDEEL understands it from the talk |
| 10 | Reading Public World without an account? | No. The definition speaks of registered members |
| 11 | A special moment for someone returning after weeks? | Keep the present behaviour |
| 12 | Close old pull requests 387, 391, 392, 393, 410, 411 and 412, and issue 243? | Yes. Their work was replaced or absorbed. Keep 406 until R2 takes its idea |
| 13 | Retire `HONOR-CORR-01` (suspended call corrections) as a separate release gate? | Yes. Later work replaced it, and R4 checks its cases (`INTEL-32`). It stays a gate until answered |
| 14 | Approve the [R2 execution contract](ANDEEL_R2_CI_ENGINEERING_EFFICIENCY_EXECUTION_CONTRACT_v1.md)? | Yes |

**Later, each at the start of its step**

| Step | Decision |
|---|---|
| R3 | how an unclear "yes" is handled before anything is deleted (recommended: ask again, with an undo); voice notes from phones with a longer first sound frame |
| R5 | launch countries, minimum age, who writes the legal texts, who reviews the safety replies |
| R6 | host and region; a new production database or the old one; how long spoken replies are kept |
| R8b | what happens to a publication when the conversation under it is deleted |
| R10 | the economical capacity mechanism and operating limits, before any large paid test |
| R11 | the final logo, icon and Lantern art |
| Any time | whether the public code repository, which has no licence, should stay public |

---

## 8. Governing documents

| Document | Role | Before | Now |
|---|---|---|---|
| Project Map | structure, architecture, core rules | 534 KB | 45 KB |
| Current State | what is true now | 599 KB | 7 KB |
| Roadmap | the approved plan and order | 267 KB | 17 KB |
| Backlog | obligations, defects, risks | 1.29 MB | 184 KB |
| Future Improvements log | approved later improvements only | 22 active entries | 8 active entries |

- Every earlier version is in the [archive](../archive/2026-12-reconciliation/README.md), byte for byte, with checksums.
- An archived entry's conditions stay in force and are linked by line number, so no binding decision was lost.
- A new check, `npm run test:governance-registers-contract`, runs with the existing closure check in CI. It refuses an item without an open
  owner, a lost or repeated item, a merged item its carrier forgot, wrong counts, a stale migration number, a changed archive and
  documents that grow again. Fifteen planted faults proved that it catches them.
- Checks that read old history now read the archive, and checks that used to skip silently no longer do.
- **Not touched:** old branches, work folders and local report folders. Each needs a look and a backup before any deletion.

---

## 9. The next path

1. The Product Owner answers §7, first table. The register is then updated and R1 closes.
2. With the contract approved, R2 starts, first with the repairs that make results trustworthy.
3. An execution contract for R3 is prepared. R3 starts only when it is authorized.
4. If wanted, early preparation starts for the long external waits: legal texts, hosting options, provider capacity, store accounts and art.

Until then nothing is authorized beyond R1: no product development, paid test, hosting or real personal data.

---

## Annex A. The 154 functions and moments

### A.1 Not complete

| ID | Function or moment | State | Backlog | Step |
|---|---|---|---|---|
| A-01 | Open the app: static launch → system handoff | PARTIAL | BRAND-03 | R11 |
| A-02 | App icon on the device | PARTIAL | BRAND-03 | R11 |
| A-03 | The lantern gateway identity moment | MISSING | LANTERN-01 | R11 |
| A-04 | App held for maintenance | MISSING (question) | NONE | R6 |
| A-05 | App too old to continue | MISSING (question) | NONE | R6 |
| B-05 | Stop a reply that is still being produced | MISSING (question) | NONE | R3 |
| B-15 | Tell ANDEEL which goal / situation / decision / relationship we are talking about | MISSING (question) | NONE | R3 |
| B-16 | The world reorganizes around what we are talking about now | MISSING | CTX-01 | NONE |
| B-18 | Use ANDEEL for months: a heavy, long world | PARTIAL | VIS-01, VIS-06 | R3 |
| B-20 | Bookmark a place, step coarsely through time, jump from an object's version, see a no-op acknowledged | MISSING (question) | OPEN-06, OPEN-08, OPEN-09, OPEN-19 | NONE |
| C-01 | Record and send a Voice Note | GATED | VOICE-01 | R4 |
| C-02 | Play back a Voice Note in history | GATED | VOICE-01 | R4 |
| C-03 | Read a transcript of a Voice Note | GATED | VOICE-01 | R4 |
| C-04 | Start a Live Call | GATED | VOICE-01 | R4 |
| C-05 | During a call, open Conversation and come back | GATED | VOICE-01 | R4 |
| C-06 | See that ANDEEL is listening / speaking | GATED | VOICE-01 | R4 |
| C-07 | Be told the call is connecting, reconnecting, failed, or the mic is blocked | GATED | VOICE-01 | R4 |
| C-08 | Lock the phone or switch apps during a call, then return | GATED | VOICE-01 | R4 |
| C-09 | A phone call, Bluetooth change or network drop interrupts | GATED | VOICE-01 | R4 |
| C-10 | Allow the microphone | GATED | VOICE-01 | R4 |
| C-11 | See a finished call in the conversation | GATED | VOICE-01 | R4 |
| C-12 | Hear ANDEEL reply aloud | GATED | VOICE-01 | R4 |
| C-13 | Choose ANDEEL's voice | MISSING (question) | NONE | NONE |
| C-14 | Keep the original audio of my calls | GATED | VOICE-01 | R4 |
| D-03 | See and edit my Name and photo | PARTIAL | NONE | R11 |
| D-12 | Adjust accessibility preferences | PARTIAL | NONE | R11 |
| D-16 | Export my data | PARTIAL | PRIV-01, PRIV-02, PRIV-03, PRIV-05, PROD-10 | R7 |
| D-17 | Delete my account | PARTIAL | ACCT-01, ACCT-03, PROD-09, PUB-ERASE-01 | R7 |
| D-18 | Get help, read legal terms, see the version | MISSING | NONE | R5 |
| E-08 | Get only safe interruptions during a call | PARTIAL | NOTIF-03, NOTIF-04 | R3 |
| E-09 | Receive a push; see a private Lock Screen | GATED | NOTIF-05 | R6 |
| F-01 | Open Plan / Usage | MISSING | NONE | R9b |
| F-02 | See my plan and what it allows | MISSING | NONE | R9b |
| F-03 | See my credits / usage | MISSING | INTEL-08, REPLAY-S9-01 | R9b |
| F-04 | Run out; an action is restricted | MISSING | NONE | R9b |
| F-05 | Upgrade / buy | MISSING | NONE | R9b |
| F-06 | Meet a premium-gated action | MISSING | NONE | R9b |
| G-01 | Open Shared World and see my worlds | GATED | NONE | R8a |
| G-02 | Invite someone with their Shared ID | GATED | NONE | R8a |
| G-03 | Receive an invitation; accept or decline | GATED | NONE | R8a |
| G-04 | A new Shared World is born and welcomes us | GATED | NONE | R8a |
| G-05 | Talk in a Shared World, with ANDEEL present | GATED | AI-08 | R8a |
| G-06 | Send a Voice Note in a Shared World | MISSING | VOICE-01 | R8a |
| G-07 | Call another human in a Shared World | MISSING (approved, not a launch condition) | NONE | NONE |
| G-08 | Let a world use what ANDEEL knows of me — and take it back | GATED | NONE | R8a |
| G-09 | Add, remove or re-admit a member | GATED | NONE | R8a |
| G-10 | Change the world's settings | GATED | NONE | R8a |
| G-11 | Choose what history a new member sees | GATED | NONE | R8a |
| G-12 | Leave a world | GATED | NONE | R8a |
| G-13 | End a world together; see it archived | GATED | CW-06 | R8a |
| G-14 | Delete something I said | GATED | NONE | R8a |
| G-15 | Come back to a world from a link or a notification | GATED | NONE | R8a |
| G-16 | An action is not available (blocked, restricted, world inert) | PARTIAL | NONE | R7 |
| G-17 | Report or block someone | MISSING | NONE | R7 |
| G-18 | After leaving, control my own old messages | GATED | NONE | R8a |
| H-02 | Browse by lens: Now, New, Rising, Most discussed, Most viewed | MISSING | NONE | R8b |
| H-04 | Open and read an Experience | GATED | REPLAY-S9-01 | R8b |
| H-05 | Reply in the discussion; ask ANDEEL | PARTIAL | BRAND-04 | R8b |
| H-06 | React to an Experience | MISSING | CW-04 | R8b |
| H-07 | Publish from my conversation to Public | PARTIAL | PUB-REV-01, REPLAY-S9-01, REPLAY-PUB-01 | R8b |
| H-09 | An Experience I open has disappeared | GATED | REPLAY-S9-01 | R8b |
| H-10 | View Public without an account | MISSING (question) | NONE | R8b |
| H-11 | Be told about something worth seeing in Public | PARTIAL | NONE | R8b |
| H-12 | Report an Experience or reply | MISSING | NONE | R7 |
| I-01 | Find Introductions | GATED | MATCH-04 | R8c |
| I-02 | Turn Introductions on; set my profile and requirements | GATED | MATCH-04 | R8c |
| I-03 | Be introduced to how Introductions works | GATED | MATCH-04 | R8c |
| I-04 | ANDEEL proposes someone | PARTIAL | MATCH-03, MATCH-04 | R8c |
| I-05 | Accept or decline; wait for the other | GATED | MATCH-03 | R8c |
| I-06 | Mutual Match: an Introduction begins | PARTIAL | NONE | R8c |
| I-07 | Reveal my photo step by step | GATED | MATCH-07, PROD-08 | R8c |
| I-08 | Turn an Introduction into an ordinary Shared World | PARTIAL | NONE | R8c |
| I-09 | End an Introduction | GATED | NONE | R8c |
| I-10 | Start meeting people again | GATED | NONE | R8c |
| I-11 | A match arrives while I am in a Live Call | GATED | NONE | R8c |
| I-12 | Get an Introductions notification privately | GATED | NOTIF-05 | R8c |
| I-13 | Block or report in Introductions | MISSING | NONE | R7 |
| J-01 | Start a Replay of this conversation | GATED | NONE | R4 |
| J-02 | Choose what part to replay | PARTIAL | AI-10 | R4 |
| J-03 | Preview before sharing | GATED | NONE | R4 |
| J-04 | Watch and hear it | GATED | MOB-06 | R4 |
| J-05 | Move through the Replay | GATED | NONE | R4 |
| J-06 | Share, export or download | PARTIAL | REPLAY-PUB-01, REPLAY-S9-01, PRIV-06, REPLAY-EXPORT-01 | R8b |
| J-07 | The source of a Replay is gone | GATED | NONE | R4 |
| J-08 | Watch a Replay published in Public | GATED | REPLAY-PUB-01, REPLAY-S9-01 | R8b |
| K-01 | Wait while ANDEEL gets ready | PARTIAL | MOB-07 | R11 |
| K-03 | Lose the network | PARTIAL | MOB-07 | R11 |
| K-05 | Something failed, and I can retry | PARTIAL | MOB-07 | R11 |
| K-06 | Something failed that I cannot fix | PARTIAL | MOB-07 | R11 |
| K-07 | Leave mid-action (send, invite, publish) and come back | PARTIAL | MOB-02 | R11 |
| K-11 | Use a screen reader, large text or reduced motion | PARTIAL | A11Y-01 | R11 |
| K-14 | Come back after weeks away | PARTIAL (question) | NONE | R11 |
| K-15 | Trust that my credentials are safe on the device | PARTIAL | SEC-01 | R6 |
| K-16 | Get ANDEEL from the store; have it work on my phone | MISSING | LAUNCH-05, LAUNCH-07, BRAND-03 | R11 |

### A.2 Complete in the code

A-06 Sign in with Email and password · A-07 Sign in with Login ID **or** Email · A-08 Sign-in failure wording and Login ID help · A-09 Create an account · A-10 Verify my email · A-11 Recover a forgotten password · A-12 My session expires or is replaced · A-13 First use: definition → Welcome → "Start with what's on your mind" · A-14 The First Conversation Opening · B-01 Move between ANDEEL, Shared World and Public World · B-02 Come back to talk: the normal opener · B-03 Write and send a message · B-04 Read ANDEEL's reply and the conversation so far · B-06 A reply fails (provider or runtime failure) · B-07 Switch between Conversation and Analysis · B-08 Be inside the Analysis as one dark place · B-09 See the Living Analysis World · B-10 Explore the world: pan, zoom, inspect · B-11 See where I am in time on the Timeline · B-12 Preview a moment, go to it, or go live · B-13 Return: back one step, to the world, to live, to the original inspection · B-14 Inspect an earlier reading or thread · B-17 Reopen the app and find myself where I was · B-19 Go back to an earlier conversation · D-01 Open General Settings · D-02 Find a setting in its group · D-04 Change my Email · D-05 Change my Login ID · D-06 Manage security: sessions, other devices, phone, recovery · D-07 Sign out · D-08 See, copy and regenerate my Shared ID · D-09 See my Public ID and use my one lifetime change · D-10 Choose Dark, Light or System · D-11 Choose the app language · D-13 Ask what ANDEEL remembers; correct it; ask it to forget · D-14 Open «فهم قنديل» / ANDEEL Understanding · D-15 Disagree with how ANDEEL reads me · E-01 Open Activity · E-02 Read the Activity feed and filter it · E-03 Find Activity empty · E-04 Tap an item and land in its exact context · E-05 Notice there is something new · E-06 Get an Attention Strip while using the app · E-07 Not be interrupted in the Analysis; see at most one strip on leaving · E-10 Be asked, in context, to allow notifications · E-11 Tune notifications · E-12 Keep quiet at night; snooze · E-13 Not be over-notified · E-14 Hear from ANDEEL proactively · E-15 Notifications are off at OS level · H-01 Enter the Public World · H-03 Search Public by meaning · H-08 Choose to appear by alias or by Name · K-02 Arrive with nothing yet · K-04 See a moment that is not ready / stale · K-08 Open ANDEEL from a link · K-09 Return to the app from the background · K-10 Use ANDEEL in Arabic or English, RTL or LTR · K-12 See ANDEEL's own icons everywhere · K-13 See ANDEEL's material, type and colour

---

## Annex B. Open items by step

**R2 — CI & Engineering Efficiency** (8)

- `CI-02`: Forward-Safety Mirror: the `QAN-INF-03` Expo Dependency-Validation Leg Fails Intermittently on Some Local Hosts
- `CI-03`: Android API 36 Emulator Boot Smoke: GitHub Runner Emulator Infrastructure (PO-WAIVED)
- `CI-04` **blocker**: iOS World Gate (BG-10): Maestro Hangs Leave Cases NOT TESTED, Evidence Is Lost When the Job Is Cancelled, and the iPhone SE Cell Exceeds Its Time Budget
- `CI-05`: Test-Fixture Cleanup / CI Hygiene: the S8B-05 CP2 Spoken-Turn Proof Leaves Orphaned Ledger Usage and Rating Rows in the Shared CI Database
- `CI-08`: Operator Harness Adapter Drift No CI Step Type-checks (`scripts/ci-01/intelligence-reality.ts` Composes the Orchestrator With 21 of 22 Arguments; `scripts/s8a-03/cp3-memory-acceptance.ts` La…
- `CI-12` **blocker**: iOS Targeted Gate `ITG-T9`: the Flow Reads Arabic Only on an English Simulator, Its In-Call Return to the Conversation Is a Synthetic Touch the Simulator Drops, and `UT-3` Waits for What J3 …
- `CI-18`: The Expo Dependency Check Has Failed for Over Twelve Weeks
- `CI-19`: Repeated Full Cycles, One Long Path, and No Required Checks on main

**R3 — Functional Corrections & Core Readiness** (26)

- `OPEN-06`: Bookmarks
- `OPEN-08`: Coarse Temporal Step
- `OPEN-09`: Object-Originated Version Jump
- `OPEN-19`: Dedicated No-Op Acknowledgement
- `NAV-01`: Cross-Session Timeline
- `VIS-01`: Heavy-History / Long-Term Living Analysis World Density + LOD Stress Proof
- `CTX-01`: Runtime-backed Conversational Relevance
- `NOTIF-03`: No User-Requested Exact-Time Reminder Runtime and No Reminder Event Producer
- `VOICE-03`: A Real Android Recording Refused by the Voice Note Duration Proof (First AAC Frame of 1792 Ticks)
- `MOB-01` **blocker**: Local `expo-sqlite` Stores Fail After BACK and a Relaunch in the Same Process (`NullPointerException`)
- `MOB-02`: Written Composer on Android: the Last Composing Word Returns at the Start of the Next Message
- `NAV-04`: No Full Personal Detail Surface Beyond the PEEK (PERSONAL-DETAIL-01)
- `VIS-04`: During a Call, Each Live Turn Scrolls the Current World's Topic Sheet Back to the Top (the Rename Editor Survives, Its Buttons Slide Under the Call Box)
- `AI-10`: Replay / Video Action Field Shapes the Real Model Writes Are Refused: `part: recent with exchanges: N` as One Value, and `said` on `part: choose`; the Reply Announces a Replay That Is Not Pr…
- `VIS-06`: Personal World: Topic Names Crowd Each Other Where Topics Gather, and Choosing a Topic or Moving Between Topics Is Hard
- `INTEL-22` **blocker**: ISR-01 Sensitive Inference Residue (B-4, `0255`): the Check Cannot Tell a Self-Disclosure From a Statement About Another Person, Re-evaluation of Already-Formed Knowledge Is Not Scheduled, H…
- `MOB-07`: iOS: the First Screen Says Nothing When the Server Is Unreachable or Its Certificate Is Not Trusted
- `INTEL-38`: ISR-01 Interpretation Decision Auditability: Request Payloads (Topics Shown, possiblySame Marks) Are Not Retained
- `INTEL-42`: ISR-01 Knowledge Integrity Findings Open at the Stage 4 Development Closure: Grouped-Knowledge Detail Loss, Dependent Review, Transient Knowledge, Stale Pending Matters, Context Capacity, At…
- `INTEL-44`: ISR-01 Shared Disclosure Check: the Request Declares an Empty List Without Its Items When a Reply Has No Claim Span (the Shape the Provider Refused in the Personal Capture)
- `INTEL-46`: What the Person Asks of Their Topics Is Understood and Not Carried Out: a Join Refused for One Extra Field, a Confirmation Refused Because It Came Before the Question, Luna's Own Joins Refus…
- `INTEL-47` **blocker**: A Reading Still Tells What the Person Asked to Be Forgotten When It Also Rests on Something Else — Blocks General Production Activation and Public Release
- `INTEL-52` **blocker**: An Ordinary Sentence Is Taken as a Memory Correction by a Fixed Text Rule, and a True Memory Is Overwritten; a Confirmed "Forget It" With Two Matches Is Left Unfinished
- `INTEL-53` **blocker**: The Official Architecture Serves the Person: Installed Consent, No Older Path, No Human Model Step in the Reply
- `INTEL-54`: Personal Obligations Restored From Future Improvements: Preferences, State and Time, Address and Names, Lost Knowledge
- `REPLAY-SEL-01`: Replay Selection: Leave a Part Out, Join Separate Parts, and Edit by Speaking

**R4 — Final Integrated Real Experience** (19)

- `NOTIF-02`: No Proactive QANDEEL Gate and No Proactive Event Producer
- `LAUNCH-04` **blocker**: Shared / Public Living Analysis — Physical Android Rapid-Interaction & Resize Stability Proof
- `RSP-03`: Arabic Global Switcher Destination Words Truncated at the Default Text Size on a Physical Phone
- `AI-04`: Shared and Public World DEEP Replies Keep the 10 s Budget Under DeepSeek
- `VOICE-04`: Personal Voice Note Physical-Device Proof List (Call, Headset, TalkBack / VoiceOver, Sign-out Cycle, Backup Run, C-53, iOS Device)
- `VOICE-08`: Live Call Endpointer on Real Speech: Room Sound on the Speaker Route Arms Utterance Ends
- `VIS-02`: Replay's Personal Map Still Draws With the Pre-COSMOS Renderer (REPLAY-COSMOS-01)
- `INTEL-07` **blocker**: Semantic Understanding & Knowledge Formation Review: Topics Are Lost or Fragmented, and an Earlier Unanswered Turn Is Merged Into the Current Intent (H-3, O-2) — CRITICAL, Mandatory Release …
- `MOB-06`: Replay Stage Residual Stalls: 0 – 2 Stage Stalls of 66.6 – 99.9 ms per Playthrough on HONOR During Audio Playback (H-6, Cause Not Established)
- `MOT-05` **blocker**: Live Knowledge Motion: the Personal Map Does Not Show QANDEEL's Understanding Developing During a Call
- `NAV-05`: «Go to this place» Does Nothing When a Knowledge Change Rebuilds the Map Under the Open PEEK (Freshness Race)
- `VIS-05`: Late Live Delivery: After Some Commits the Map Issues No Projection Read for 5 – 17 s, With No HTTP Error
- `VOICE-12`: Live Call: A Reply Closed by the Next Commit Without a Phone Barge-In Keeps Playing, and Later Replies Queue Behind It
- `VOICE-13`: iOS Call Start: When the Server Closes the First Socket Before HELLO (`4008 SILENCE`), the App Ends the Call Instead of Reconnecting
- `VOICE-20`: Live Call: Words the Recognizer Hears Below the Endpointer's Level While No Reply Is Held Wait for the Person's Next Loud Utterance
- `VOICE-21`: Live Call Latency: Speech End to QANDEEL's First Audio 2.3 – 4.0 s, and a Call's First Reply About 0.9 s Slower (the First Provider Requests After an Idle Period)
- `INTEL-32` **blocker**: ISR-01 Personal Product Acceptance Deferred to the Final Integrated Real Experience: the E2 Shadow, the `ACTIVE` Switch, A1 / A2 / A3-NH, A2-C5 and A3-I8 — Never Recorded as Passed
- `INTEL-45` **blocker**: Intelligent Knowledge Retention & Evolution: Low-Value Information Is Kept as Durable Personal Knowledge (K6 2/12, then 5/12, Now 7/12) — Blocks General Production Activation and Public Rele…
- `INTEL-50`: Proactive Intelligence: Luna Is Not Told Whether She Chose a Day or an Hour, and the Operational Limits Stay Reviewable From Real Experience

**R5 — Legal, Consent, Safety & Providers** (7)

- `AI-01` **blocker**: DeepSeek Real-User Enablement: Data Terms, Disclosure, Consent, Policy, In-App Report, Pseudonymous Identifier and Output Moderation
- `VOICE-02`: Personal Voice Note Gate-Opening Conditions: the Open External Proof Conditions PC-S1 … PC-S7 and PC-D
- `BRAND-01`: ANDEEL Brand Migration: Database-Versioned Consent and Disclosure Texts Still Name «قنديل» / QANDEEL (a Brand-Only Re-Version Would Ask Every Person Again)
- `LEGAL-01` **blocker**: Terms, Privacy Policy, Support and Contact, Version, and the Public Repository's Licence
- `LEGAL-02` **blocker**: Age Rule and Launch Countries
- `SAFE-02` **blocker**: Six Safety Replies: Language, Independent Review and a Crisis Policy
- `PRIV-08` **blocker**: Installed Consent Is a Condition of Opening Production

**R6 — Production Foundation** (11)

- `PROD-04`: Remote Auth Verification Cost and Capacity (PR01-A01 / A-03 / A-04)
- `LAUNCH-01` **blocker**: Trusted Proxy / Edge / Origin Production Proof
- `LAUNCH-02` **blocker**: Retired Login ID / Public ID Digest: Keyed (HMAC) Hardening Under Managed Key Custody (P-7)
- `LAUNCH-03` **blocker**: Shared ID Sealing Key: Production Custody, Provisioning and Rotation
- `PROD-06` **blocker**: Data API Unbounded `40001` Retry on PostgREST Before v16 (Core Conversation, Hypothesis, Shared Standing Context, Matching, Shared ID Rotation)
- `PROD-08` **blocker**: Introduction Photo Object Store: Hosted Supabase Storage Provisioning and Live Conformance
- `PROD-12` **blocker**: Hosted Replay Pool Isolation & Monitoring Proofs
- `INTEL-16` **blocker**: Superseded Post-response and Analysis Commands Stay `service_role`-Executable (the `0224` `v1` Surface, `0222`'s `v2` Coordinators Wrapped by `0226`): the Fence Is Advisory for Old Pods and …
- `PROD-14`: Permanent Voice Messages: the Reply Archive Is Uncompressed WAV (48 KB/s) Kept Without a Time Limit — Storage Cost Not Audited
- `PROD-16` **blocker**: Production E-mail: Sign-up Code, Recovery and Notices
- `PROD-17` **blocker**: Production Project, Secrets, Backups With a Tested Restore, and Alerts

**R7 — Data Rights & User Protection** (7)

- `PRIV-01`: Export My Data Omits the Reader's Later Explicit Agreement with a Disagreed Understanding Item
- `NOTIF-04`: No Security / Sign-in / Account Event Source for Activity
- `INTEL-02`: Post-Response Intelligence Ledger Content (`0029` Intent Span, `0033` Candidate Plan): Retention and Reuse After Forget / Do-Not-Rely
- `PRIV-05` **blocker**: Export My Data Omits the Reader's Shared, Public and Replay World Data
- `PROD-09` **blocker**: No World Opens in Production Without an Automated Account-Deletion Coverage Check
- `SAFE-01` **blocker**: Report and Block: Worlds, Introductions, Replies and People
- `PRIV-07` **blocker**: A Web Page to Request Account Deletion

**R8a — Shared World Completion** (11)

- `ACCT-01` **blocker**: Account Deletion Across Connected Worlds — Explicit Connected-Worlds Deletion Blocker
- `CW-05`: QANDEEL Conversational Output Cannot Be a Shared Semantic-Place Source
- `CW-06`: The Ended Shared World Has No Read-Only Living Analysis View
- `CW-07`: Shared World Temporal Navigation
- `AI-08`: QANDEEL's Earlier Shared Replies Reach the Model Without the Person They Answered
- `NAV-03` **blocker**: Shared / Public World Replay Surface
- `CW-08`: Shared World: No Navigation From a Semantic Place's Source to Its Position in the World's Conversation
- `SHARED-01` **blocker**: Shared World Privacy and Attribution Qualification on the Selected Model
- `CW-09`: Shared Voice Notes
- `CW-10`: A World's Own Mark, and Other Worlds Visible Without Revealing Them
- `ACCT-04`: Account Photo

**R8b — Public World & Replay Publishing Completion** (11)

- `CW-04`: Public Lightweight Reactions Runtime (PG-07)
- `IP-01`: Personal Interaction Preferences Do Not Shape Public World QANDEEL Replies
- `PUB-REV-01` **blocker**: Published Topic Revisions and Version-Continuous Public Discussion (PRE-LAUNCH BLOCKER)
- `REPLAY-S9-01` **blocker**: Stage 9 Must Complete Public Publishing and CW2-08 for Every Source, Integrate Replay Without Rebuilding It, and Close Only With No Replay Regression
- `PUB-ERASE-01` **blocker**: A Real Public World Publication Resting on a Deleted Conversation (a Published Replay's Public Experience) Is Held, Not Erased: the Product Behaviour Is Undecided (ISR-01 B-5) — Mandatory Be…
- `BRAND-04`: ANDEEL Brand Migration: the Public World Is Invoked Only by `@qandeel` (the Database Rule of `0147`); No `@andeel
- `PUB-LENS-01`: Public World Lenses: Now, New, Rising, Most Discussed, Most Viewed
- `PUB-VOICE-01`: Voice in the Public World: Voice Replies, and Publishing Real Voice or Part of a Call
- `NAV-06`: Replay of One's Own Public Experience
- `NOTIF-06`: Notice of Something Worth Seeing in the Public World
- `PUB-LANG-01`: The Topic's Language in the Public World

**R8c — Matching & Introductions Completion** (5)

- `MATCH-03` **blocker**: Safe Compatibility Conclusion Production Capability, AI Cost Attribution and Evaluation
- `MATCH-04` **blocker**: Understanding Readiness Before Real Matching
- `LAUNCH-05`: Introduction Photos on iOS: Device Cache Proof and Store Review of the Purpose Strings
- `PROD-10`: A Photo Object Lost From the Private Store Blocks Its Owner's Export Bundle
- `MATCH-08`: ANDEEL's Role in the Introduction, and the Step to a Shared World

**R9a — AI Economy & Cost Audit** (1)

- `ECON-02` **blocker**: Cost Audit on the Present Architecture, With Reviewed Provider Rates

**R9b — Plans, Credits & Payment** (2)

- `INTEL-08` **blocker**: Live-Call Analysis Admission Rations Funded Use by an Independent Per-User Calendar-Day Budget (`0191` `daily_attempt_budget` = 2000, UTC day, PARKED `DAILY_BUDGET_EXHAUSTED`) — Product Owne…
- `ECON-01` **blocker**: Plans, Credits, Purchase, Use, Running Out and Restore

**R10 — Capacity, Performance & Reliability** (4)

- `PROD-05`: List / Fan-out Corrections and Unmeasured Payload / Semantic-Phase Sizes (PR01-D/M)
- `VOICE-07` **blocker**: Live Call Launch Capacity Residue: an Instance Crash Loses an Uncommitted Utterance's Transcript; Cross-User First Audio Contention (#34 under SHIPPED) and the ≤ 2 s Live Focus P95 Target
- `INTEL-51`: A Very Large Vault: the Reply's Read Nears Its Time Limit at 15,000 Items, and a Reflection Finds Four of Six Long Stories and Is Sent the Name of Every Open Part of the Person's Life…
- `CAP-01` **blocker**: Growth and Capacity Readiness (GCR-01): Proven Users and Simultaneous Calls

**R11 — Brand, Complete Product Experience & Store Readiness** (9)

- `SEC-01` **blocker**: Mobile Credential Backup & Hardware Security Hardening
- `LANTERN-01` **blocker**: Lantern Gateway Identity Moment v1 — Creative / Motion / Interaction Realization
- `NOTIF-05` **blocker**: Native Push Physical-Device Exit Gates (PD-01 … PD-09)
- `LAUNCH-07` **blocker**: A Distributed iOS Build Must Carry the Third-Party Notices of the Call's Echo Canceller (BSD-3-Clause webrtc-audio-processing, Apache-2.0 abseil-cpp)
- `BRAND-03`: ANDEEL Visual Brand Identity: Logo, Icon, Launch Art and Wordmarks Still Carry the Former Identity
- `OPS-01`: Forced Update, Maintenance Message and Remote Closing, Including Public Viewing
- `OPS-02`: Crash Reports From Phones Without Private Content
- `STORE-01` **blocker**: Signed Builds, Store Accounts, Listings, Privacy Answers and Web Links
- `A11Y-02`: System Accessibility Settings: Bold Text and Reduce Transparency

**R12 — Final Integrated Product Acceptance & Launch** (1)

- `ACT-01` **blocker**: Every Approved Function Is Activated and Qualified, Not Only Merged

**E1 — Controlled Engineering Cleanup** (4)

- `MOB-03`: Conversation History Order on an Equal Timestamp: Two Exchanges Whose User Turns Share One `createdAt` Are Ordered by Their Random Id, Not by Write Order
- `INTEL-24`: ISR-01 Provider Refusal Classification Residue (`0260`): the LEGACY Semantic Chain Records a Consent Refusal as `PROVIDER_REJECTED`, and Live Attention Backs Off on It as `PROVIDER_FAILED
- `INTEL-30`: ISR-01 Future Engineering Review of the Semantic Path (Verification Cost, Source-Text Contract Censuses, Retired-Chain Removal) — Non-Blocking
- `ENG-01`: The Previous Map Renderer Is Still in the Code
