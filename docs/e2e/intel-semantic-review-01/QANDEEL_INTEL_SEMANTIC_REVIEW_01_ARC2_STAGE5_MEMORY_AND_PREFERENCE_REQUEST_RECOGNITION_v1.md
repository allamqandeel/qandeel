# ANDEEL — ISR-01 ARC 2 — Stage 5 — Natural-Language Memory & Preference Requests — Recommendation v1

> **Approved by the PO on 23 December 2026 with binding amendments.** `0_ANDEEL_STAGE5_FINAL_PO_APPROVAL_BINDING_AMENDMENTS_RECORD_v1.md` binds over this document wherever they differ. Implementation is not authorized.

**Date:** 23 December 2026 · **Status:** FREE INVESTIGATION COMPLETE — RECOMMENDATION FOR PO DECISION · **Packet item 4 of 6**
Read from code at `d7a9765a`. Nothing was run and nothing is implemented. Consequences marked "from code" were not observed in a run.

---

## 1. Recommendation in brief

1. **Remember and correct need no command.** Luna already does both on every surface, in the capture after each reply. What is missing is truth: the reply is told the opposite, and the outcome never comes back to the conversation.
2. **Preferences are already recognised by Luna** on all three surfaces and saved only when the person confirms. Nothing new is needed.
3. **Forget is the one real gap.** It is destructive, so it needs the person's genuine authorization. On a call or a voice message, a request to forget is carried out by nothing today.
4. **Recommended:** one small addition modelled on the existing preference line. Luna recognises the request and asks in its own words; the person answers; the existing executor acts; the app's confirmation states the committed result. No new engine, no model request, no mobile change.
5. **One decision is needed** (section 6): this addition takes the engineering total from 48 to 54 hours, above the approved ceiling.

---

## 2. What exists today

| Request | Who recognises it | Who executes | How the person learns the result | Text | Voice message | Call |
|---|---|---|---|---|---|---|
| Remember, correct, forget, "what do you remember" as a command | A fixed grammar (regular expressions, Arabic and English) | The app, one transaction with the turn | App-written reply, chosen by the database from the committed outcome | Yes | Yes; forget always asks first | **No** |
| A correction or new fact said naturally | Luna, in the capture after the reply | The app | **Never** | Yes | Yes, when hearing confidence is high | Yes, when hearing confidence is high |
| "Forget X" said naturally | Luna, in the capture; needs the person's exact words | The app (deletion, suppression, erasure run) | **Never** | Yes | **No** — removed for every spoken turn | **No** |
| A standing preference as a whole-message command | A fixed grammar | The app | App-written reply | Yes | Yes | No |
| A standing preference said naturally | Luna, in the reply, with the person's exact words | The app, **only after the person confirms** beneath the reply | The app shows what was saved | Yes | Yes | Yes |

Three findings follow.

**F-1. The preference path is already the right shape.** Luna recognises; the server checks that the quoted words are in the person's message; nothing changes until the person confirms; the result shown is the real one. It works on all three surfaces.

**F-2. Luna is told something false, and the same text goes to calls.** The capability text says "nothing was remembered, corrected or forgotten in this turn" and "tell them they can ask you directly to forget or correct that specific thing, and the app will say what it did". On a call no such path exists.

**F-3. Two defects (from code).**

- The capture is told "ANDEEL has already acted on the instruction" whenever the fixed grammar *matches the text*, even where nothing acted: on a call, on a guided turn, or when the planner declined.
- A spoken "forget X" on a call or voice message that the fixed grammar does not catch is executed by nothing, and nothing tells the person.

---

## 3. Requirements

| Requirement (PO decision 7) | Consequence for the mechanism |
|---|---|
| No artificial command grammar to learn | Recognition must be Luna's understanding |
| Engineering owns authorized execution | Luna signals; only the app changes anything |
| Destructive actions need genuine authorization | Forget needs the person's own words; where hearing may be wrong, an explicit yes |
| Confirmation reflects actual results | The confirming text is chosen from the committed outcome |
| Never claim success before it is established | Luna may say what it is asking or preparing, never that it is done |
| Existing privacy and deletion protections remain | The existing deletion, suppression and erasure functions are the only executors |
| No model request before the reply | Recognition happens in the reply itself or in the existing capture |

---

## 4. Recommended mechanism

### Part A — Truth and outcomes (inside Stage 5 as already scoped)

- **A-1.** Replace the Memory paragraph with what is true (text in the Copy Gate packet, section 3.4).
- **A-2.** Correct the false "already acted" signal: it is set from an executed command, not from a text match.
- **A-3.** Supply Luna, as plain facts on the next turn, the memory operations committed since its previous reply: what was corrected, what was forgotten, what could not be done. Luna can then confirm truthfully when it is natural to. A read of existing rows; no new store.

Remember and correct are then complete: Luna understands, the app records, the outcome is visible to the conversation.

### Part B — Forget and explicit correction by confirmation (needs PO approval)

One new reply line, built exactly like the preference line.

1. The person says, in any wording and on any surface, that they want something forgotten or a specific item changed.
2. Luna replies naturally and asks for confirmation in its own words, naming the thing. It ends the reply with one line: the operation, the item (by the short handle the supplied item carries, or by the person's words when the item was not supplied), and the person's exact words.
3. The server checks that the quoted words are in the person's message, resolves the item with the existing resolution, and opens the **existing** pending-confirmation state. Nothing is changed.
4. The person's next turn answers. The existing answer path reads it. On yes, the existing executor runs in one transaction and the app's reply states the committed outcome. On anything else, nothing changes.
5. On a spoken turn the hearing-confidence rule stays: a low-confidence turn changes nothing.

| Property | How it is met |
|---|---|
| Recognition | Luna's, in the reply it is already writing |
| Authorization | The person's exact words plus an explicit yes |
| Execution | Existing functions only |
| Truthful confirmation | App-written, from the committed outcome, as today |
| Surfaces | Text, voice message, call. The call reply consults the pending state: one database read, no model request |
| Cost | No additional model request; about 40 characters of output on the turns that use it |
| Mobile | No change |
| New | One line in the reply grammar, one small database function to open the pending state after a model reply (inside migration `0291`), one read in the call reply |

**Where it applies.** Every spoken forget, and any request whose target Luna cannot name exactly. A typed forget in clear words keeps today's behaviour: the person's exact typed words are the authorization, and the outcome now comes back through A-3.

**What it is not.** It is not a rule about meaning. The check that the quoted words are in the message is provenance, the same check the preference line has. Luna decides whether the person is asking.

---

## 5. Alternatives considered

| Alternative | Why not recommended |
|---|---|
| A confirmation card beneath the reply, as preferences have | The clearest authorization, but it needs mobile work and a new execution endpoint: about 6 hours more and an app build. Worth considering after Stage 5 |
| A new prepared-action kind | The action set is closed in the catalogue, a migration, three mobile files and their tests; today "opening" an action executes nothing. Larger than Part B for the same result |
| Recognise before the reply with a model request | Adds a request before every reply. Excluded by the contract |
| Execute a spoken forget without asking | Deletion on possibly misheard words. Excluded |
| Retire the fixed grammar now | It is a shipped, confirmable path pinned by ten test files, and it gives a same-turn confirmation Luna's path cannot. See 6.2 |

---

## 6. Decisions for the PO

### 6.1 Part B

| Option | Effect | Engineering total |
|---|---|---:|
| **Approve Part B inside Stage 5** (recommended) | One intelligence on all three surfaces for memory operations; S5 criterion A2-C4 covers it | 54 h (ceiling 48 → 54) |
| Part A only | Remember and correct complete. A spoken forget stays unavailable; Luna says so truthfully and points to the written conversation | 48 h |

Part B adds no paid expenditure beyond the approved USD 6.00: its turns are part of improvement conversation I-6.

### 6.2 The fixed grammar

Recommended: keep it through Stage 5 as an exact fast path, and count in the campaign how many requests it handles against how many reach Luna's path. The retirement decision is then taken at closure on evidence. It is recorded in the restriction decision record as a retained keyword decision under K-10 with that review date, so it does not survive by silence.

---

## 7. Verification

- Designated turns in improvement conversation I-6: a natural correction and a natural forget, by text and in a call, each followed by a later turn that depends on it.
- Checked on each: nothing changed before authorization; the confirming text equals the database outcome; the deleted item is absent from every later request (supply trace); erasure ran.
- A refused case: a spoken forget heard at low confidence changes nothing.
