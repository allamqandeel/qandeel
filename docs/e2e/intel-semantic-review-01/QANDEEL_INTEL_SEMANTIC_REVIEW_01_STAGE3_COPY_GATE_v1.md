# ANDEEL — INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 — Copy Gate v1

**Status: PROVISIONAL — FOR PRODUCT OWNER REVIEW** (D-S3-6). None of the new rows is approved in either language. The
final wording needs the Product Owner's approval.

**Scope.** Every user-facing string of Stage 3:
- the person's corrections of their topics and the quiet notes (contract §2.5, WP3.2, lane B);
- the World correction controls: split and move chosen from a topic's parts, and the stale answer (contract §7
  amendment 4, lane D);
- natural separation (contract §7 amendment 4, lane B2): the confirmation and clarification examples, rows 24–26.

The F-1, F-2 and F-3 corrections (contract §7 amendments 6–9: the lineage fence, the stewardship world read, the
consideration memory, GROUNDING_REVIEW and the creation-time duplicate guard) add no person-facing string. They are internal
and show the person nothing, so this gate's rows are unchanged (checked 2026-12-21).

The words are shown only behind the server flag `ANDEEL_KNOWLEDGE_CORRECTIONS`, which is off by default (D-S3-5). No
person sees a provisional word before this gate closes.

**Source of truth in code:** `apps/mobile/src/conversation/knowledge-corrections-copy.ts` (`KNOWLEDGE_CORRECTIONS_COPY_GATE`;
the amendment 4 rows are also listed in its `newInAmendment4`). Arabic is authoritative and written first. When a row is
approved, mark it in the code's gate lists (`arabicApproved` / `englishApproved`) and in this document in the same change.

## Approved principles (recorded 2026-12-20, amendment 4)

1. **Undo only where it is genuinely reversible.** "You can undo this" appears only for an operation that can be
   reinstated: not a topic (RETIRE) and same as another topic (MERGE). Split and move cannot be reinstated, so they
   promise no undo.
2. **A stale answer has its own natural message.** When the topic changed since it was shown (`REVISION_BASIS_STALE`),
   the person sees a distinct sentence, never the generic "not now". The topic and its parts are then shown again.
3. **Concise, natural Egyptian Arabic.**
4. **No technical terms** (no "unit", "revision", "basis", "merge" and so on in the words shown).
5. **No unnecessary notifications.** A success says nothing: the topics simply change on the screen.

These principles settle the two questions the first draft of this gate asked (whether to keep the undo promise, and
whether a stale topic needs its own sentence). Rows 1–15 below are revised to Egyptian Arabic by principle 3. Their
first proposals are kept in the last column for traceability.

## Rows

**Legend:**
- **Undo** — whether the row promises or offers an undo, and whether the operation can be reinstated.
- **NEW (am. 4)** — added in amendment 4.
- `{topic}` / `{other}` — a topic's present name, or `unnamedTopic`.

### The person's corrections and the quiet notes (lane B; Arabic revised by principle 3)

| # | Key | Where shown | Arabic (proposed) | English (proposed) | Undo | First Arabic proposal |
|---|---|---|---|---|---|---|
| 1 | `notATopic` | Topic PEEK act | ده مش موضوع | Not a topic | — (the act; reversible) | ليس موضوعًا |
| 2 | `notATopicConfirm` | Its confirmation in place | مش هيظهر تاني كموضوع من مواضيعك. تقدر تتراجع. | This will no longer show as one of your topics. You can undo this. | Promises undo: **reversible** (REINSTATE; the rail offers it, row 14) | لن يظهر هذا بعد الآن كموضوع من مواضيعك. يمكنك التراجع. |
| 3 | `sameAs` | Topic PEEK act | هو نفس موضوع تاني | Same as another topic | — (the act; reversible) | نفس موضوع آخر |
| 4 | `sameAsChoose` | Above the person's other topics | أنهي موضوع؟ | Which topic? | — | أيّ موضوع؟ |
| 5 | `sameAsConfirm(other)` | Merge confirmation | الموضوع ده و«{other}» هيبقوا موضوع واحد. تقدر تتراجع. | This topic and “{other}” will become one topic. You can undo this. | Promises undo: **reversible** (REINSTATE of the merge). See the note below the tables. | سيصبح هذا الموضوع و«{other}» موضوعًا واحدًا. يمكنك التراجع. |
| 6 | `confirm` | The confirming act of a correction | تأكيد | Confirm | — | (unchanged) |
| 7 | `undo` | Undo (reinstate) | تراجع | Undo | The undo control itself | (unchanged) |
| 8 | `notNow` | The server answered and nothing changed (not active, refused, not now) | مش هينفع دلوقتي. | That can't be done right now. | — | لا يمكن ذلك الآن. |
| 9 | `noteMerged(topic, other)` | Quiet note: ANDEEL merged | أنديل جمع «{topic}» مع «{other}». | ANDEEL put “{topic}” together with “{other}”. | Offers undo: **reversible** | جمع أنديل «{topic}» مع «{other}». |
| 10 | `noteSplit(topic, other)` | Quiet note: ANDEEL split | أنديل فصل «{topic}» عن «{other}». | ANDEEL separated “{topic}” from “{other}”. | No undo: **not reinstatable** | فصل أنديل «{topic}» عن «{other}». |
| 11 | `noteRetired(topic)` | Quiet note: ANDEEL retired | أنديل مبقاش بيعتبر «{topic}» موضوع. | ANDEEL no longer treats “{topic}” as a topic. | Offers undo: **reversible** | لم يعد أنديل يعدّ «{topic}» موضوعًا. |
| 12 | `noteReinstated(topic)` | Quiet note: ANDEEL reinstated | أنديل رجّع «{topic}» موضوع تاني. | ANDEEL brought back “{topic}” as a topic. | No undo | أعاد أنديل «{topic}» موضوعًا. |
| 13 | `noteSeen` | Acknowledge a note | تم | OK | — | (unchanged) |
| 14 | `removedByYou(topic)` | «All my topics» rail: the person's own removal, with its undo | شيلت «{topic}» من مواضيعك. | You removed “{topic}” from your topics. | Offers undo: **reversible** | أزلت «{topic}» من مواضيعك. |
| 15 | `unnamedTopic` | A topic with no name now | موضوع بلا اسم | an unnamed topic | — | (unchanged; the Arabic equals the approved COSMOS E-2 `topicUnnamed`) |

### World correction controls (lane D) — NEW (am. 4)

| # | Key | Where shown | Arabic (proposed) | English (proposed) | Undo |
|---|---|---|---|---|---|
| 16 | `split` **NEW (am. 4)** | Topic PEEK act: keep some parts apart as a topic of their own | افصل جزء | Separate a part | — (the act; **not reinstatable**) |
| 17 | `move` **NEW (am. 4)** | Topic PEEK act: take some parts to another topic (shown only when the person has another topic) | انقل جزء | Move a part | — (the act; **not reinstatable**) |
| 18 | `chooseParts` **NEW (am. 4)** | Above the topic's parts (the person's own words in it), chosen one or more | اختار الأجزاء | Choose the parts | — |
| 19 | `splitName` **NEW (am. 4)** | The split's optional name field (label and placeholder). Left empty, the topic is established unnamed and ANDEEL names it later | اسم للموضوع الجديد (مش لازم) | A name for the new topic (optional) | — |
| 20 | `splitConfirm` **NEW (am. 4)** | Split confirmation, once parts are chosen (at least one stays behind) | الأجزاء اللي اخترتها هتبقى موضوع لوحدها. | The parts you chose will become a topic of their own. | **No undo promised** (not reinstatable) |
| 21 | `moveChoose` **NEW (am. 4)** | Above the person's other topics, in a move | تروح لأنهي موضوع؟ | Which topic do they go to? | — |
| 22 | `moveConfirm(other)` **NEW (am. 4)** | Move confirmation, once parts and a topic are chosen | الأجزاء اللي اخترتها هتتنقل لـ«{other}». | The parts you chose will move to “{other}”. | **No undo promised** (not reinstatable) |
| 23 | `stale` **NEW (am. 4)** | Any correction whose topic changed since it was shown (`REVISION_BASIS_STALE`). Nothing changed, and the topic and its parts are shown again | الموضوع ده اتغيّر من شوية. بص عليه تاني. | This topic just changed. Take another look. | — |

Not words: a chosen part or topic is marked with "✓" before its label, and its accessibility state is `selected`. A part
whose text was excerpted ends with "…".

### Reused rows (already approved; read from their own modules, never copied)

| Key | Where shown | Arabic | English | Approved in |
|---|---|---|---|---|
| `cancel` | Every correction, before it is sent | إلغاء | Cancel | COSMOS E-2 Slice B (S4-01 wording), `conversationCatalogCopy().cancel` |
| `failed` | Not known to have happened; also, the parts could not be read | تعذّر ذلك الآن. | That didn't work right now. | S4-01 Product Copy Gate, `sharedCopy().actionUnavailable` |
| `tryAgain` | Sends the SAME command again; reads the parts again | إعادة المحاولة | Try again | VI-01 T03 (frozen), `conversationCatalogCopy().tryAgain` |

**Note for the Product Owner (row 5, not a new question):** a merge can be reinstated in the ledger. Today, though, the
«all my topics» rail offers an on-screen undo only for the person's own "not a topic" (row 14) and for ANDEEL's merges and
retirements (rows 9 and 11). It offers none for the person's own merge. Two ways to keep principle 1 honest: keep row 5's
promise and give the person's merge its undo in the rail, or drop "تقدر تتراجع" from row 5. This lane did not change it;
it is out of the World correction controls' scope.

## Natural separation strings (lane B2)

These are lane B2's fixed examples, added by the integration owner. They are not shown as fixed text: they are the "For
example (wording provisional)" line the reply model receives under `CONFIRM_CORRECTION` (`apps/api/src/reply-intents/confirm-correction.ts`,
`SEPARATION_QUESTION_COPY_PROVISIONAL`). The model writes its own question in the person's language and dialect. A split is
not reinstatable, so none of them promises an undo. `{source}` is the present topic's name and `{new}` the name ANDEEL proposed.
Without a name the fallbacks are «الموضوع ده» / "that topic". None asks the person to name anything (PO, GAP-B1).

| # | Key | When | Arabic (proposed) | English (proposed) | Undo |
|---|---|---|---|---|---|
| 24 | `SEPARATE_CONFIRM_BOTH` **NEW (am. 4)** | The other matter's parts and a grounded name are clear: a bare "yes" completes it | يعني «{new}» حاجة لوحدها، مش جزء من «{source}»؟ | So "{new}" is its own thing, not part of "{source}"? | No undo promise (not reinstatable) |
| 25 | `SEPARATE_CONFIRM_UNNAMED` **NEW (am. 4)** | The parts are clear and no name is supported: a bare "yes" completes it, and the topic is established unnamed | يعني الكلام ده حاجة لوحدها، مش جزء من «{source}»؟ | So that's its own thing, not part of "{source}"? | No undo promise |
| 26 | `SEPARATE_CLARIFY` **NEW (am. 4)** | Which part is meant is unclear: one short clarification, then declined if it is still unclear | أنهي حتة بالظبط اللي عايزها لوحدها، بعيد عن «{source}»؟ | Which part do you want kept on its own, apart from "{source}"? | — |

## Not copy (for information)

- **Reply intent `CONFIRM_CORRECTION`** (contract §2.6 item 4): the reply model gets guidance that asks for one short,
  natural confirmation question. It is written in the person's own language and dialect. The model writes it; there is no
  fixed sentence to approve. The guidance is in `apps/api/src/reply-intents/confirm-correction.ts`.
- **The parts shown in split and move** are the person's own words in that topic. Each is the existing text of one of their
  messages, as that conversation and its Replay already show it, excerpted to 120 characters (0282 section 13). They are
  content, not copy.
