# ANDEEL — INTEL-SEMANTIC-REVIEW-01 ARC 1 Stage 3 — Copy Gate v1

**Status: PROVISIONAL — FOR PRODUCT OWNER REVIEW** (D-S3-6). None of these rows is approved in either language.

Scope: the person's corrections of their topics and the quiet notes (contract §2.5, WP3.2, lane B). The words are shown
only behind the server flag `ANDEEL_KNOWLEDGE_CORRECTIONS`, which is off by default (D-S3-5). No person sees a provisional
word before this gate closes.

Source of truth in code: `apps/mobile/src/conversation/knowledge-corrections-copy.ts` (`KNOWLEDGE_CORRECTIONS_COPY_GATE`).
Arabic is authoritative and written first. When a row is approved, mark it in the code's gate list (`arabicApproved` /
`englishApproved`) and in this table in the same change.

## Proposed rows (15)

| # | Key | Where | Arabic (proposed) | English (proposed) |
|---|---|---|---|---|
| 1 | `notATopic` | Topic PEEK act | ليس موضوعًا | Not a topic |
| 2 | `notATopicConfirm` | Its confirmation in place | لن يظهر هذا بعد الآن كموضوع من مواضيعك. يمكنك التراجع. | This will no longer show as one of your topics. You can undo this. |
| 3 | `sameAs` | Topic PEEK act | نفس موضوع آخر | Same as another topic |
| 4 | `sameAsChoose` | Above the person's other topics | أيّ موضوع؟ | Which topic? |
| 5 | `sameAsConfirm(other)` | Merge confirmation | سيصبح هذا الموضوع و«{other}» موضوعًا واحدًا. يمكنك التراجع. | This topic and “{other}” will become one topic. You can undo this. |
| 6 | `confirm` | The confirming act of a correction | تأكيد | Confirm |
| 7 | `undo` | Undo (reinstate) | تراجع | Undo |
| 8 | `notNow` | The server answered; nothing changed | لا يمكن ذلك الآن. | That can't be done right now. |
| 9 | `noteMerged(topic, other)` | Quiet note: ANDEEL merged | جمع أنديل «{topic}» مع «{other}». | ANDEEL put “{topic}” together with “{other}”. |
| 10 | `noteSplit(topic, other)` | Quiet note: ANDEEL split | فصل أنديل «{topic}» عن «{other}». | ANDEEL separated “{topic}” from “{other}”. |
| 11 | `noteRetired(topic)` | Quiet note: ANDEEL retired | لم يعد أنديل يعدّ «{topic}» موضوعًا. | ANDEEL no longer treats “{topic}” as a topic. |
| 12 | `noteReinstated(topic)` | Quiet note: ANDEEL reinstated | أعاد أنديل «{topic}» موضوعًا. | ANDEEL brought back “{topic}” as a topic. |
| 13 | `noteSeen` | Acknowledge a note | تم | OK |
| 14 | `removedByYou(topic)` | The person's own removal, with its undo | أزلت «{topic}» من مواضيعك. | You removed “{topic}” from your topics. |
| 15 | `unnamedTopic` | A topic with no name now | موضوع بلا اسم | an unnamed topic |

## Reused rows (already approved; read from their own modules, never copied)

| Key | Arabic | English | Approved in |
|---|---|---|---|
| `cancel` | إلغاء | Cancel | COSMOS E-2 Slice B (S4-01 wording), `conversationCatalogCopy().cancel` |
| `failed` | تعذّر ذلك الآن. | That didn't work right now. | S4-01 Product Copy Gate, `sharedCopy().actionUnavailable` |
| `tryAgain` | إعادة المحاولة | Try again | VI-01 T03 (frozen), `conversationCatalogCopy().tryAgain` |

## Not copy (for information)

- **Reply intent `CONFIRM_CORRECTION`** (contract §2.6 item 4): the reply model gets guidance that asks for one short,
  natural confirmation question. It is written in the person's own language and dialect. The model writes it; there is no
  fixed sentence to approve. The guidance is in `apps/api/src/reply-intents/confirm-correction.ts`.
- **Split and moving units** are served by the API and the mobile client, but have no act on screen. The PEEK does not show
  the units a person would choose, and adding that would be a redesign. So they have no rows here. This is a product
  decision for the Product Owner.

## Questions for the Product Owner

1. Rows 2 and 5 promise "You can undo this". Undo is offered in the «all my topics» rail while the map is open (row 14),
   and for ANDEEL's merges and retirements (rows 9 and 11). Keep the promise, or drop it?
2. Row 8 is one sentence for every "nothing changed" answer: not active, shadow, stale, not now, or refused. Should a stale
   topic have its own sentence, such as "This topic changed — have a look again"?
