# ANDEEL — INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 — Copy Gate v1

**Status: APPROVED WITH AMENDMENTS** (D-S3-6; the Product Owner's "Stage 3 Final PO Acceptance & ARC 1 Closure Directive",
2026-12-21, §2). All 26 rows of Copy Gate v2 are approved in both languages, with four Arabic replacements:

| Row | Approved Arabic |
|---|---|
| 3 | هذا الموضوع مكرر |
| 9 | دمج أنديل «{topic}» مع «{other}». |
| 21 | إلى أي موضوع تريد نقل الأجزاء؟ |
| 23 | تغير هذا الموضوع للتو. راجعه مرة أخرى. |

- Rows 24–26 are conversational **examples**: the model stays free to express their meaning naturally in the person's
  language and dialect.
- Policy: fixed product UI in Simplified MSA; natural conversation adapts to the person; no promise of undo where undo
  is unavailable.
- Historical copy, consent versions and hashes are unchanged.
- Applied in `knowledge-corrections-copy.ts` and `confirm-correction.ts`. The strings stay behind the server flag
  `ANDEEL_KNOWLEDGE_CORRECTIONS` (off by default); no hosted activation is authorized.
- The earlier rows and proposals below are kept as history.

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
   promise no undo. (2026-12-21: the person's own merge has no on-screen undo, so row 5 promises none either.)
2. **A stale answer has its own natural message.** When the topic changed since it was shown (`REVISION_BASIS_STALE`),
   the person sees a distinct sentence, never the generic "not now". The topic and its parts are then shown again.
3. **Concise, natural, accessible Simplified Modern Standard Arabic (العربية الفصحى المبسطة) for fixed UI strings,
   controls, confirmations and notifications.** (Revised by the Product Owner's decision of 2026-12-21; it was "Concise,
   natural Egyptian Arabic". Natural conversational dialect elsewhere — what ANDEEL says in conversation — is unchanged.)
4. **No technical terms** (no "unit", "revision", "basis", "merge" and so on in the words shown).
5. **No unnecessary notifications.** A success says nothing: the topics simply change on the screen.

These principles settle the two questions the first draft of this gate asked (whether to keep the undo promise, and
whether a stale topic needs its own sentence).

**Product Owner decision, 2026-12-21 (binding).** The Egyptian colloquial wording of rows 1–26 is **rejected**. Every
proposed Arabic row below is rewritten in Simplified Modern Standard Arabic by principle 3, with its meaning, its
placeholders and its reversibility unchanged. Row 5 no longer promises an undo, in Arabic or English: the person's own
merge has no on-screen undo control (see the note below the tables), and no UI feature is added. The reused approved rows
are unchanged. **Nothing is approved:** every row stays PROVISIONAL. The earlier wordings are kept as history: the first
proposals (rows 1–15) and the superseded Egyptian proposals (rows 1–26) are in the last columns.

## Rows

**Legend:**
- **Undo** — whether the row promises or offers an undo, and whether the operation can be reinstated.
- **NEW (am. 4)** — added in amendment 4.
- `{topic}` / `{other}` — a topic's present name, or `unnamedTopic`.

### The person's corrections and the quiet notes (lane B; Arabic revised by principle 3, Simplified MSA)

| # | Key | Where shown | Arabic (proposed, Simplified MSA) | English (proposed) | Undo | First Arabic proposal | Superseded Egyptian proposal (rejected 2026-12-21) |
|---|---|---|---|---|---|---|---|
| 1 | `notATopic` | Topic PEEK act | هذا ليس موضوعًا | Not a topic | — (the act; reversible) | ليس موضوعًا | ده مش موضوع |
| 2 | `notATopicConfirm` | Its confirmation in place | لن يظهر هذا بعد الآن ضمن موضوعاتك. يمكنك التراجع. | This will no longer show as one of your topics. You can undo this. | Promises undo: **reversible** (REINSTATE; the rail offers it, row 14) | لن يظهر هذا بعد الآن كموضوع من مواضيعك. يمكنك التراجع. | مش هيظهر تاني كموضوع من مواضيعك. تقدر تتراجع. |
| 3 | `sameAs` | Topic PEEK act | هذا نفس موضوع آخر | Same as another topic | — (the act; reinstatable in the ledger) | نفس موضوع آخر | هو نفس موضوع تاني |
| 4 | `sameAsChoose` | Above the person's other topics | أي موضوع؟ | Which topic? | — | أيّ موضوع؟ | أنهي موضوع؟ |
| 5 | `sameAsConfirm(other)` | Merge confirmation | سيصبح هذا الموضوع و«{other}» موضوعًا واحدًا. | This topic and “{other}” will become one topic. | **No undo promised** (PO 2026-12-21): the person's own merge has no on-screen undo. See the note below the tables. | سيصبح هذا الموضوع و«{other}» موضوعًا واحدًا. يمكنك التراجع. | الموضوع ده و«{other}» هيبقوا موضوع واحد. تقدر تتراجع. (English was: "… will become one topic. You can undo this.") |
| 6 | `confirm` | The confirming act of a correction | تأكيد | Confirm | — | (unchanged) | (unchanged) |
| 7 | `undo` | Undo (reinstate) | تراجع | Undo | The undo control itself | (unchanged) | (unchanged) |
| 8 | `notNow` | The server answered and nothing changed (not active, refused, not now) | لا يمكن فعل ذلك الآن. | That can't be done right now. | — | لا يمكن ذلك الآن. | مش هينفع دلوقتي. |
| 9 | `noteMerged(topic, other)` | Quiet note: ANDEEL merged | جمع أنديل «{topic}» مع «{other}». | ANDEEL put “{topic}” together with “{other}”. | Offers undo: **reversible** | جمع أنديل «{topic}» مع «{other}». | أنديل جمع «{topic}» مع «{other}». |
| 10 | `noteSplit(topic, other)` | Quiet note: ANDEEL split | فصل أنديل «{topic}» عن «{other}». | ANDEEL separated “{topic}” from “{other}”. | No undo: **not reinstatable** | فصل أنديل «{topic}» عن «{other}». | أنديل فصل «{topic}» عن «{other}». |
| 11 | `noteRetired(topic)` | Quiet note: ANDEEL retired | لم يعد أنديل يعتبر «{topic}» موضوعًا. | ANDEEL no longer treats “{topic}” as a topic. | Offers undo: **reversible** | لم يعد أنديل يعدّ «{topic}» موضوعًا. | أنديل مبقاش بيعتبر «{topic}» موضوع. |
| 12 | `noteReinstated(topic)` | Quiet note: ANDEEL reinstated | أعاد أنديل «{topic}» إلى موضوعاتك. | ANDEEL brought back “{topic}” as a topic. | No undo | أعاد أنديل «{topic}» موضوعًا. | أنديل رجّع «{topic}» موضوع تاني. |
| 13 | `noteSeen` | Acknowledge a note | تم | OK | — | (unchanged) | (unchanged) |
| 14 | `removedByYou(topic)` | «All my topics» rail: the person's own removal, with its undo | أزلت «{topic}» من موضوعاتك. | You removed “{topic}” from your topics. | Offers undo: **reversible** | أزلت «{topic}» من مواضيعك. | شيلت «{topic}» من مواضيعك. |
| 15 | `unnamedTopic` | A topic with no name now | موضوع بلا اسم | an unnamed topic | — | (unchanged; the Arabic equals the approved COSMOS E-2 `topicUnnamed`) | (unchanged) |

### World correction controls (lane D) — NEW (am. 4)

| # | Key | Where shown | Arabic (proposed, Simplified MSA) | English (proposed) | Undo | Superseded Egyptian proposal (rejected 2026-12-21) |
|---|---|---|---|---|---|---|
| 16 | `split` **NEW (am. 4)** | Topic PEEK act: keep some parts apart as a topic of their own | فصل جزء | Separate a part | — (the act; **not reinstatable**) | افصل جزء |
| 17 | `move` **NEW (am. 4)** | Topic PEEK act: take some parts to another topic (shown only when the person has another topic) | نقل جزء | Move a part | — (the act; **not reinstatable**) | انقل جزء |
| 18 | `chooseParts` **NEW (am. 4)** | Above the topic's parts (the person's own words in it), chosen one or more | اختر الأجزاء | Choose the parts | — | اختار الأجزاء |
| 19 | `splitName` **NEW (am. 4)** | The split's optional name field (label and placeholder). Left empty, the topic is established unnamed and ANDEEL names it later | اسم الموضوع الجديد (اختياري) | A name for the new topic (optional) | — | اسم للموضوع الجديد (مش لازم) |
| 20 | `splitConfirm` **NEW (am. 4)** | Split confirmation, once parts are chosen (at least one stays behind) | ستصبح الأجزاء التي اخترتها موضوعًا مستقلًا. | The parts you chose will become a topic of their own. | **No undo promised** (not reinstatable) | الأجزاء اللي اخترتها هتبقى موضوع لوحدها. |
| 21 | `moveChoose` **NEW (am. 4)** | Above the person's other topics, in a move | إلى أي موضوع تنتقل؟ | Which topic do they go to? | — | تروح لأنهي موضوع؟ |
| 22 | `moveConfirm(other)` **NEW (am. 4)** | Move confirmation, once parts and a topic are chosen | ستنتقل الأجزاء التي اخترتها إلى «{other}». | The parts you chose will move to “{other}”. | **No undo promised** (not reinstatable) | الأجزاء اللي اخترتها هتتنقل لـ«{other}». |
| 23 | `stale` **NEW (am. 4)** | Any correction whose topic changed since it was shown (`REVISION_BASIS_STALE`). Nothing changed, and the topic and its parts are shown again | تغير هذا الموضوع قبل قليل. انظر إليه مرة أخرى. | This topic just changed. Take another look. | — | الموضوع ده اتغيّر من شوية. بص عليه تاني. |

Not words: a chosen part or topic is marked with "✓" before its label, and its accessibility state is `selected`. A part
whose text was excerpted ends with "…".

### Reused rows (already approved; read from their own modules, never copied)

| Key | Where shown | Arabic | English | Approved in |
|---|---|---|---|---|
| `cancel` | Every correction, before it is sent | إلغاء | Cancel | COSMOS E-2 Slice B (S4-01 wording), `conversationCatalogCopy().cancel` |
| `failed` | Not known to have happened; also, the parts could not be read | تعذّر ذلك الآن. | That didn't work right now. | S4-01 Product Copy Gate, `sharedCopy().actionUnavailable` |
| `tryAgain` | Sends the SAME command again; reads the parts again | إعادة المحاولة | Try again | VI-01 T03 (frozen), `conversationCatalogCopy().tryAgain` |

**Row 5 (settled by the Product Owner, 2026-12-21):** a merge can be reinstated in the ledger, but the «all my topics»
rail offers an on-screen undo only for the person's own "not a topic" (row 14) and for ANDEEL's merges and retirements
(rows 9 and 11). It offers none for the person's own merge. To keep principle 1 honest, row 5 no longer promises an undo,
in Arabic or English. No UI feature was added.

## Natural separation strings (lane B2)

These are lane B2's fixed examples, added by the integration owner. They are not shown as fixed text: they are the "For
example (wording provisional)" line the reply model receives under `CONFIRM_CORRECTION` (`apps/api/src/reply-intents/confirm-correction.ts`,
`SEPARATION_QUESTION_COPY_PROVISIONAL`). The model writes its own question in the person's language and dialect. A split is
not reinstatable, so none of them promises an undo. `{source}` is the present topic's name and `{new}` the name ANDEEL proposed.
Without a name the fallbacks are «الموضوع ده» / "that topic" (proposed Simplified MSA fallback: «هذا الموضوع»). None
asks the person to name anything (PO, GAP-B1).

**Revised by the PO decision of 2026-12-21 (proposed only).** The Arabic examples below are rewritten in Simplified MSA.
The code constant (`SEPARATION_QUESTION_COPY_PROVISIONAL` and the «الموضوع ده» fallback in `confirm-correction.ts`, with its
pinned spec `apps/api/src/knowledge-corrections/knowledge-corrections.spec.ts`) still carries the superseded Egyptian
wording and must be brought in line by its owner in the same change that lands this revision. The reply model still writes
its own question in the person's language and dialect; that conversational dialect is not changed.

| # | Key | When | Arabic (proposed, Simplified MSA) | English (proposed) | Undo | Superseded Egyptian proposal (rejected 2026-12-21) |
|---|---|---|---|---|---|---|
| 24 | `SEPARATE_CONFIRM_BOTH` **NEW (am. 4)** | The other matter's parts and a grounded name are clear: a bare "yes" completes it | هل «{new}» أمر مستقل، وليس جزءًا من «{source}»؟ | So "{new}" is its own thing, not part of "{source}"? | No undo promise (not reinstatable) | يعني «{new}» حاجة لوحدها، مش جزء من «{source}»؟ |
| 25 | `SEPARATE_CONFIRM_UNNAMED` **NEW (am. 4)** | The parts are clear and no name is supported: a bare "yes" completes it, and the topic is established unnamed | هل هذا الكلام أمر مستقل، وليس جزءًا من «{source}»؟ | So that's its own thing, not part of "{source}"? | No undo promise | يعني الكلام ده حاجة لوحدها، مش جزء من «{source}»؟ |
| 26 | `SEPARATE_CLARIFY` **NEW (am. 4)** | Which part is meant is unclear: one short clarification, then declined if it is still unclear | أي جزء تحديدًا تريد أن يكون مستقلًا عن «{source}»؟ | Which part do you want kept on its own, apart from "{source}"? | — | أنهي حتة بالظبط اللي عايزها لوحدها، بعيد عن «{source}»؟ |

## Not copy (for information)

- **Reply intent `CONFIRM_CORRECTION`** (contract §2.6 item 4): the reply model gets guidance that asks for one short,
  natural confirmation question. It is written in the person's own language and dialect. The model writes it; there is no
  fixed sentence to approve. The guidance is in `apps/api/src/reply-intents/confirm-correction.ts`.
- **The parts shown in split and move** are the person's own words in that topic. Each is the existing text of one of their
  messages, as that conversation and its Replay already show it, excerpted to 120 characters (0282 section 13). They are
  content, not copy.
