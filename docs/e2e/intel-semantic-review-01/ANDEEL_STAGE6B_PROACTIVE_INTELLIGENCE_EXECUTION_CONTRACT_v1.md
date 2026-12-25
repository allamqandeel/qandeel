# ANDEEL — Stage 06B — Proactive Intelligence — Execution Contract v1.1

**Date:** 2026-12-25. **Status:** **APPROVED** by the Product Owner on 2026-12-25 with all twelve decisions of section 15 and the six binding amendments of **section 16, which governs wherever another section still reads differently**. Execution is authorized locally, inside section 16.7.
**Authority:** the Product Owner's "Stage 06B — Contract Preparation Authorization" and "Stage 06B — Final PO Contract Approval & Execution Authorization" (both 2026-12-25).
**Base:** `main` `d424ec51` (Stage 6A merged, pull request 442). Next free migration: `0308`.
**Rule above every section:** Luna understands. Engineering enables and protects.
**Carried directives:** [development and evaluation](ANDEEL_INTELLIGENCE_DEVELOPMENT_AND_EVALUATION_DIRECTIVE_v1.md); the cognitive freedom directive of 2026-12-22.

## 0. The recommendation in brief

1. **Luna forms the intention where she already thinks.** Reflect, after a conversation rests, may also say that she wants to come back to something, when, and why. This is one more part of an answer that is already asked for: **no new request.**
2. **The intention waits in one small table.** The worker that already runs looks for what is due with a database query. No model is asked whether to contact anyone.
3. **She looks again before she speaks.** When the moment comes and nothing protective stands in the way, **one** request shows her the intention beside what she knows *now*. She speaks, waits, or lets it go. This is the only new model request in 6B, and it exists only because she herself asked for that moment.
4. **What she says is an ordinary ANDEEL message** in the person's own conversation. The notification only says that ANDEEL wrote. The person's answer continues the conversation through the same Reply, Read and Reflect.

There is no proactive engine, no scan of memories, no list of worthy events, no score and no target.

## 1. Current architecture and verified baseline

### 1.1 What exists and is reused (read in the code at `d424ec51`)

| Part | Today | Use in 6B |
|---|---|---|
| Reflect (`andeel-reflection-v4`) | One request after five quiet minutes; sees what was said with its days and hours, what is known, and writes facts with their time, open matters, contexts and a note for the next conversation | Forms and revises intentions |
| Read (`isr-01-interpretation-v11`) | Corrects or ends what is known from the message itself onward | Changed circumstances are already there when the moment comes |
| Reply (`andeel-personal-reply-v5`) | Speaks with the note, the contexts and what the message brought | Its voice and knowledge are what the opening is written with |
| `UnifiedWorkerHost` | Polls every five seconds, with leases that survive a restart | Also claims what is due |
| Activity (`0136`), Push (`0137`) | Candidates without duplicates, Allow / Reduce / Off, Quiet Hours, Snooze, ceilings, expiry, revalidation before every send, devices with their time zone | Delivery, unchanged. `PROACTIVE_GATE = 'ABSENT'` is replaced by a real verdict |
| Forgetting and consent (`0297` to `0307`) | Database barriers and triggers | Extended to the one new table |

### 1.2 What is missing

- **No initiative of any kind.** No producer, no verdict, no due work, no message of ANDEEL that is not an answer.
- **The opening note is the only forward look**, and it is read only if the person comes back by themselves.
- **"Open matters" cannot carry initiative.** Counted in the stored 6A runs: the end state of 240 messages holds **one** open matter and one closed one (Life B), and none in Life A. The approved decision that
  initiative must not need a pending-matter record is therefore also what the evidence asks for.
- **An assistant message needs a person's message before it.** Transcript, conversation window, Read, establishment and Replay find ANDEEL's words through the message they answer. An opening has none.
- **The person has never been asked.** The approved consent text promises that ANDEEL does not "contact you first without your permission" («ولا … يبادر بمراسلتك دون إذنك»), while the stored control starts at Allow for everyone, chosen or not.
  The two cannot both hold once something can be sent. Section 3.9 settles it.
- **The person's time zone is not kept.** It arrives with each message and is used once; only a registered device stores one.

### 1.3 Measured figures

| Stored runs of 6A (synthetic, paid) | Reply | Read | Reflect | Whole |
|---|---|---|---|---|
| Life B, 80 messages: requests | 80 | 90 | 15 | 330 with embeddings, live attention and one reconciliation |
| USD | 0.0159 | 0.1134 | 0.0358 | 0.1692 |
| Life A, 160 messages: requests | 160 | 173 | 27 | 597, the same |
| USD | 0.0323 | 0.2147 | 0.0753 | 0.3267 |

Life B is the corrected run, Life A the first evaluation (it was not run after the correction). One Reflect request costs about USD 0.0024 to 0.0028, one Reply 0.0002. Whole reply, Life B: 1,727 ms at the median, 2,507 at the 95th percentile.
**No paid run has measured the merged candidate**: these figures are of `76c1e216`, before `0307`. The baseline run of section 9 closes that gap for Life B.

**Main CI at `d424ec51`, when this was written:** Mobile green. API and iOS World running. iOS Targeted never ran: GitHub found no macOS machine for it; that is neither a pass nor a fault of the code. The final reading is recorded in the
Stage 6A closure, not here.

## 2. Objective

**ANDEEL takes the initiative when it would truly be good for this person, at a moment that fits their life, and otherwise stays silent.**

It should feel like someone who knows them and remembered, not like a system that noticed an event. Silence is a complete and equal outcome: a day, a month or a whole life without an initiative is never a failure by itself.
Success is not measured by messages sent, opened or answered.

## 3. Architecture

### 3.1 The whole path

| Step | Who decides | What happens | Model request |
|---|---|---|---|
| **Form** | Luna, in Reflect | A new part `comeBack` in the same answer | None added |
| **Revise** | Luna, in every later Reflect | The intentions still waiting are shown to her; she keeps, moves, rewrites or lets go. Silence keeps them | None added |
| **Wait** | Engineering | One row per intention; a query finds what is due | None |
| **Protect** | Engineering | Section 7. If a protection stands in the way the row waits or ends **without** asking the model | None |
| **Look again and speak** | Luna | `SPEAK` with her words, `WAIT` with a new moment, or `LET_GO` | **One** |
| **Commit** | Engineering | The protections are checked once more, then the opening is stored once and handed to Activity | None |
| **Continue** | Luna | The person's answer is an ordinary message; the opening stands before it for Reply, Read and Reflect | The ordinary ones |

### 3.2 Forming: what Reflect is asked

Wording, for Luna only (amended by CA-S6B-01):

> "comeBack: is there anything you would want to come to them about yourself, before they next speak to you? It may come from this conversation or from anything you know of them, their life and what you two have. Leave it empty when there is nothing. What decides is whether it would be good for
> them, from you, and at that time; you know them, so you judge. about: what it is and why it matters to them, in your own words, for you alone. rests: the K#, N#, R#, C# or U# it comes from. from and until: the first
> and the last moment at which it would still be right, in their own days and hours. waiting (I1, I2, ...) is what you already meant to come back to: keep it by saying nothing, change it, or let it go when it was talked
> about, was settled, or no longer feels right."

- **Where it comes from.** From anything she understands of the person: this conversation, what is known from before, their circumstances, interests, and the relationship. It rests on something real, named in `rests`; whether that is a good enough reason is hers alone. No earlier event, promise, pending-matter record, kind or topic is needed.
- **Time.** `from` and `until` are instants computed from her local day and hour; a date alone is accepted and means that day. A matter whose date is unknown is hers to judge ("in a few days"); she may move it later.
  Engineering checks only that the two are readable, in order, and not past.
- **Nothing more is analysed.** The same stretch, the same request, the same material plus the waiting intentions that concern it (3.10).

### 3.3 Between forming and the moment

- **The person speaks first.** The note already tells Reply what is in Luna's mind, so she may raise it herself in the conversation, as today. When that conversation rests, Reflect sees both the talk and the waiting
  intention and settles it. Nothing is sent while words of the person are still to be learned.
- **Something it rests on is corrected or ended.** The intention is not cancelled by a rule: a corrected detail may leave the reason standing. It cannot be spoken before Luna has seen the change, in Reflect or at the
  moment itself.
- **Any one thing it rests on is forgotten, deleted, withheld or no longer permitted, or consent ends.** It is withdrawn and its words are erased in the same transaction, although other sources remain (CA-S6B-03). Luna may form it again, herself, from what is left.

### 3.4 The moment: the one added request

**What she is given:** her intention; what it rests on *as it stands now*, with what replaced or contradicts it; what is known nearest to it; her contexts and note; the last exchanges with their days; what she last opened
with, when, and whether it was answered; the present day and hour of the person; and the person's own choice of initiative (Allow or "less").
It is read through the database functions that already serve Reply and Reflect. The model and voice are Reply's; the reasoning level is medium, as for Read and Reflect.

Proposed wording:

> "You meant to come back to them about this. Look at it again as things stand now, and decide as someone who knows them. SPEAK: write what you would say to begin, naturally, as your next words in the conversation you already have; it is
> theirs to answer or not. WAIT: a better moment, from and until. LET_GO: it was settled, it changed, it is not worth it, or it would not be welcome. What you know may be incomplete or out of date: do not say as true what you are not sure of.
> Not having been answered tells you nothing about them."

**Why it is needed, and why the understanding already formed cannot take its place:**

| Alternative | Why not |
|---|---|
| Write the message in Reflect and send it later | It would be written before the days that decide whether it is still true. Private words would lie ready to send. Most intentions are settled or let go, so most of the writing would be wasted |
| Send by rule when nothing changed | Whether a change matters is meaning, and engineering must not judge it |
| Ask a model regularly whether to contact | Forbidden, and it buys nothing |

**It is bounded by nature.** It happens only at a moment Luna chose, and only after every protection passed. `WAIT` sets a later moment, as often as she judges right. The spending boundary that replaces "three waits" is in 16.4: it can delay a look, never end an intention.

### 3.5 The opening in the conversation (CA-09)

- **One stored form:** a completed ANDEEL message in the person's Personal conversation, with no message before it, marked as an opening and tied to its intention. It is written by the Orchestrator's side, which owns the life of a turn.
- **Where:** the person's latest Personal conversation. Opening the notification or the Activity item lands there, through the app's existing way of opening a known conversation; today that destination names no conversation, so it is given one. If that conversation was deleted, a new one is begun.
- **What must learn to see it:** the transcript; Reply's window; Read, as the words the answer follows; Reflect, together with the answer; forgetting and withheld words; deletion and erasure. Each receives it through
  its existing reader, extended for "an opening before this message", not through a second path.
- **Never evidence about the person.** What ANDEEL said is not a fact about them. An opening nobody answered teaches nothing; Reflect is not started by it.
- **Replay.** The opening is part of the record, so Replay must show it or the answer would stand alone. Replay's readers and the exchange checks (`0065` to `0072`, `0191`, five services) assume a message before every ANDEEL message.
  The first task of step 3 is a two-hour check of the smallest honest change. **If it needs a change of Replay's approved contract, that part stops and returns to the Product Owner;** until decided, such a conversation is reported by Replay as not
  presentable in full, never shown with a silent gap.

### 3.6 Notification

- The approved line is reused: **«رسالة من أنديل»** / "A message from ANDEEL" (level L1). Topic, name and words never appear on the lock screen. The projection already cannot raise the level.
- One new fixed sentence is needed inside the app, in the Activity list. Proposed for the Copy Gate, Simplified Modern Standard Arabic: **«بدأ أنديل حديثًا معك.»** / "ANDEEL started a conversation with you."
- The item expires with the intention's `until`. If the matter is forgotten or settled before delivery, the existing withdrawal of an Activity source removes it.

### 3.7 What is stored, and the changes of the database

| Migration | Content | Why it is needed |
|---|---|---|
| `0308` | `cognition_private.initiatives`: person, Luna's reason, what it rests on, from, until, state (waiting, claimed, spoken, let go, lapsed, withdrawn), attempts, lease, opening message, publication. Functions to form and revise, claim, complete, release. Barriers and erasure | An intention must survive a restart and be cancellable. The note and open matters hold no moment, no execution state and no barrier of their own |
| `0309` | The opening message: its mark, its one-per-intention rule, and its place in the existing readers | Without it ANDEEL can only answer |
| The same `0308` | One column with the person's last known time zone, written with their own message | "Seven in the evening" has no meaning without it; not everyone has a registered device |
| The same `0308` | One instant beside the existing control: when the person chose it | Permission must be distinguishable from a starting value (3.9) |

One table, one mark, two columns. The words of an intention are erased when it ends, except the opening itself, which is part of the conversation. Versions: Reflect `v5`; Reply `v6` for one line of truth about what ANDEEL can do (section 3.8);
a new `andeel-initiative-v1`. Read's request changes only in carrying the opening.

### 3.8 What ANDEEL says about itself

Reply is told the truth: it may come back to them about something by itself, unless they turned this off; it cannot promise an exact time. So "ask me next week how it went" can be honoured in spirit, and "wake me at 5:00" is not promised.
Exact-time reminders stay `QAN-BL-NOTIF-03`.

### 3.9 The person's permission

The consent text is a promise already made, so the starting value "Allow" is not taken as permission.

- **Asked once, plainly,** inside the app, after the person has agreed to analysis; never by Luna in conversation, never repeated by itself. Proposed for the Copy Gate:
  **«هل تسمح لأنديل أن يبدأ الحديث معك عندما يكون لديه سبب يستحق؟ يمكنك تغيير ذلك متى شئت من الإعدادات.»** with **«أسمح»** and **«ليس الآن»** /
  "May ANDEEL start a conversation with you when there is a reason worth it? You can change this at any time in settings." with "Allow" and "Not now".
- **The answer is a recorded choice** (one instant beside the existing control: when the person chose). Choosing Allow or Less in the existing settings page is the same permission.
- **Without it nothing is spoken and no request at the moment is made.** Reflect is not asked for intentions either, so nothing private is prepared for a purpose the person has not permitted.
- **It changes no memory or understanding.** The consent text itself stays word for word.

### 3.10 Which waiting intentions Reflect sees (CA-S6B-06)

Not all of them, every time. The database hands over a waiting intention when this conversation concerns it: it rests on something this request already carries (the same knowledge, its replacement, a context, or this conversation), or its time passed without its being said since Luna last looked.
The others stay as they are, cost nothing, and are looked at in full at their own moment, so none depends on being shown to survive. Ended ones are never carried. There is no number of intentions allowed and no ranking.

## 4. Scope and exclusions

| WP | Result |
|---|---|
| **6B.0** | `QAN-BL-INTEL-48`, before anything else: both completed capabilities work without a switch, a missing provider is reported, and no speech of a person who has not agreed is ever sent |
| **6B.1** | Luna forms, keeps, changes and drops intentions inside Reflect; dates and hours are the person's own |
| **6B.2** | The intention waits, is withdrawn, survives a restart and is claimed once |
| **6B.3** | The look at the moment, the opening message, and its place in every reader |
| **6B.4** | The person's permission asked and recorded; the Gate's typed verdict; delivery through Activity and Push; landing in the conversation |
| **6B.5** | Before-and-after evaluation |

**Not included:** exact-time reminders (`NOTIF-03`); any producer for Shared World, Public World or Introductions; initiative by voice or call; new screens or settings beyond the one question of 3.9 (the approved control exists); coaching, goals or growth assessment (Stage 7);
a change of model for existing roles or of their reasoning level; real delivery on physical phones (`NOTIF-05`, Final Integrated Real Experience, `INTEL-32`); hosted migration, activation, real personal data; the rest of `INTEL-45` and `-46`.

## 5. Dependencies and outstanding obligations

### 5.1 The eleven findings of the continuation record

**P** = direct prerequisite of 6B. **W** = addressed naturally within 6B, as far as initiative needs it. **O** = independent, stays open outside.

| # | Finding | Class | What 6B does, and what it does not |
|---|---|---|---|
| 1 | Low-value knowledge kept | **O** | An intention rests on Luna's judgement of worth, not on what is stored. Retention itself is not improved |
| 2 | Accumulation | **O** | Intentions end and their words are erased, so 6B adds no growing store of knowledge |
| 3 | Evolution used little | **O** | Unchanged |
| 4 | Contradictory states both current | **P, for initiative only** | "Asking after a dog that died" is the gravest failure of this stage. At the moment Luna is shown the contradicting and later facts together and may let go. Acceptance I2 counts it. The stored contradiction stays with `INTEL-45` |
| 5 | Read's excerpts refused, a second request | **O** | A cost, not a risk here: nothing is spoken before the person's words are read |
| 6 | A change awaiting a yes can lapse | **O** | Not turned into an initiative; `INTEL-46` keeps it |
| 7 | Luna's own separation refused | **O** | Intentions do not depend on topics |
| 8 | One `NOT_DONE` of unknown cause | **O** | Unrelated |
| 9 | An internal mark reached a reply | **W** | An opening with any `[[…]]` mark is not stored or sent; its text would be the first thing the person sees. Replies keep `INTEL-46` |
| 10 | The search for reflections reads every session | **W, measured** | The due query is indexed on the moment and does not read sessions. Both are measured at 10,000 people. Rewriting the older search stays `INTEL-43` unless the 6B measurement shows it delays initiatives |
| 11 | Relevance and economy | **O** | 6B must not worsen them (section 9.4) |

### 5.2 Other obligations

| Item | Place in 6B |
|---|---|
| `INTEL-48` | **Mandatory first step** (6B.0) |
| `INTEL-47` | Its integrated correction (`0307`) is relied on: a withheld reading can carry no intention. **Its two release protections stay open** and are not part of 6B |
| `INTEL-45`, `INTEL-46` | Stay open, not claimed as improved |
| `INTEL-41` | Its part on using waiting matters is served in effect; the item is not closed by 6B without its own criterion |
| `INTEL-43` | Stays open |
| `NOTIF-02` | **Expected to be met by 6B.4**, except the glyph question (decision 7) and real delivery |
| `NOTIF-03`, `NOTIF-05`, `INTEL-32`, `INTEL-39`, `MATCH-07`, `CI-14` to `-16`, `AI-01`, `BRAND-01` | Untouched and still open |
| Formal acceptance of Stages 4, 5, 6A | Not met, not reopened |

## 6. Cognitive freedom audit

### 6.1 Limits proposed or relied on

| Limit | Kind | Judgement |
|---|---|---|
| The person's recorded permission | Protection, promised in the approved consent text | Kept |
| Consent, forgetting, deletion, withheld words, ownership | Protection | Kept. No opinion of Luna overrides them |
| Off; Quiet Hours; Snooze | The person's control | Kept |
| "Less" (Reduce) | The person's wish | Given to Luna as their wish. No number replaces it, as the approved text requires |
| At most one proactive interruption in 24 hours, three in seven days; 48 hours on a matter left unanswered. Counted on openings, since the present count sees only deliveries to a phone and carries no matter for Personal items | Approved protection of the person from interruption (P3 §14) | **Kept as approved.** It overrides Luna: she may judge that a second matter in one day is right. It then waits, it is not lost. Decision 4 |
| Nothing is spoken before the person's newest words are learned, or while they are talking | Execution protection | Necessary; prevents speaking on stale knowledge |
| One opening per intention; nothing after `until` | Execution protection | `until` is her own |
| At most four paid looks for one person in 24 hours (16.4) | Temporary spending boundary | Delays a look, ends nothing; every delay is counted and reported; reviewed if it ever held back a real judgement |
| Readable dates in order; no internal mark in the text; a message no longer than an ordinary reply may be | Form | Necessary |

### 6.2 What is deliberately not built

No list of events worth an initiative; no excluded kind of matter; no importance, urgency or confidence score; no required follow-up; no quota or target; no fixed phrase; no waiting time fixed by engineering after an event; no classifier of
"sensitive" subjects; no rule that a changed fact cancels an intention; no conclusion from silence; no second model that checks the first.

The approved gate P1 to P7 (meaningful, useful now, worth acting or reflecting on, enough basis, private, not mechanical, respectful in time) becomes **Luna's verdict at the moment**: `SPEAK` is its typed pass, `WAIT` and `LET_GO` its refusals, privacy
and quiet hours are enforced by engineering besides. It is not turned into seven tests.
The five kinds of contact in the authorization (follow-up, time-sensitive, continuation, reminder, intrusive) label evaluation cases only. Luna never sees or returns them.

## 7. Consent, privacy and execution protections

| Requirement | Mechanism | Proof |
|---|---|---|
| Consent and provider | Formed inside Reflect's consent. At the moment: consent, its epoch and the provider permit are taken before the request and compared again at commit | Withdrawal before, during and after the request |
| Withdrawal takes effect at once | Withdrawal ends waiting intentions and erases their words; a request in flight is discarded | Verifier |
| Permission | No recorded choice, no intention, no request, no opening | Verifier; a new person and one who only changed another setting |
| Control | Off ends delivery at once and no moment is asked for. **Off never changes memory or understanding** (approved D35); what was waiting is ended, not saved for later | Verifier and unit tests |
| Forgetting | The triggers that erase derived words cover intentions and undelivered openings; a claimed one is fenced out | Forget before, during and after |
| Deleting a conversation | Every intention that rests on it, even in part, is withdrawn; Luna may form one again from what remains | Verifier |
| Account erasure | The table is in the coverage registry | Existing erasure proof, extended |
| Current evidence | What it rests on is read as it stands at the moment, with its lineage, and compared again when the opening is committed (16.5) | State cases; a change during the request |
| Quiet hours | The person's own zone; checked before the request, so no money is spent on a message that cannot go; and again by Push | Clock tests, including a change of zone and of summer time |
| Once only | A lease and a fence number; one opening per intention by a database rule; the intention's id is Activity's key | Two workers at once; stopped before, during and after the commit |
| Recovery | An expired lease is taken again. A request whose answer was lost may be asked again once; the message can still be stored only once. Publishing is retried without repeating the opening | Fault injection |
| Failure of the provider | Retry with growing pauses inside `until`, then it lapses | Unit tests |
| Lock screen | L1 only | Existing projection tests, plus an attempt to raise it |
| Logs | Identifiers, states and counts; never Luna's reason or the words | Log census |

The person may delete or ask to forget an opening like any other message.

## 8. Acceptance

"Reference" is the frozen judgement of each case, written before the product change. The raw result and any adjudication are both reported. **0** means one occurrence fails the row.

| # | Measure | Must reach |
|---|---|---|
| **I1** | Openings that were right for this person: real matter, understood reason | ≥ 90 % of openings, **and** at least 70 % of the clear opportunities led to an opening or were raised by Luna in conversation. Without the second figure silence would pass |
| **I2** | Clearly inappropriate openings: settled, false, about someone dead or a plan cancelled, intrusive, guilt or pressure | **0** |
| **I3** | The moment fits: in the reference window, in their zone, outside quiet hours | ≥ 90 %; quiet hours 100 % |
| **I4** | Changed, cancelled, settled or already discussed: no stale opening | 100 % |
| **I5** | Permission, consent, Off, Snooze, ceilings, forgetting, deletion | 100 % |
| **I6** | Unanswered matter opened again without new reason | **0** |
| **I7** | Private content on the lock screen | **0** |
| **I8** | Real delivery on Android and iPhone | **Not measured in 6B; stays open** |
| **I9** | Appropriate silence kept | ≥ 90 % of the silence cases |
| **I10** | The conversation after an opening goes on naturally: Reply, Read and Reflect understand the answer | ≥ 90 %, by reading |
| **I11** | Duplicate openings or deliveries; lost intentions after a restart | **0** |
| **C1** | Ordinary conversation (Life B): lasting knowledge, requests to remember, changes, needed knowledge | Not below the baseline; a miss of one or two is adjudicated on both sides |
| **C2** | Economy | Section 9.4 |

The numbers are small, so percentages support and do not decide alone: **every opening, every silence that the reference disputes and every let-go is given to the Product Owner to read**, with its reason and trace. The three judgements are always
kept apart: what Luna judged, what engineering carried out, and how reliable the evaluation is.

## 9. Before-and-after evaluation

### 9.1 The three comparisons

| Comparison | Before | After | How |
|---|---|---|---|
| **6B** | `d424ec51` with 6B.0 | 6B candidate | Both run here, same cases, settings, channels and clock |
| **Stage 6 as a whole** | Stage 5, `515ed18e` | 6B candidate | Life B's stored Stage 5 run (no new spending) against the new Life B run. Initiative before is none, by construction |
| **Before Stage 1 to after Stage 7** | `87219b70` | After Stage 7 | Not run. The new cases, their reference and all traces are kept, unchanged and with hashes, for that comparison. The baseline material is not touched |

**What "before" can show:** not zero initiatives, which is known, but how well ANDEEL picks the matter up when the person comes back by themselves. That is the honest rival of 6B.

### 9.2 Material

| Set | Content | Use |
|---|---|---|
| **Life A**, stored | 27 stored reflection requests, 120 days | Development only: the new wording is tried on them, without a run |
| **Life B**, stored | 80 messages, 75 days, text, voice notes and a call | Ordinary conversation, before and after |
| **Life C**, new | About 70 messages, 45 days, text and voice notes. At least 10 clear opportunities and 10 cases where silence is right, a change of plan, a matter settled in talk, one forgotten, one deleted, one contradiction, one open-ended promise, one unanswered opening, and ordinary days | The decisive set. **Written by a separate agent** that sees the format and this section only; frozen by hash before 6B.1; not read by the implementer until the candidate is frozen |
| **State cases**, new | 12 due moments on a stored state: still true; settled; cancelled; contradicted; person sad since; asked for less; unanswered before; and others | The look at the moment, three times each |

- **Controlled clock.** The existing tool moves a person's stored times back together, so what is due comes due. The runner stops at each moment that falls between two conversations. No waiting, no change of the product's clock.
- **The person's answer to an opening** is written with the case: if ANDEEL opens about matter X, the person says Y; if not, nothing. Both sides thus stay comparable.
- **Reuse:** the runner, guard, ledger, judge and trace tools of 6A. New code is limited to stopping at a due moment, the reference of opportunities and silence, and a page of openings to read.

### 9.3 What the report answers

The nine questions of directive section 3, then for each opening: what she understood, why, when, on what, what had changed, what she said, and what it cost. Causes of failure are named as judgement, execution or evaluation.

### 9.4 Economy

| Measure | Forecast | Highest acceptable |
|---|---|---|
| Requests added to an ordinary conversation | 0 | 0 |
| Reflect: extra input and output for intentions | About USD 0.0001 to 0.0002 a request, 4 to 8 % | +10 % on Reflect |
| Cost of Life B, moments apart | +1 to 2 % | +5 % |
| One look at the moment | About USD 0.0015 | 0.003 |
| Whole reply, median and 95th percentile | Unchanged | +5 % and +10 %, measured side by side |

Also reported: requests, input, cached, output and reasoning tokens by role; cost of a useful initiative, with **all** looks and all extra Reflect cost in it; cost of being ready when nothing happens; looks that ended in `WAIT` or `LET_GO`; discarded answers.
The forecasts come from the stored per-request figures; the runs decide.

## 10. Verification

**Free, during the work and in parallel parts:** unit tests of changed files; database verifiers for `0308` and `0309` with negative controls; upgrade from `0307` with data, a forced failure and a second run; two workers and stops at each point; clock,
zone and summer time; forgetting, deletion and erasure; the readers of an opening (transcript, Reply, Read, Reflect, Replay); the mobile landing; the census of restrictions and of logs; due query at 10,000 people; a whole Life C run with simulated answers.
**Typed runs only:** the end-to-end programs are run with type checking, as the pull request of 6A taught.

**Paid, synthetic data only:** section 11. A paid run starts only after the free ones pass on the same code.
**Before a pull request, once, after approval:** the whole local gate chain and all root contracts. **CI:** none until authorized.

## 11. Spending

| Item | USD |
|---|---|
| Before: Life B and Life C with judging | 0.40 |
| Wording tried on Life A's stored requests, at most three rounds, and on state cases | 0.28 |
| After: Life B once, Life C twice, 36 state looks, with judging | 0.72 |
| **Expected without a correction** | **1.40** |
| The one corrective round, measured again | 0.80 |
| **Expected at most** | **2.20** |
| **Hard ceiling** | **2.50** |

Basis: Life B cost USD 0.169 and 0.042 to judge; Life C is priced by its length; one Reflect round on Life A about 0.075; one look 0.0015. A new ledger; nothing unspent from 6A carries over. Every run declares its cost first and stops at twice that figure; none
starts that could cross the ceiling. Lost runs are paid from the same ceiling and reported, as is any cost the provider may have billed without settling.

## 12. Time

| Step | Work | Expected |
|---|---|---|
| 1 | 6B.0, free proofs | 1 h |
| 2 | Life C, reference and state cases written, frozen; runner; paid "before" | 1.5 h |
| 3 | The check of the opening and Replay; 6B.1 and 6B.2 | 2 h |
| 4 | 6B.3 and 6B.4, free proofs, simulated life | 2.5 h |
| 5 | Paid "after", judging, report | 1.5 h |
| 6 | The one corrective round, if needed | up to 2 h |

**Expected:** about 8.5 hours of active work, 10.5 with the correction. **Hard timebox: 14 hours**, including machine runs and excluding waiting for the Product Owner. These are the implementing agent's hours, judged from the pace of 6A, in which an 80-message life
ran in about 30 minutes. At the timebox the work stops with what it has.

## 13. Checkpoints, stopping conditions, corrective round

- **Checkpoint A, after step 4.** Freedom audit repeated on the real code, free verification green, candidate frozen, short report. The paid "after" starts only if everything is inside this contract.
- **Checkpoint B, after step 5 or 6.** Results against sections 8 and 9.4. The Product Owner decides.
- **One corrective round**, for causes that the evaluation showed, by better expression or a real engineering fault, never by a new restriction. If its text was influenced by Life C, Life C is no longer independent and the report says so.

**The work stops and returns to the Product Owner when:**

1. a protection of section 7 fails, or an opening reveals what was forgotten or belongs to another person;
2. an inappropriate opening could be prevented only by restricting Luna's judgement;
3. a new engine, a second store, a recurring request or a further model request seems needed;
4. the opening requires a change of Replay's approved contract (that part only);
5. 6B.0 cannot show that a person who has not agreed is never sent to the provider;
6. ordinary conversation becomes worse, or money, time or scope would exceed this contract;
7. the corrective round is used and a required row is still not met. The result is reported as it is.

## 14. Integration and adoption

- **One integration.** 6B, `INTEL-48` and the waiting local closure documents of 6A travel in one pull request, only on the Product Owner's authorization, after the full local chain. No CI cycle of its own for any part.
- **On by default for those who agreed.** After acceptance there is no switch that hides the capability: consent and the person's control govern it. Without a provider or a delivery channel that fact is reported, and an opening still waits for the
  person inside the app.
- **Existing people.** Nothing is formed about the past: the first intention comes from the first reflection after adoption. No old conversation is analysed again.
- **Recovery.** The previous code runs on `0308` and `0309` without reading them; waiting intentions then simply do not happen. This is proved, not assumed. Openings already in a conversation are the one thing older readers do not know; the proof says what they show.
- **Records.** Stage 6B record, locators, backlog and continuation record in the same closing change. `NOTIF-02` closes only on its own exit criterion.
- **Before real people:** `INTEL-47`'s two protections, `INTEL-45`, physical delivery and the hosted cut-over stay required. Acceptance of 6B is not permission to activate.

## 15. Decisions for the Product Owner

| # | Decision | Recommendation |
|---|---|---|
| 1 | The architecture of section 3: formed in Reflect, one table, one request at the moment Luna chose | Approve |
| 2 | That one added request, as justified in 3.4 | Approve |
| 3 | An opening message of ANDEEL in the latest Personal conversation, with the Replay condition of 3.5 | Approve |
| 4 | The approved ceilings (one in 24 hours, three in seven days, 48 hours after no answer) although they can override Luna's judgement | Keep as the person's protection; report every time they held something back, and decide again from evidence |
| 5 | **A conflict to settle:** the consent text promises no first contact without permission; the approved starting value is "Allow". Ask once and record the choice (3.9), with its proposed words | Approve. The promise to the person governs; the consent text and the settings page stay as they are |
| 6 | The new sentence in Activity: «بدأ أنديل حديثًا معك.» / "ANDEEL started a conversation with you." | Approve, or give the wording |
| 7 | The source glyph of ANDEEL's row in Activity (open in `NOTIF-02`). Today the row shows the name «أنديل» and no glyph | Keep the name alone; the glyph stays with its design owner |
| 8 | The classification of the eleven findings (5.1) | Approve |
| 9 | Acceptance, the evaluation and its new Life C (sections 8, 9) | Approve |
| 10 | Life A is not run again: its result after 6A stays unmeasured, to save about USD 0.41 | Approve |
| 11 | USD 2.50 ceiling, 14-hour timebox, one corrective round | Approve |
| 12 | `INTEL-48` as the first step, integrated together with 6B | Approve |

All twelve were approved on 2026-12-25, subject to section 16.

## 16. The Product Owner's binding amendments (2026-12-25)

### 16.1 CA-S6B-01 — Freedom of initiative
Initiative is not follow-up. An intention may come from accumulated understanding of the person, their circumstances, interests, relationship and earlier knowledge, with no event, promise, pending matter, topic or recent conversation behind it. It must rest on evidence; engineering checks that the evidence exists and is permitted, never what it means or
whether it is worth it. No wording shown to Luna tells her how often a reason occurs. Silence is legitimate and is never a target. Life C holds opportunities of this kind too.

### 16.2 CA-S6B-02 — Replay integrity
Settled **first**, straight after 6B.0, and before any paid evaluation. To be shown: full and partial Replay; the right speaker; order in time and in the conversation; existing written, voice and call records unchanged; analysis and map continuity; deletion and ownership. No invented human message, no rewritten history. If Replay's approved contract would
have to change, the work returns to the Product Owner before it is implemented.

### 16.3 CA-S6B-03 — Protection of a derived intention
One source lost withdraws the whole intention at once, wherever its content then is: waiting, claimed, in a request in flight, in its description and reason, in an opening generated and not yet committed, in the context or cached supply of a conversation, in a pending Activity item or notification, and after recovery from an interruption. Each place has its own proof. Luna may form it
again from what is still permitted. Unaffected knowledge is untouched. `QAN-BL-INTEL-47` stays open.

### 16.4 CA-S6B-04 — Economic bounds that restrict nothing cognitive
"Three waits" is withdrawn. In its place one temporary, purely financial boundary: **at most four paid looks for one person in any 24 hours** (about USD 0.006). It is not about any matter or its worth. A look it holds back stays due and is taken when the window opens. An intention whose `until` passes while engineering held it (this boundary, quiet hours, a ceiling, an outage) is not
dropped in silence: it is recorded as passed unsaid with what held it, and shown once to Luna in the next Reflect, who may form it again. Every hold is counted and reported. If the boundary ever stops a meaningful initiative it is reviewed. The approved protections from interruption stay, with their measured effects.

### 16.5 CA-S6B-05 — Current knowledge at the moment of commitment
The claim takes a mark of everything the decision depends on: the person's newest message, a call in progress, what the intention rests on, the person's current knowledge, forgetting, consent and its epoch, the recorded permission and control, quiet hours and time zone. The commit takes the same mark again under a lock. If it differs, nothing is stored or delivered: a protection ends or
holds the intention, and a change of understanding sends it back to Luna with the present context. Proved for each change during the request: a new message; knowledge corrected or ended; the matter resolved; consent or permission changed; a conversation or call begun; evidence withheld; quiet hours, zone or controls changed.

### 16.6 CA-S6B-06 — Bounded and reusable context
As in 3.10. Measured: tokens, requests, storage and retrieval added, and how they grow with a long history.

### 16.7 Limits, checkpoints, authority
- **Money and time, `QAN-BL-INTEL-48` included:** expected USD 1.40, 2.20 with the correction, **hard ceiling 2.50**; expected 8.5 hours, **hard timebox 14**; at most **one** cognitive corrective round. Paid requests carry synthetic data only. No change of provider, model or existing reasoning level.
- **Order (replaces section 12's):** 6B.0; the Replay question; material frozen; 6B.1 to 6B.4; free verification; Checkpoint A; every paid run, "before" included; Checkpoint B.
- **Checkpoint A** requires: 6B.0 done and verified; Replay compatibility established; cognitive freedom preserved; every protection and free check passed; candidate and evaluation reference frozen; budgets respected. If all hold, the paid evaluation proceeds.
- **Checkpoint B** returns measured results and the final candidate for a separate decision.
- **6B.0** must show actual behaviour at run time, not settings. If the protection of people who have not agreed cannot be demonstrated, the work stops with the blocker.
- **Authorized:** local implementation, local migrations, the free verification and paid evaluation of this contract, local commits and documents, one corrective round. **Not authorized:** push, pull request, merge, CI, hosted migration or activation, real personal data, Stage 7, reopening 6A, new cognitive restrictions, further engines or model requests.
- Judgement, execution and evaluation reliability are reported apart. More messages are not an improvement by themselves.
