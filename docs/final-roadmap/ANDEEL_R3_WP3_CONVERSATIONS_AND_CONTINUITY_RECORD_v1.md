# ANDEEL — R3 WP3 — Conversations & App Continuity — Record v1 (2026-12-31)

**Status:** CONDITIONALLY ACCEPTED AND ENGINEERING CLOSED — merged on 2026-12-31, pull request 456, `4ccc0330` ([decision](ANDEEL_R3_WP3_MERGE_WP2_INTEGRATION_AND_WP4B_AUTHORIZATION_PO_DECISION_2026-12-31.md) §1), with two named checks not passed ([checks report](ANDEEL_R3_WP3_PR456_CHECKS_REPORT_v1.md)). [Closure report](ANDEEL_R3_WP3_CLOSURE_REPORT_v1.md). Product Owner authorization of 2026-12-31: parallel local work, with no
push, pull request, CI or paid test. **Contract:** [R3 V2](ANDEEL_R3_EXECUTION_CONTRACT_v2.md) WP3 and §5.1. **Branch:** `r3/wp3-conversations-continuity`.
**Base:** the head of pull request 455, whose content equals `main` at `aa94f8a8`. **Cost:** USD 0.00. **Migration:** `0327`.

## 1. What the review found

| Question of the Product Owner | Present in the code |
|---|---|
| One knowledge across conversations and channels | Yes. Text, voice notes and calls use one knowledge builder |
| The full history is not sent again with each reply | Yes for the reply: a bounded history. **No for the background reading:** see §6 |
| Economical reuse of context | The fixed beginning of the request is stable, so the provider can reuse it |
| No second topic only because a new conversation began | A new conversation creates no topic, and the model is shown the existing ones with a mark of likely sameness. Its judgement on a real account is still owed (`INTEL-07`, `INTEL-38`, `INTEL-46`) |
| Links between conversations, topics, knowledge and Replay | Present. No direct link from a topic to its Replay |
| A new visit opens a new, empty conversation | **No.** It resumed the last one. Corrected here |
| Earlier conversations stay reachable for years | **No.** The list stopped at a fixed number. Corrected here |

## 2. What changed

- **`CONV-02`** A new opening is a new, empty conversation. The previous one is one tap away. The same conversation returns when the app was
  still running, or when something in it is unfinished: a draft, an unconfirmed message, an unsent recording, a reply being written, or a visit to the
  phone's settings. The record is created by the first message, recording or call, under an identifier the app names, so a repeated request makes one record.
  Drafts are kept on the phone for each account, and are deleted by sending, signing out or deleting the conversation. They are excluded from phone backups.
- **`CONV-01`** «Stop» in the written conversation. The server ends the reply and aborts the request to the provider. An empty stopped reply is
  marked and nothing is learned from it as said.
- **`MOB-01`** One shared storage opener for the five phone stores, which reopens after a failure. A lost write is said on screen.
- **`MOB-02`** The words just sent never return to the field.
- **`MOB-07`** Words for starting, unreachable, no longer available and failed, each with a way out. The start waits 15 seconds for an answer and then says
  the server cannot be reached; before, a connection that was never answered kept the person on that screen for ever. No call button on a build or phone that cannot
  place calls. A topic name that was not saved says so.
- **Conversation list** Read in pages of 100, by migration `0327`.

This amends decision D-2 (2026-11-20) and [T-13](../recovery-persistence-v1.md) §5, as contract §5.1 states.

## 3. Free checks

Results of the final run are in §7. New migration `0327` was applied to a copy of the database, and its verifier and seven earlier ones pass. Verifiers `0194`,
`0210`, `0213`, `0247` and `0253` fail with the same counts on the base without this work; CI does not run them.

## 4. Android emulator and the HONOR phone, with a local stand-in server

No real account or model. The evidence is outside the repository.

| Case | Result |
|---|---|
| 11 openings with nothing done | 0 records |
| BACK then opening again in the same process, 3 times; screen destroyed and rebuilt, 3 times | Same conversation, draft kept, no store failure |
| Draft, app killed, opened | Same conversation, draft kept, sent once |
| Finished conversation, cold opening | Empty conversation; the previous one opens with one tap |
| App killed while a reply was being written | Same conversation; the reply arrived once |
| App killed with a message not confirmed | Same conversation, the message kept with «Try again»; sent once by it |
| Reply stopped | Request sent to the server; «Stopped» shown; the message stays, no reply arrives after, and the next message is answered |
| Server refuses, or never answers | The unreachable message with retry and a new conversation |
| Conversation the server no longer has | It is said, and it is not offered again |
| Sent word returning | Never, in more than 50 sends |

**On the HONOR (final build, 2026-12-31), all as expected:** ten openings with nothing done (0 records); BACK then opening again in the same process, 3 times;
a draft, a reply being written and an unconfirmed message, each with the app killed; the previous conversation with one tap; a stopped reply, with nothing after
it; leaving by HOME; a server that never answers, then a retry with the draft kept; and 6 words sent with SwiftKey, the second keyboard, with typing at
once after Send: no sent word returned. Gboard was used on the emulator.

**Product Owner decision (2026-12-31):** a letter typed within about 150 ms of Send is not a problem to treat. It is no defect, no future improvement and no
condition of merging or closing WP3, and it gets no further test. Acceptance 9 is judged on the sent word not returning. The decision covers this
case alone: letters lost or repeated in ordinary typing stay defects.

## 5. Not proven

The iPhone, which needs a build and belongs to the two-phone round of WP7; a recording and a permission visit across a closed app (automatic tests only; a call ends with the app); and the stop of a reply against the real provider.

## 6. Found, decided on 2026-12-31, not implemented here

1. **Background reading.** After each exchange the whole conversation is read again (migration `0066`). The cost of a long conversation grows roughly with the
   square of its length. **Decided:** corrected in WP4-B, mandatory before launch.
2. **Stopping a spoken reply to a voice note.** Today it stops the sound only. To keep only what was heard, the exchange must stay open until listening ends.
3. **Several servers.** The database ends the reply everywhere, but only the server that holds the request aborts it at the provider. It matters when more than one runs.

Owners: 1 `QAN-BL-ECON-02` (WP4-B, then the full audit in R9a), 2 `QAN-BL-CONV-01`, 3 `QAN-BL-CAP-01` (R10).

**Deployment order:** migration `0327` before the API.

## 7. Final run

| Check (2026-12-31, local) | Result |
|---|---|
| API tests | 9,663 pass, 1 skipped. One failed in the full run (the list of in-process caches lacked the new list of replies being written); it was reviewed, listed, and its file run again |
| Mobile tests | 4,985 pass, 3 skipped, in 415 files; 3 more, for an unsent recording, were added after and pass |
| Root and database contracts | 3,461 pass, forward safety included (35) |
| Types and lint, the API and operator scripts included | No error |
| Native project generation, and the backup rules of the phone | Pass; every planted defect was caught |
| Paid requests | None |

## 8. New words, approved by the Product Owner on 2026-12-31 ([decision](ANDEEL_R3_WP3_COPY_APPROVAL_AND_OUTSTANDING_DECISIONS_PO_DECISION_2026-12-31.md))

| Place | Arabic | English |
|---|---|---|
| Starting | لحظة من فضلك. | One moment. |
| Unreachable | تعذّر الوصول إلى أنديل. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة. | ANDEEL can't be reached. Check your internet connection, then try again. |
| Conversation gone | هذه المحادثة لم تعد متاحة. | This conversation is no longer available. |
| Not opened | تعذّر فتح المحادثة. | The conversation didn't open. |
| App could not start | تعذّر تشغيل أنديل. أعد فتح التطبيق، وإذا استمرت المشكلة، تحقّق من توفر تحديث. | ANDEEL couldn't start. Reopen the app. If the problem persists, check for an update. |
| Buttons | إعادة المحاولة · محادثة جديدة · متابعة المحادثة السابقة · حسنًا | Try again · New conversation · Continue the previous conversation · OK |
| Lost write | تعذّر حفظ آخر تغيير على هذا الهاتف. قد لا تجده إذا أغلقت التطبيق. | The last change couldn't be saved on this phone. It may be missing if you close the app. |
| Topic name | لم يُحفظ الاسم. أعد المحاولة. | The name wasn't saved. Try again. |
| Stop | إيقاف الرد · تم إيقاف الرد. · تعذّر إيقاف الرد. | Stop reply · Reply stopped. · The reply couldn't be stopped. |
