# QANDEEL — S8B-03 Personal Voice Notes
## WP0: Research and Implementation Task Contract v1.2

**الحالة:** `FINAL — READY FOR PRODUCT OWNER APPROVAL — IMPLEMENTATION NOT AUTHORIZED`
**التاريخ:** 2026-10-31 (R1 بقرارات Product Owner، ثم التصحيح الهندسي النهائي R2 في اليوم نفسه)
**الأساس:** `main` عند `a3b04d7a4340e26ad36e57d89b12f067d7956c99` (دمج PR #369). التحقق من نسخة worktree منفصلة للقراءة فقط.
**العلاقة بالنسخ السابقة:** يحل هذا المستند محل `v1.1` (التي حلت محل `v1.0 CANDIDATE`) بالكامل، ويُقرأ وحده:
- R1 ثبّت قرارات Product Owner OD-1 … OD-10 وCopy Gate. كلها محفوظة هنا بلا تغيير.
- R2 أغلق ثلاث فجوات تنفيذية وفحصًا واحدًا اكتُشفت بمطابقة العقد مع الكود (§1.6).
**معنى `FINAL`:** اكتمال التصميم. لا يعني أن Product Owner وقّع الاعتماد، ولا يأذن بالتنفيذ.
**طبيعة المستند:** بحث وتصميم فقط:
- لم يُعدَّل أي كود، ولم تُنشأ Migration ولا Branch ولا PR، ولم يُدفع Commit، ولم يُعدَّل أي مستند في الريبو.
- لم تُستدعَ أي API مدفوعة، ولم تُستخدم بيانات حقيقية، ولم تُفتح أي بوابة صوت.

**المبدأ الحاكم (Product Owner، R1):** الصوت طريقة جديدة للتواصل مع عقل قنديل نفسه. لا يُقبل أن يفهم قنديل الصوت أقل مما يفهم
الكتابة بسبب اختصار هندسي. ولا يُقبل أيضًا أن يتحول سماع خاطئ إلى حقيقة دائمة.

---

## 1. Executive Summary

### 1.1 ما الجاهز وما الناقص

**جاهز من S8B-02:**
- الرفع، والقراءة بـRange، والحذف، والاحتفاظ، والمحو، والتصدير.
- الموافقة والبوابة.
- جدول مصدر صوت الدور.
- كاتب الذاكرة الحتمي حسب الـband.
- دفتر التكلفة.

**ناقص، ويسلّمه هذا العقد:**
- محوّل Speechmatics Batch ووحدة `voice.module`.
- حالة تفريغ دائمة مع تعافٍ محدود.
- إنشاء دور صوتي ذري.
- نص الموافقة وواجهاتها.
- عمل عقل قنديل كاملًا على الصوت المؤهل: Fresh Evidence وOpen Understanding وأوامر الذاكرة والتأكيد الكتابي اللاحق.
- كل ما في الموبايل.

### 1.2 أربعة اكتشافات من الكود تغيّر التصميم

1. **Open Understanding يكتب الصوت كأنه كتابة.** الدالة الحية `complete_post_response_personal_capture_v3` تثبّت
   `USER_STATED` و`0.80` عند التحقق والإنشاء والتصحيح (`0173:239/257/311/386`)، ولا تقرأ مصدر صوت الدور.
   - اليوم كامن، لأن البوابات مغلقة.
   - يُصلح في CP1 بمنطق مصدر وثقة يقرؤه الـDB من الدور نفسه (§5.4، E6).
2. **إعادة رفع ملاحظة مقبولة تعطي 404.** `server_begin_voice_note_upload_v1` يرد `UNAVAILABLE` على ملاحظة `STORED`
   (`0183:2377-2392`)، فتضيع نتيجة القبول وتتكرر الرسالة.
   - يُصلح في `0186` بنتيجة جديدة `ALREADY_ACCEPTED` داخل التوقيع الحالي.
   - بعدها تُقرأ قيم القبول المخزنة عبر `server_accept_voice_note_v1` الموجود، الذي يعيدها أصلًا لملاحظة `STORED` (§5.2).
3. **تركيب الدالتين الحاليتين يترك دورًا نصيًا يتيمًا.** لذلك يلزم Definer ذري واحد، `server_commit_voice_note_turn_v1` (§4.4).
4. **إعداد `expo-image-picker` بـ`microphonePermission: false` يحجب الميكروفون عن التطبيق كله.** على Android يزيل
   `RECORD_AUDIO`، وعلى iOS يُسقط `NSMicrophoneUsageDescription`. يُصحَّح مع حارس VA-6 ضيق (§5.6).

### 1.3 قرارات Product Owner الحاكمة

| المرجع | القرار |
|---|---|
| D1 | `MACHINE_ASR` يصير Fresh Evidence: HIGH وMEDIUM مؤهلان بضوابط، وLOW بلا أثر دائم. لا ترقية تلقائية إلى `USER_CONFIRMED`، ولا معاملة كنص مكتوب. التصحيح والحذف والانتهاء عبر Truth Maintenance |
| D2 | حذف مهمة Speechmatics بعد التفريغ، مع تعامل محكوم مع الفشل، والتمييز بين ما يُثبت تقنيًا وما هو تعاقدي |
| D3 | مغادرة شاشة التسجيل توقف التسجيل وتحفظ مسودة محلية خاصة غير مرسلة، بلا رفع أو إرسال تلقائي |
| D4 | فشل التفريغ بعد الرفع لا يُضيع التسجيل، والمحاولات محدودة. لا رسالة مكتملة كاذبة، ولا تكرار للدور أو الرد أو استدعاءات المزود |
| D5 | Android حقيقي، وiOS Simulator عبر CI، وما لا يُثبت يُسجَّل قيدًا |
| R1 OD-1 … OD-10 | محسومة كلها (§9.1). أهمها: OD-3 (لا تعطيل لـOpen Understanding في الصوت)، OD-2 (التأكيد الكتابي يُعترف به دون تزوير المصدر)، OD-1 (أوامر منطوقة بحماية من أخطاء السمع) |

### 1.4 بنية التنفيذ

- **CP1 — Server & Intelligence:** Migration واحدة هي `0186`، وواجهة دورة مهمة Batch والمحوّل، وفاحص مدة الصوت، والعامل،
  وواجهات API، وكل تغييرات العقل (E1 … E13).
- **CP2 — Mobile & Integration:** الموبايل، وإثبات الأجهزة، والإغلاق التوثيقي.
- لا نقطة ثالثة.
- **قبل CP1** يعتمد Product Owner الصفوف التي يثبّتها CP1 في قاعدة البيانات أو كود الخادم: C-01 … C-12، وC-54 … C-57،
  وM-01 … M-03.
- **قبل CP2** تُعتمد بقية الصفوف.
- كل البوابات تبقى `DISABLED`. لا خطوة تنفيذ أو معيار قبول يعتمد على استدعاء مدفوع.

### 1.5 ما تغيّر عن v1.0 (للمراجعة فقط؛ المستند مستقل)

| التصحيح (R1) | الأقسام التي تغيّرت |
|---|---|
| OD-3: Open Understanding يعمل مع الصوت المؤهل بمصدر `MACHINE_ASR` وثقة الـband، ويفرضه الـDB | §2.4، §4.1، §4.9، §5.4 (E6، E11، E12)، §6 (F35، F41، F42)، §7.7، §8.1 (A10، A14، A26)، §9.1 |
| OD-2: التأكيد الكتابي الصريح يُسجَّل دون إعادة كتابة المصدر، والصياغة العادية لا ترقّي | §4.9.5، §5.4 (E9)، §6 (F39، F40)، §7.7 (M-01، M-03)، §8.1 (A12، A22)، §9.1 |
| OD-1: الأوامر المنطوقة بحماية من أخطاء السمع، وتأكيد إلزامي قبل النسيان والتعطيل | §4.9.4، §5.4 (E8)، §6 (F37، F38)، §7.8 (C-54 … C-57)، §8.1 (A16) |
| OD-8: تصنيف band محافظ للكلمات عالية الأثر، بلا ادعاء Calibration | §4.5، §8.1 (A23)، §9.1 |
| إعادة الرفع وIdempotency بشروط محددة | §5.2، §6 (F1–F3)، §8.1 (A1) |
| Speechmatics: «مرة واحدة منطقيًا» مقابل عدم اليقين الخارجي، حالة `OUTCOME_UNKNOWN`، والحذف قبل `READY` | §2.6، §4.3، §4.6، §4.8، §6 (F9، F14، F33، F34)، §8.1 (A6، A8، A25)، §8.4 |
| OD-4 … OD-7 وOD-9 مثبتة، مع سباقات السحب | §4.7، §6 (F20، F31، F32)، §8.1 (A24) |
| Copy Gate: C-06، C-12، C-17، C-45، C-51، ومواءمة C-03، C-42، C-47؛ نطاق الموافقة على ما ينفذه S8B-03 | §7 كاملًا |
| فحص مدة الملف قبل أي استدعاء مدفوع (حماية التكلفة) | §4.6، §6 (F12)، §8.1 (A7) |
| صورة المعرفة الشخصية تشمل `MACHINE_ASR` بمصدره (المبدأ الحاكم) | §2.4، §5.4 (E10)، §8.1 (A15) |

### 1.6 ما تغيّر في v1.2 (R2، التصحيح الهندسي النهائي)

| البند | الحل | الأقسام |
|---|---|---|
| BLOCKER-1: توقيع `server_begin_voice_note_upload_v1` يعيد أربعة حقول فقط | يبقى التوقيع v1 كما هو، وتُضاف نتيجة `ALREADY_ACCEPTED` بالحقول الحالية ومعانيها: `recording_id` = تسجيل هذا الأمر، والمفتاح والموعد `NULL`. قيم القبول تُقرأ عبر `server_accept_voice_note_v1` الموجود. لا v2، ولا قراءة جديدة، ولا إسقاط | §2.2، §4.1، §5.2، §6 (F2، F3)، §8.1 (A1) |
| BLOCKER-2: المنفذ `SpeechRecognitionAdapter` لا يدعم دورة مهمة دائمة | منفذ جديد معلن `BatchTranscriptionJobs` في وحدة المنافذ نفسها (`submit/status/fetchResult/remove/findByReference`). المحوّل يملك HTTP بلا حالة، والعامل يملك التسلسل، والـDB يملك `provider_job_id` وحالاته. `SpeechRecognitionAdapter` يبقى بلا تغيير لـS8B-05، ولا يُربط إنتاجيًا في S8B-03 | §2.2، §4.1، §4.2، §4.3، §4.6، §4.8، §4.10، §5.8، §6، §8.1 (A6، A8، A25) |
| BLOCKER-3: `mvhd` لا يثبت مدة الصوت | فاحص ISO-BMFF محدود بلا مكتبة. المدة = عدد إطارات AAC من جدول العينات (`stts`) × 1024 / معدل العينة. يُشترط اتساقها مع `mdhd` و`tkhd` و`mvhd`، وتغطية الإطارات لـ`mdat`، ومسار صوت واحد AAC-LC أحادي غير مجزأ. أي تعذر = رفض قبل المزود | §4.6.2، §6 (F12، F43)، §8.1 (A7) |
| فحص Open Understanding v4: الثقة يجب أن تطابق الـband | الثقة تُشتق في الـDB من دالة ثوابت `voice_private.machine_asr_memory_confidence_v1(band)`، لا من المستدعي. v4 بلا معامل ثقة. finalize v2 والكاتب الحتمي يرفضان أي قيمة لا تساوي ثابت الـband | §4.9.1، §5.4 (E6، E8، E13)، §8.1 (A27) |

---

## 2. Repo Truth

### 2.1 حالة `main`

| البند | الحقيقة | الدليل |
|---|---|---|
| رأس `main` | `a3b04d7a`، دمج PR #369 (مصالحة المحددات بعد S8B-02) | `git log origin/main` |
| S8B-02 | مغلقة ومدمجة: CP1 عبر PR #367 (`f0d8ed1a`)، وCP2 عبر PR #368 (`004f9727`). CI أخضر على `b5c23ccf`، بما فيه `prove-0185` | `QANDEEL_CURRENT_STATE.md:3` |
| PRs مفتوحة | لا يوجد | `gh pr list` |
| آخر Migration | `0185_s8b_02_voice_media_lifecycle_v1.sql`؛ **التالية `0186`** | `database/migrations/` |
| الاستضافة | `0183` و`0184` و`0185` غير مستضافة؛ قاعدة الإنتاج المستضافة متأخرة كثيرًا | `QAN-BL-PROD-08` |
| بوابات الصوت | الأربع `DISABLED`، وفق deploy guard 0183 G1 و0185 G1 | `0183:272-280` |
| `QAN-BL-VOICE-01` | `DEFERRED — OWNED` لـStage 8B، `HIGH`، مع ملاحظة مؤرخة بفجوة `MACHINE_ASR → Fresh Evidence` | `docs/qandeel-canonical-backlog-v1.md:434-485` |
| الـBacklog | 89 بندًا | المحددات |
| مثبّتات المهمة الحالية | أربعة اختبارات تثبّت `S8B-02 — Voice Foundation` | `tests/s5-03b-…`، `s5-03c-…`، `s7-03-…`، `s7-04-…` |

**ملاحظة على المحددات:** متن `QANDEEL_CURRENT_STATE.md:449` ما زال يصف CP2 بأنه "local commit … not pushed"، والشريط
العلوي يصححه. على إغلاق S8B-03 أن يترك المتن متسقًا.

### 2.2 ما سلّمه S8B-02، مصنّفًا

| المكوّن | الموضع | التصنيف |
|---|---|---|
| `voice_private.recordings` و`recording_objects`؛ الحالات `PENDING_UPLOAD → STORED/DISCARDED` و`STORED → DELETED/EXPIRED`؛ `retention_expires_at = accepted_at + 30d` يُكتب مرة | `0183:85-175`، `:379-431` | **جاهز** |
| السقوف: 25 MiB؛ نافذة رفع 600 ث؛ مهلة 60 ث؛ `byte_size` مسجّل للكائن | `0183:72-79`، `:153`، `:173` | **جاهز** |
| `server_begin_voice_note_upload_v1(p_user_id, p_session_id, p_command_id, p_byte_size) RETURNS TABLE (outcome, recording_id, storage_key, upload_deadline)` | `0183:2363-2415` | **جاهز مع إصلاح** (§5.2). الإعادة لملاحظة `STORED` → `UNAVAILABLE` (`:2388-2390`) |
| `server_accept_voice_note_v1(p_user_id, p_recording_id, p_byte_size) RETURNS TABLE (outcome, accepted_at, retention_expires_at)`: لملاحظة `STORED` للمالك يعيد `ACCEPTED` بالقيم المخزنة، دون فحص موافقة أو حجم، ودون كتابة | `0183:2419-2466` (`:2433-2436` المالك والنوع؛ `:2441-2444` فرع `STORED`) | **جاهز**، وهو قراءة الإعادة. `verify-0183` يثبّت هذه الإعادة بعد السحب (`:858-859`) |
| `VoiceMediaService.uploadNote`: نتيجة begin غير `BEGUN` → 404؛ فشل PUT أو رفض accept → `discard` (= `deleteRecording`) | `voice-media.service.ts:105-146`، `:289-291` | **يحتاج فرعًا** (§5.2): الإعادة لا تمر بأي `discard` |
| القراءة والحذف والكنس وقائمة التصدير والتسوية | `0183:2725-2826`؛ `0185:44-100` | **جاهز** |
| الموافقة: `consent_texts`، و`recording_consents` (السحب `UPDATE` لـ`revoked_at` على الصف النشط)، والمنح والسحب والحالة، وPRIV-W | `0183:195-230`، `:2196-2296` | **جاهز**؛ **الكتالوج فارغ**، والمثبّت `install_consent_text_v1(p_version, p_text_ar, p_text_en)` فعل مشغّل |
| البوابة: `voice_launch_capability_states` و`capability_enabled_v1` | `0183:235-319` | **جاهز**؛ لا قراءة للعميل (**ناقص**) |
| `conversation_turn_voice_sources` و`server_attach_turn_voice_source_v1` | `0183:323-359`، `:2849-2905` | الجدول **جاهز**؛ لا كاتب دور ذري (**يحتاج ربطًا**) |
| `server_read_turn_voice_provenance_v1` | `0183:2908-2913` | **جاهز** |
| الـLive producer يقرأ الـmodality من مصدر الصوت ويشترط `channel='TEXT'` | `0183:503-705` | **جاهز** |
| كاتب الذاكرة الحتمي `background_record_memory_v1`: يقرأ الـband من الدور نفسه، LOW → `LOW_CONFIDENCE_MACHINE_ASR`، وغيره → `MACHINE_ASR` بثقة أقل من 0.95 (يُضيَّق إلى المساواة بثابت الـband في E13) | `0183:1531-1620`؛ `memory-write-evaluator.service.ts:27-67` | **جاهز** |
| استبعاد الصوت من مسار النشر النصي المباشر لـS8A-05 | `0183:1639/1707/1749` | **جاهز** |
| `PrivateAudioObjectStore` ومفاتيح `voice-note/` بنوع `audio/mp4`، مع قراءة Range | `apps/api/src/voice-media/private-audio-object.store.ts` | **جاهز** |
| المسارات: `POST /voice/notes/:sessionId/:commandId`، و`GET /voice/recordings/:id`، والكائنات بـRange، و`DELETE` | `voice-media.controller.ts:69-108` | **جاهز** (الرفع يحتاج §5.2) |
| عمال الاحتفاظ والمحو | `voice-retention.worker.ts`، `introduction-media-erasure.worker.ts` | **جاهز** |
| بيان تصدير الصوت ومسار الملف الواحد | `privacy-data.service.ts:53-63`، `:250-253` | **جاهز**؛ حافظ الموبايل **ناقص** |
| منفذ `SpeechRecognitionAdapter`: `transcribe(request): Promise<BatchRecognitionResult>` (نداء واحد يعيد مقاطع بـband) و`openStream` | `apps/api/src/voice/speech-recognition.adapter.ts:19-74` | **لا يكفي للـBatch الدائم:** لا معرف مهمة يبقى بعد انهيار، ولا استعلام ولا حذف لاحق. منفذ دورة مهمة جديد (§4.10) |
| `FakeSpeechRecognitionAdapter` (للاختبار فقط، يستهلك الصوت ويعيد سيناريو ثابتًا) | `apps/api/src/voice/testing/fake-speech-recognition.adapter.ts`؛ يستخدمه `voice-media.spec.ts:282-289` | **يبقى بلا تغيير** |
| حارس S8B-02: لا `fetch` ولا `process.env` في `apps/api/src/voice/`؛ اسم المزود في `voice/` وحده؛ أوامر التسجيل في `voice-media/` وحدها؛ لا fake مركّب؛ لا SDK للمزود | `tests/s8b-02-voice-foundation-contract.test.mjs:168-193` | **إعادة تثبيت معلنة** (§5.8): الشبكة في `voice/speechmatics/` وحده |
| دفتر التكلفة v3/v2، وعائلة `VOICE_NOTE_TRANSCRIPTION` | `0184:39-250` | DB **جاهز**؛ مستودع TS **ناقص** |
| حالة التفريغ، والتعافي، والربط بالدور، وواجهات الموافقة والبوابة | — | **ناقص** |
| الموبايل (`expo-audio`، المسجّل، المسودة، التشغيل، الإذن) | `apps/mobile/package.json` | **ناقص** |

### 2.3 مسار الرسالة النصية اليوم (للمقارنة)

- **المسار:** `POST /conversation/sessions/:sessionId/turns` → `createTurn` (`conversation.service.ts:87-135`)، بالترتيب:
  1. إعادة الطلب بنفس `idempotencyKey`.
  2. `create_user_conversation_turn` (`0131:156-201`، صلاحية `authenticated`، مع قفل القبول وحدوده).
  3. `orchestrate`.
  4. `establish`.
- **التزامن:** كل ذلك متزامن داخل طلب HTTP بمهلة 90 ثانية (`foreground-turn-work.ts:27-41`).
- **رمز المستخدم:** الـOrchestrator يحتاجه (السياق، والتفضيلات، و`memoryControl`)، فلا يُشغَّل من عامل خلفي دون تغيير
  ملكية الدور.
- **التعافي:**
  - لا إعادة توليد عمياء. عقد التوليد 120 ثانية، ثم `FAILED` (`0039`).
  - الموبايل يعيد الفحص بنفس المفتاح بعد 125 ثانية، مرتين على الأكثر (`conversation-controller.ts:134-250`).
  - الدور بلا `idempotencyKey` لا يُعاد فحصه (`:219`).
- **حدود القبول:** دور واحد قيد التنفيذ لكل جلسة، واثنان لكل مستخدم، و40 كل 10 دقائق (`0131:79`).

### 2.4 حصر قراء وكتّاب العقل المتأثرين

| # | الموضع | السلوك اليوم مع دور صوتي | في هذا العقد |
|---|---|---|---|
| 1 | L2 `canonical_eligible_memory_ids_v1` (`0152:846-870`، المصدر في `:864`) | يستبعد `MACHINE_ASR` | E1 |
| 2 | L1 `personal_evidence_standing_v1` (`0152:880-892`) | `MACHINE_ASR` → `OTHER`؛ `SUPERSEDED` → `CORRECTED` (`:886`) | E2 بالتوازي |
| 3 | أنواع TS والإسقاط (`evidence.types.ts:21`؛ `evidence.service.ts:62,77`) | يستبعد | E3 |
| 4 | الالتقاط الخلفي (`background-intelligence-enrichment.service.ts:133-135`) | يكتب الذاكرة ثم `SKIP MACHINE_ASR_RECORDED_NOT_EVIDENCE` | E4 |
| 5 | مدقق الارتباط (`deepseek-hypothesis-evidence-association.provider.ts:48`) | يرفض غير `USER_STATED/USER_CONFIRMED` | E3 |
| 6 | المولّد والنية (`evidence.service.ts:12-18`؛ `deepseek-hypothesis-candidate.generator.ts:111`) | يُرسل الدليل بلا مصدر | E5 |
| 7 | **Open Understanding v3** (`0173:160-470`؛ `personal-understanding-capture.service.ts:100-136`) | **يكتب `USER_STATED` 0.80 لكل ما يستخرجه، حتى من صوت LOW** | E6، E11، E12 |
| 8 | عناصر `known` المرسلة لـOpen Understanding (`deepseek-personal-understanding-capture.provider.ts:79`) | بلا مصدر | E5 |
| 9 | سياق الذاكرة للرد الأمامي (`memory-retriever.service.ts:193`؛ `model-router.types.ts:16-19`) | يحمل `source` اختياريًا؛ وصوله للـprompt النهائي **غير متحقق** | E5 (يُتحقق ويُضمن في CP1) |
| 10 | صورة المعرفة الشخصية (`personal-knowledge.projection.ts:49,58`) | `STATED_SOURCES` يستبعد `MACHINE_ASR` من CORE/CURRENT | E10 |
| 11 | التوليد والنية على نص الدور (`dispatcher:119`) | يعملان بأي band | E7 |
| 12 | **Memory Control** `server_finalize_memory_control_turn_v2` (`0152:413-…`) | يثبّت `USER_STATED` في REMEMBER وCORRECT (`0152:517-560`)، فالأمر المنطوق يُكتب كأنه مكتوب | E8 |
| 13 | **REMEMBER مكتوب لحقيقة موجودة صوتيًا** (`0152:533-541`) | `ALREADY_REMEMBERED` دون أثر، فيضيع التأكيد الكتابي | E9 |
| 14 | `background_record_memory_v1` (`0183:1531-1620`) | يحترم الـband؛ `EQUIVALENT_EXISTS` يتجاهل المصدر (`:1604-1613`) | بلا تغيير (صياغة عادية لا ترقّي) |
| 15 | Truth Maintenance (0151/0152؛ `0180:227`) | محايد للمصدر في WITHDRAWN/CORRECTED/LAPSED | بلا تغيير سوى E2 |
| 16 | Matching onboarding (`0154:497-512`، `:1007`) | يستبعد، مع قرار بشري لكل بند | بلا تغيير |
| 17 | Matching pipeline (0156–0166) | لا يقرأ الذاكرة | بلا تغيير |
| 18 | المعرفة المشتركة (`0176:259`) | `INELIGIBLE` | بلا تغيير |
| 19 | مسارات Public النصية (`0183:1639/1707/1749`) | مستبعد | بلا تغيير |
| 20 | انتهاء الصوت أو حذفه (`0183:2725`، `:2795-2826`) | الصوت فقط | بلا تغيير (OD-5) |
| 21 | الـverifiers المثبِّتة للأجسام (`verify-migration-0151/0152/0028/0173` وما يثبّت v3 أو finalize v2) | — | إعادة تثبيت معلنة |

**لا يوجد كاتب `USER_CONFIRMED` في أي Migration أو TS،** ولا يضيف هذا العقد كاتبًا له.

### 2.5 حقيقة الموبايل

- **الحزم:**
  - Expo `~57.0.21`، وRN `0.86.3`.
  - `expo-audio ~57.0.4` هو الإصدار المطابق، وهو غير مثبت.
  - `expo-file-system ~57.0.6` بالـAPI الجديدة.
- **التخزين:**
  - التخزين الوحيد المسموح هو `expo-sqlite/kv-store`. `expo-secure-store` و`AsyncStorage` ممنوعان بعقد
    (`inspection-orientation-return-chrome-contract.test.mjs:426-429`).
  - لا تخزين ملفات خاص اليوم.
  - تسجيل الخروج لا يحذف شيئًا بالاتفاقية (`product-recovery-store.ts:19-24`).
  - `allowBackup` غير مضبوط (`QAN-BL-SEC-01`).
- **حراس يجب إعادة تثبيتها بتغيير معلن:**
  1. `verify-introduction-photo-native.mjs:24-26`.
  2. `s6-06-introduction-mobile-contract.test.mjs:101-116`.
  3. `introduction-sharing.test.tsx:187-192`.
  4. ستة اختبارات لقائمة الإضافات.
  5. إحصاء الاعتماديات.
  6. `qan-inf-03`.
  7. `w1a-01-conversation-core-contract.test.mjs:281-296`.
  8. `s8b-02-voice-foundation-contract.test.mjs:188-190`.
- **`expo-audio`:** الإضافة الافتراضية `enableBackgroundPlayback: true`، فيجب ضبطها `false` صراحةً (VA-6 يحجز الخلفية
  لـS8B-06).
- **iOS Simulator في CI:** يعمل على runner بلا ميكروفون حقيقي (§8.3).

### 2.6 حقيقة مزوّد ASR: الموثق مقابل غير المؤكد

**مقروء في الوثائق العامة (2026-10-31، بلا أي استدعاء):**
- **مسارات Batch:**
  - الإنشاء: `POST /v2/jobs` بـmultipart يضم `config` و`data_file`.
  - الحالة: `GET /v2/jobs/{id}`.
  - النص: `GET /v2/jobs/{id}/transcript?format=json-v2`.
  - الحذف: `DELETE /v2/jobs/{id}`، مع ردود موثقة 200 و401 و404 و410 و423 و429 و500.
- **الاحتفاظ:** الصوت والنص والإعدادات تُحفظ 7 أيام، ويمكن الحذف قبلها عبر الـAPI. بعد المدة: 404 بحالة `expired`.
- **الصيغ والحدود:** `aac` و`m4a` و`mp4` مدعومة، والملف أقل من 1 GB. 10 مهام جديدة في الثانية، و50 طلب حالة في الثانية.
- **`ar_en`:** أُضيفت إلى Batch مع Enhanced (سجل التغييرات 2026-03-04). `operating_point` مهجور لصالح `model`.

**غير مؤكد، فلا يُبنى عليه دون شرط إثبات ومسار فشل آمن (§8.4):**

| # | الخاصية | لماذا غير مؤكدة | السلوك الآمن حتى الإثبات |
|---|---|---|---|
| PC-S1 | معنى 423 ونتيجة الحذف الفعلية | معنى 423 غير موثق صراحة؛ `force` في الوثائق القديمة فقط | 423 = "لا يمكن الحذف الآن" → إعادة لاحقة. **`force` لا يُستخدم إطلاقًا** |
| PC-S1b | دلالة 404/410 | تعني أن الـAPI لا تقدّم المهمة | تُسجَّل `PROVIDER_ABSENT`، ولا تُوصف أبدًا بأنها محو للنسخ الاحتياطية أو السجلات |
| PC-S2 | بقاء `tracking.reference` واكتمال قائمة `GET /v2/jobs` | الحقل والقائمة غير مثبتين في الحساب | لا مطابقة بالقائمة ولا إعادة إرسال مبنية عليها. المحاولة المجهولة تبقى مجهولة (§4.6) |
| PC-S3 | قبول `language: ar_en` + `model: enhanced` في Batch | سجل تغييرات فقط | رفض الإعداد → `FAILED_FINAL` بفئة `PROVIDER_CONFIG_REJECTED`، والبوابة مغلقة أصلًا |
| PC-S4 | موضع مدة المهمة في json-v2 | غير مثبت | المرساة والقياس من مدة الملف المقاسة محليًا (§4.6)؛ الدفتر `GATEWAY_MEASURED` |
| PC-S5 | وجود ثقة لكل كلمة ومقياسها في json-v2 | غير مثبت في حسابنا | غياب الثقة لأي كلمة → `LOW` (§4.5) |
| PC-S6 | توفر نقطة EU للـBatch | غير مثبت | عنوان النقطة تهيئة محكومة، ولا فتح للبوابة قبل الإثبات |
| PC-S7 | عدم التدريب وإعدادات الاحتفاظ على **حساب الإنتاج** | أُكد على حساب التقييم فقط (S8B-01 §9.16)؛ تعاقدي | شرط تشغيلي ملزم قبل أي صوت حقيقي. البوابة لا تُفتح دونه (S8B-08) |

---

## 3. Inherited Obligations

| المصدر | الالتزام على S8B-03 |
|---|---|
| عقد الصوت §4.1 / §4.2 / VA-3 | الملاحظة وحدة `VOICE_NOTE`؛ `content` = النص النهائي؛ `MACHINE_ASR` + band + مرساة؛ `DERIVED_TRANSCRIPT` لا تُرقّى؛ LOW يمنع الذاكرة الدائمة؛ التصحيح عبر أوامر الذاكرة الموجودة؛ لا Memory runtime جديد |
| §4.6 | تسجيل في المقدمة فقط (`voiceNoteBackgroundCapture: false`)؛ رفع بعد الإرسال، ثم batch ASR، ثم وحدة واحدة؛ الرد نصي؛ J1 مسودة عند المغادرة؛ J2 «اعرض النص» عند الطلب بمصدر آلي |
| §6.4 / D-C2 | AAC-LC أحادي في M4A (حوالي 32 kbps) كما سُجّل؛ إثبات على Android حقيقي وiOS Simulator |
| §6.5 | لا URL ولا مفتاح لدى العميل؛ تشغيل بقراءة مخولة؛ لا صوت ولا نص في السجلات |
| §7 / D-6 | `accepted_at + 30d` يُكتب مرة؛ بعد الانتهاء يبقى النص والذاكرة؛ الحذف المبكر بالسلطات الموجودة |
| §10.1 / 10.3 / 10.4 / 10.6 / 10.7 | إفصاح وموافقة ذات إصدار قبل أول ملاحظة؛ الإعدادات تعرض قاعدة الثلاثين يومًا والحذف المبكر؛ التصدير يشمل الصوت؛ Copy Gate بالفصحى المبسطة؛ السحب وفق PRIV-W |
| §12 / VA-5 | كل استدعاء ASR في الدفتر (`SPEECHMATICS_BATCH_TRANSCRIPTION`، `AUDIO_INPUT_MS`)؛ `UNPRICED` |
| §13 | `PERSONAL_VOICE_NOTE` يبقى `DISABLED`؛ البوابة fail-safe |
| §14 / D5 | Android حقيقي؛ iOS Simulator؛ القيود تُسجَّل |
| §4.7 + S8B-01 §9 | الاحتفاظ الصفري وعدم التدريب شرطان تشغيليان ملزمان؛ حذف مهمة Batch فورًا قدر الإمكان؛ إعادة التحقق عند إعداد حساب الإنتاج |
| VA-6 | حارس صوت يشترط `RECORD_AUDIO` و`NSMicrophoneUsageDescription` بنص معتمد؛ الطلب عند النية؛ الـpicker لا يلتقط صوتًا؛ الخلفية لـS8B-06 |
| VA-11 | إفصاح يسمّي مزوّد TTS عند S8B-04 بإصدار موافقة جديد |
| S8B-02 §10.4 / VOICE-01 | قرار `MACHINE_ASR → Fresh Evidence`: حسمه D1؛ التنفيذ هنا |
| S8B-02 §11.8 / §11.9 | `voice.module`؛ نص الموافقة؛ المسجّل؛ حافظ التصدير |
| G1.2 §E / §5 | الحالات العشر؛ R-VN / G12-J1؛ لا موجة مزيفة؛ لا نقر طويل كطريقة وحيدة؛ الرفض يعيد إلى الكتابة؛ الإذن عند النية؛ RTL؛ أسماء الوصول |
| P4-C3 / P4-C2 §4 | فقاعة الملاحظة بلا كلمات ظاهرة ولا موجة؛ سطر التسجيل؛ لا مستوى صوت مزيف (S8B-03 لا يعرض مستوى) |
| LANG-01 | الفصحى المبسطة المحايدة، بلا مخاطبة مجنسة |
| `QAN-BL-PROD-08` | لا ادعاء استضافة |
| **R1 (Product Owner)** | المبدأ الحاكم؛ OD-1 … OD-10 كما في §9.1؛ تصحيحات Copy Gate؛ التمييز بين «مرة واحدة منطقيًا» واستدعاء المزود |

**خارج النطاق:** زر «استمع» وTTS (S8B-04)؛ المكالمة (S8B-05/06)؛ Replay الصوتي والملاحظات المشتركة (S8B-07)؛ أدلة الإطلاق
(S8B-08 وStage 9)؛ مستوى الميكروفون الحي؛ اختيار صوت.

---

## 4. Architecture and Data Flow

### 4.1 المسار من التسجيل إلى رد قنديل

```text
[Mobile] mic (foreground, explicit intent) ─► expo-audio recorder (AAC-LC mono M4A)
   │  leave conversation screen / background / interruption ─► stop ─► PRIVATE DRAFT (device, per-account)
   │  user taps Send
   ▼
[1] POST /voice/notes/:sessionId/:commandId   (raw audio/mp4; commandId stored with the draft)
      VoiceMediaService ─► begin v1 (gate+consent) ─► streamed PUT ─► accept v1 (consent) ─► STORED
      replay of the same command after acceptance:
        begin v1 ─► ALREADY_ACCEPTED {recording_id; storage_key NULL; upload_deadline NULL}  (signature unchanged)
        ─► body drained and discarded, no PUT ─► accept v1 on a STORED note ─► ACCEPTED with the STORED
        accepted_at / retention_expires_at (read-only branch, 0183:2439-2442) ─► the same answer as the first time
        anything else on this path ─► 404, and never a discard                                          (§5.2)
   │  ACCEPTED ─► the device deletes the draft; keeps {recordingId} as "sent, processing"
   ▼
[2] VoiceNoteTranscriptionWorker (server, service_role, no user token; the ONLY caller of BatchTranscriptionJobs, §4.10)
      claim (lease; re-checks gate + consent; resumes from the durable step, never from the start)
      ─► audio duration proof from the M4A sample table, bounded reads (§4.6.2): fail ─► FAILED_FINAL, no provider call
      ─► ledger begin v3 ─► record attempt SUBMITTING (consent FOR SHARE)
      ─► jobs.submit(audio, reference = attempt_id) ─► CREATED: record provider_job_id (SUBMITTED)
                                                     UNKNOWN: OUTCOME_UNKNOWN (no blind resubmit)
      ─► jobs.status(jobId) until DONE ─► jobs.fetchResult(jobId) ─► band (§4.5) + transcript + uncertain tokens
         persisted ONCE (DELETION_PENDING)
      ─► jobs.remove(jobId) for every known job id, FIRST outcome recorded (any outcome)
      ─► state READY  (or NO_SPEECH / FAILED_RETRYABLE / FAILED_FINAL / HELD_CONSENT / CANCELLED)
      ─► ledger settle;   deletion sweep (jobs.remove / jobs.status) until PROVIDER_ABSENT or UNCONFIRMED
   ▼
[3] POST /voice/notes/:recordingId/turn   (authenticated; idempotent per recording)
      VoiceNoteTurnService ─► server_commit_voice_note_turn_v1: ONE transaction:
         USER turn RECEIVED (idempotency_key = 'voice-note:'||recording_id)
         + conversation_turn_voice_sources (VOICE_NOTE, MACHINE_ASR, band, anchor [0, duration_ms))
         + transcription.committed_turn_id  (consent read FOR SHARE, same admission limits)
      ─► ConversationOrchestrator.orchestrate(...)   UNCHANGED (Safety Gate, context, HIM, Memory Control, reply)
      ─► ConversationSemanticEstablishment.establish(...)   UNCHANGED (units VOICE_NOTE)
   ▼
[4] Post-response intelligence (the same pipeline; source and band decided by the DB from the turn):
      MEMORY_WRITE          HIGH 0.90 / MEDIUM 0.75 MACHINE_ASR ─► Fresh Evidence ─► association     LOW: none
      Open Understanding v4 qualified voice: new / restate / index / end / correct per §4.9.3 (MACHINE_ASR)
                            LOW: backfill-only mode (no text of the turn sent, nothing durable from it)
      Hypothesis generation / intent: HIGH/MEDIUM as today; LOW: NOT_ELIGIBLE
[Mobile] note bubble (Range playback; «اعرض النص» = turn content + machine provenance) + QANDEEL's text reply
```

### 4.2 المالكون الحقيقيون

| العملية | المالك | جديد أم موجود |
|---|---|---|
| التسجيل والمسودة | الموبايل: `apps/mobile/src/voice-note/` | جديد |
| الرفع والقبول والاحتفاظ والحذف والتشغيل | `VoiceMediaService` + `voice_private` | موجود (+ §5.2) |
| قراءة صوت الملاحظة للتفريغ (تدفق كامل، وقراءات Range لفحص المدة) | `VoiceMediaService` (يبقى المالك الوحيد لأوامر التسجيل وللمخزن الخاص)، بطريقتين جديدتين للعامل: `openNoteForTranscription` و`readNoteRange` | موجود + طريقتان |
| فحص مدة الصوت | `apps/api/src/voice/m4a/m4a-audio-duration.ts` (دالة نقية على بايتات مقروءة) | جديد |
| تسلسل التفريغ وإعادة المحاولة والاستئناف بعد الانهيار، وكنس الحذف | `VoiceNoteTranscriptionWorker` في `apps/api/src/voice/`. لا يحمل HTTP | جديد |
| `submit/status/fetchResult/remove/findByReference` على HTTP، وحدود معدل المزود، وتصنيف الأخطاء | المحوّل `SpeechmaticsBatchJobsAdapter` في `apps/api/src/voice/speechmatics/`، خلف المنفذ الجديد `BatchTranscriptionJobs` (§4.10). بلا حالة دائمة | جديد |
| `provider_job_id` وحالات المحاولة والحذف | `voice_private.note_transcription_attempts` عبر Definers `0186` فقط | جديد |
| حالة التفريغ | جداول وDefiners في `voice_private` (`0186`) | جديد |
| إنشاء دور المستخدم الصوتي | `server_commit_voice_note_turn_v1` | جديد (ضيق) |
| دورة حياة الدور والرد | **Conversation Orchestrator** | موجود، بلا تغيير |
| الوحدات والترسيخ الدلالي | الـLive producer ومنسّق `0150` | موجود |
| الذاكرة والدليل والفهم المفتوح والأوامر وTruth Maintenance | المسارات الموجودة + E1 … E13 | موجود + تعديل محكوم |
| المحاسبة | دفتر `0184` + مستودع TS | DB موجود، TS جديد |
| الموافقة والبوابة | `voice_private` + مسارات API جديدة | DB موجود، API جديد |

**لماذا عامل للتفريغ والتزام يقوده العميل؟**
- **التفريغ يجب أن يستمر بعد إغلاق التطبيق (D4)، ولا يحتاج رمز المستخدم.** لذلك يعيش في عامل يحمل حالة دائمة.
- **الـOrchestrator يحتاج رمز المستخدم.** تشغيله من عامل يغيّر حدود ملكية الدور (AGENTS §9).
- **الملاحظة المرسلة قيد المعالجة ليست مسودة.** استكمال التزامها عند عودة التطبيق تنفيذ لإرسال ضغطه المستخدم فعلًا. المسودة
  غير المرسلة لا تُرفع ولا تُرسل تلقائيًا أبدًا.
- **الملاحظة قيد المعالجة هي «الإرسال الجاري»** في وحدة تحكم المحادثة (`conversation-controller.ts:10-27`)، فيُحفظ
  ترتيب الرسائل دون تغيير حدود القبول.

### 4.3 «مرة واحدة منطقيًا» داخل قنديل مقابل الاستدعاء الخارجي

| الضمان | داخل قنديل (مثبت بالـDB) | استدعاء Speechmatics |
|---|---|---|
| تسجيل واحد لكل أمر رفع | نعم: `commandId` فريد، والإعادة تُرجع النتيجة نفسها | — |
| تفريغ محفوظ مرة واحدة | نعم: `server_record_voice_note_transcript_v1` idempotent، والنص لا يُستبدل | — |
| دور مستخدم واحد ورد واحد | نعم: صف التفريغ مقفول، ومفتاح الدور مشتق، و`committed_turn_id` UNIQUE، والتوليد محكوم بالـclaim الحالي | — |
| لا استدعاء ASR بسبب إعادة الالتزام | نعم: الالتزام يقرأ النص المخزن فقط | — |
| استدعاء مزود واحد لكل محاولة | نعم داخليًا: محاولة واحدة نشطة بعقد، ولا إرسال جديد ومحاولة قائمة غير محسومة | **غير مضمون خارجيًا:** انقطاع بعد إرسال البايتات يجعل وجود المهمة مجهولًا. لا آلية idempotency موثقة لدى المزود (PC-S2) |
| حذف كل مهمة أُنشئت | كل مهمة **عُرف معرفها** تدخل الحذف والتحقق | مهمة أُنشئت ولم يصلنا معرفها لا يمكن حذفها إلا إن ثبتت المطابقة (PC-S2). تبقى لدى المزود حتى 7 أيام، وتُسجَّل كخطر متبقٍ معلن |

**النتيجة:** العقد **لا يدّعي** `exactly-once` لاستدعاء المزود. يدّعي فقط:
- عدم تكرار التسجيل والدور والرد.
- عدم إعادة الإرسال العمياء بعد نتيجة مجهولة.
- سقفًا للمحاولات والتكلفة.

**الاستئناف بعد انهيار العامل:** يحدده آخر أثر دائم في الـDB، لا ذاكرة العامل. كل نقطة انهيار تُستأنف من الخطوة التالية لها،
دون إعادة ما سبقها:

| آخر أثر دائم قبل الانهيار | ما يفعله العامل التالي بعد انتهاء العقد | ما لا يُعاد أبدًا |
|---|---|---|
| لا محاولة مسجلة | يبدأ بفحص المدة | — |
| محاولة `SUBMITTING` بلا معرف (انهيار أثناء الإرسال أو قبله) | `OUTCOME_UNKNOWN` (§4.6 القاعدة 5)؛ لا `submit` جديد تلقائيًا | الإرسال |
| `SUBMITTED` بمعرف | `jobs.status(jobId)` ثم الإكمال | الإرسال |
| النص محفوظ (`DELETION_PENDING`) | `jobs.remove(jobId)` لكل مهمة معروفة، ثم `READY` | الإرسال، والاستعلام، وجلب النص، وحساب الـband |
| أول نتيجة حذف مسجلة | لا شيء في مسار الملاحظة؛ الكنس وحده يكمل الحذف | كل ما سبق |
| `remove` أُرسل ولم تُسجل نتيجته | يُعاد `remove` (العملية لا تضر: نتيجة `ABSENT` تُسجَّل `PROVIDER_ABSENT`) | الإرسال وجلب النص |

### 4.4 الـDefiner الذري `server_commit_voice_note_turn_v1`

- **الصلاحية:** `service_role` فقط. لا يُمنح لـ`authenticated`، ولا يُوسَّع `create_user_conversation_turn`.
- **في معاملة واحدة، بالترتيب:**
  1. الجلسة للمستخدم، و`ACTIVE`، و`TEXT` (شروط `0131:165-171` نفسها).
  2. يقفل صف التفريغ `FOR UPDATE`. إن كان `committed_turn_id` مضبوطًا، يُرجع الدور نفسه (`ALREADY_COMMITTED`).
  3. التسجيل للمستخدم والجلسة نفسيهما، و`VOICE_NOTE` و`STORED`، وقبل الانتهاء، وبلا محو مستحق. التفريغ `READY`.
  4. البوابة مفتوحة، والموافقة الحالية قائمة: يقرأ صف `recording_consents` النشط `FOR SHARE`. السحب `UPDATE` على هذا الصف
     نفسه، فيتسلسل الاثنان (§4.7).
  5. يأخذ قفل القبول `lock_conversation_turn_admission_v1` ويطبق حدود القبول نفسها، وإلا `ADMISSION_LIMITED`.
  6. يُدرج دور المستخدم `RECEIVED` بمحتوى = النص المخزن، و`idempotency_key = 'voice-note:'||recording_id`. إن وُجد دور
     بالمفتاح بلا مصدر صوت مطابق، يرفض بـ`COMMAND_CONFLICT`.
  7. يُدرج صف `conversation_turn_voice_sources` (`USER`، `VOICE_NOTE`، `MACHINE_ASR`، band، `recording_id`،
     `[0, duration_ms)`).
  8. يضبط `committed_turn_id`، ويمسح `transcript_text` ويحتفظ بالـdigest، وتبقى `uncertain_tokens` (§5.4، E11).
- **ما بعده:** `orchestrate` و`establish` بلا تغيير. الـOrchestrator لا يُكرَّر ولا يُعاد تصميمه.

### 4.5 الـband: تصنيف محافظ وصريح الحدود

- **الـband واحد للملاحظة كلها** (D-3، على مستوى الدور).
- **ما يملكه المزود:** ثقة لكل كلمة، بشرط إثبات PC-S5. هي ليست احتمال صحة المعنى، ولا يدّعي العقد أي Calibration.
  العتبات قيم بداية محكومة، لا قياس دقة.

**الخوارزمية** (`apps/api/src/voice/asr-confidence/`؛ دالة نقية مع fixtures):
1. **الكلمات:** نتائج json-v2 من نوع `word`، والبديل الأول. علامات الترقيم مستبعدة.
2. **فشل آمن:** لا كلمات → `NO_SPEECH`. أي كلمة بلا ثقة رقمية في `[0,1]` → `LOW`.
3. **المتوسط:** متوسط مرجّح بمدة الكلمة. `≥ 0.85` → `HIGH`؛ `≥ 0.65` → `MEDIUM`؛ وإلا `LOW`.
4. **قاعدة الكلمات عالية الأثر:** أي كلمة من الفئات أدناه بثقة أقل من `T_HIGH = 0.85` تجعل الـband `LOW` مهما كان المتوسط.
   - **K1 النفي:** «مش»، «مو»، «ما»، «لا»، «لأ»، «مفيش»، «مافيش»، «ليس»، «لم»، «لن»، «غير»، «بدون»، «ولا»؛ وكل كلمة تبدأ
     بـ«م» وتنتهي بـ«ش» بطول 4 أحرف أو أكثر (نمط النفي المصري، مثل «مبحبش»)؛ والإنجليزية: not, no, never, don't,
     doesn't, didn't, isn't, aren't, wasn't, won't, can't, cannot, nothing, nobody.
   - **K2 التغيّر والزمن:** «كنت»، «كان»، «كانت»، «بقيت»، «بقى»، «بقت»، «لسه»، «خلاص»، «دلوقتي»، «حاليا»، «زمان»،
     «سابقا»، «قبل»، «بعد»، «اتغير»، «اتغيرت»؛ والإنجليزية: used, anymore, now, before, after, longer, changed.
   - **K3 أفعال الذاكرة والتصحيح:** «افتكر»، «فاكر»، «احفظ»، «انسى»، «انس»، «امسح»، «احذف»، «شيل»، «صحح»، «عدل»، «غلط»؛
     والإنجليزية: remember, forget, delete, erase, correct, wrong.
   - **K4 الأرقام والتواريخ:** كل كلمة فيها رقم لاتيني أو عربي-هندي؛ وأسماء الأعداد (واحد … عشرة، العشرات، مية/مائة، ألف،
     مليون، one … ten, hundred, thousand)؛ وأسماء الشهور والأيام بالعربية والإنجليزية.
   - **K5 مزج اللغتين:** في نص أغلبه عربي، كل كلمة بحروف لاتينية، والعكس.
5. **التطبيع:** قبل المطابقة، عبر `apps/api/src/memory/arabic-text.ts` الموجود (التشكيل، والتطويل، وصور الألف، والياء).
   القائمة مغلقة في الكود، وتُعرض في السجل، وتعديلها تغيير محكوم.
6. **الكلمات غير المؤكدة (E11):** كل كلمة بثقة أقل من `T_HIGH` تُحفظ مطبّعة ومفردة (حد 64) في `uncertain_tokens`. يستخدمها
   الـDB لمنع تحويل اسم أو صلة مسموعة بثقة منخفضة إلى تسمية شخص.

**ما لا يكشفه أي تصنيف** (يُعلن ولا يُدّعى عكسه):
- **حذف كلمة كاملة من التفريغ،** مثل «مش» لم تُكتب أصلًا. لا ثقة لكلمة غير موجودة.
- **أسماء الأشخاص كفئة.** لا يوجد مصدر موثوق لتمييزها.

**الحمايات التي تغطي هذين الحدين:**
- **المصدر مرئي للنموذج،** مع تحذير صريح من أخطاء النفي والأسماء والأرقام (M-01، M-02).
- **MEDIUM يضيف ولا يغيّر:** لا تصحيح ولا إنهاء ولا معلومات عن آخرين (§4.9.3).
- **الصوت لا ينسى في الخلفية أبدًا،** والنسيان والتعطيل المنطوقان يحتاجان تأكيدًا (§4.9.4).
- **J2:** «اعرض النص» متاح للمستخدم.
- **التصحيح الكتابي** متاح دائمًا.

**العتبات والحدود** تهيئة محكومة بحدود يرفض التطبيق البدء خارجها (نمط P-1):
- `T_HIGH ∈ [0.70, 0.99]`، و`T_MEDIUM ∈ [0.40, T_HIGH)`.
- القيم المعتمدة للبدء: `0.85` و`0.65` (OD-8).

**المرساة والنص:**
- **المرساة:** `[0, duration_ms)`، و`duration_ms` من إثبات مدة مسار الصوت المحلي (§4.6.2)، لا من المزود.
- **النص:** ربط الكلمات كما سُمعت، دون إزالة التردد ودون diarization.
- **حد طول النص:** أكثر من 20000 حرف → `FAILED_FINAL TOO_LONG`، وهو مستبعد عمليًا مع حد المدة.

### 4.6 حالة التفريغ والمحاولات وحدود التكلفة (جديد في `0186`)

**`voice_private.note_transcriptions`**، صف واحد لكل ملاحظة:
- **المفاتيح:** `recording_id` (PK و FK)، `user_id`، `session_id`.
- **`state`:** واحدة من:

  | الحالة | المعنى |
  |---|---|
  | `PENDING` | تنتظر المطالبة |
  | `IN_PROGRESS` | محاولة نشطة |
  | `DELETION_PENDING` | النص محفوظ، ولم تُسجَّل بعد أول محاولة حذف |
  | `READY` | جاهزة للالتزام |
  | `NO_SPEECH` | لا كلام |
  | `HELD_CONSENT` | الموافقة مسحوبة، والمعالجة متوقفة |
  | `FAILED_RETRYABLE` | فشل يقبل إعادة المحاولة |
  | `FAILED_FINAL` | فشل نهائي |
  | `CANCELLED` | ألغيت |
  | `COMMITTED` | التُزمت بدور |

- **العدادات:** `attempts_auto`، `attempts_total`، `next_attempt_at`.
- **العقد:** `lease_owner`، `lease_expires_at`.
- **الفشل:** `failure_class`، وهو فئات بلا محتوى.
- **المدة:** `duration_ms` (مقاسة محليًا).
- **النص ونتائجه:**
  - `transcript_text`: nullable، يُمسح عند الالتزام أو الإلغاء.
  - `transcript_sha256`، `asr_confidence_band`، `uncertain_tokens text[]`.
- **الربط والوقت:** `committed_turn_id` (UNIQUE)، والطوابع الزمنية.

**`voice_private.note_transcription_attempts`**، محاولة لكل استدعاء مزود:
- **الهوية:** `attempt_id` (PK، وهو `call_id` في الدفتر)، `ordinal`، `provider_job_id` (nullable).
- **`attempt_state`:** `SUBMITTING`، `SUBMITTED`، `OUTCOME_UNKNOWN`، `SUCCEEDED`، `FAILED`، `CANCELLED`.
- **`provider_deletion_state`:**

  | الحالة | المعنى |
  |---|---|
  | `NOT_APPLICABLE` | فقط عند رد 4xx قاطع قبل الإنشاء |
  | `PENDING` | الحذف لم يُطلب بعد |
  | `REQUESTED` | قُبل الحذف ولم يُتحقق منه |
  | `PROVIDER_ABSENT` | 404 أو 410 عند الحذف أو التحقق |
  | `RETRYING` | إعادة مجدولة |
  | `UNCONFIRMED` | انتهت المحاولات دون تأكيد |
  | `UNKNOWN_JOB` | محاولة مجهولة بلا معرف |

- **الحذف:** `deletion_attempts`، `next_deletion_at`، `deletion_confirmed_at`.

**القواعد:**
1. **المطالبة مباشرة من `recordings`:** كل ملاحظة `STORED` قابلة للقراءة بلا تفريغ منتهٍ، فلا خطوة enqueue تضيع.
2. **إثبات مدة الصوت قبل أي استدعاء مدفوع (§4.6.2):**
   - المدة من جدول عينات مسار الصوت، لا من `mvhd` وحده.
   - أي تعذر في الإثبات → `FAILED_FINAL` بفئة محددة **دون استدعاء المزود**.
   - المدة المثبتة هي `duration_ms`.
3. **الموافقة والبوابة:** يُعاد التحقق منهما عند المطالبة وعند تسجيل `SUBMITTING`، وعند كل استعلام حالة (§4.7).
4. **محاولة واحدة نشطة لكل ملاحظة.** لا محاولة جديدة ما دامت محاولة سابقة `SUBMITTING` أو `SUBMITTED` أو
   `OUTCOME_UNKNOWN` غير محسومة.
5. **النتيجة المجهولة:** انقطاع أو مهلة بعد بدء إرسال البايتات وقبل رد قاطع يجعل المحاولة `OUTCOME_UNKNOWN`. **لا يُعتبر
   غياب المعرف إثباتًا أن المهمة لم تُنشأ.**
   - **إن ثبت PC-S2:** مطابقة بـ`tracking.reference = attempt_id` (معرف عشوائي بلا بيانات مستخدم):
     - إن وُجدت المهمة، تُتبنى (`SUBMITTED`) وتُستكمل وتُحذف.
     - إن لم توجد في قائمة ثبت اكتمالها، تُحسم `FAILED` وتُحسب من الحدود.
   - **إن لم يثبت PC-S2:**
     - **لا إعادة تلقائية.** حجر 30 دقيقة، ثم تُحسم المحاولة `FAILED` بفئة `UNCERTAIN_SUBMISSION`، وتبقى
       `provider_deletion_state = UNKNOWN_JOB`.
     - تصبح الملاحظة `FAILED_RETRYABLE`، ولا تُعاد إلا بفعل صريح من المستخدم (C-26) ضمن الحد الإجمالي.
     - المحاولة المجهولة تُعدّ في الحدين وفي التكلفة.
6. **الحدود** (OD-8، تهيئة محكومة):
   - 3 محاولات تلقائية للأعطال العابرة (5xx، 429، شبكة قبل الإرسال، مهلة الاستعلام).
   - 5 محاولات إجمالًا، بما فيها محاولات المستخدم والمحاولات المجهولة. بعدها `FAILED_FINAL`.
7. **سقف التكلفة:** حتى 5 محاولات × 10 دقائق، أي 50 دقيقة صوت لكل ملاحظة في أسوأ حال، أو حوالي 0.625 USD بسعر Enhanced
   المعلن. لا يُعتمد على ذلك لأي حساب؛ كل استدعاء `UNPRICED`. البوابة نفسها مفتاح إيقاف التكلفة.
8. **الأعطال الدائمة:** رفض الصيغة أو الملف أو الإعداد → `FAILED_FINAL` فورًا، والمهمة تُحذف إن عُرف معرفها. فشل إثبات المدة
   (§4.6.2) نهائي أيضًا، ولا يُعدّ محاولة مزود لأنه لا يستدعيه.
9. **الإلغاء:** حذف الملاحظة أو انتهاؤها أو محو الحساب أثناء التفريغ → `CANCELLED`، وكل مهمة معروفة تدخل الحذف، ولا دور.
10. **المحو:** وحدة محو الصوت في 0183 تمحو صفوف التفريغ والمحاولات مع الحساب، ويُسجَّل الجديد في إحصاء التغطية.
    `uncertain_tokens` تُمسح أيضًا عند `DELETED` أو `EXPIRED` للتسجيل.

#### 4.6.1 حدود المعدل والتزامن

- **العامل:** يعالج عددًا محدودًا من الملاحظات معًا في كل نسخة API (`VOICE_TRANSCRIPTION_CONCURRENCY`، افتراضيًا 2، حد أقصى 4).
- **المحوّل:** يطبق حدًا لكل نسخة على طلبات المزود. افتراضيًا 2 طلب إنشاء و10 طلبات قراءة أو حذف في الثانية، أقل كثيرًا من
  حدود المزود الموثقة (10 و50).
- **فحص البدء:** يرفض البدء إن تجاوز `عدد النسخ المعلن × الحد` حدود المزود.
- **رد 429:** يُصنف `TRANSIENT RATE_LIMITED`، ويُحترم `Retry-After` إن وُجد.

#### 4.6.2 إثبات مدة مسار الصوت قبل أي استدعاء مدفوع

**لماذا لا يكفي `mvhd`:** `mvhd` مدة عرض معلنة في الحاوية، ويرسل العميل الملف كما يشاء. المدة التي يفك ترميزها أي demuxer قياسي
هي مدة الإطارات المفهرسة في جدول عينات المسار. لذلك:
- **المدة المعتمدة:** عدد إطارات AAC × مدة الإطار من جدول العينات.
- **قيم الحاوية الأخرى** تُستخدم للاتساق فقط، لا كمصدر.

**التنفيذ الفعلي:**
- دالة نقية `proveM4aAudioDuration(reader, byteSize)` في `apps/api/src/voice/m4a/`، بلا مكتبة خارجية ولا ffprobe ولا
  ثنائيات في صورة الخادم، نحو 300 سطر محدودة.
- البايتات تأتي من `VoiceMediaService.readNoteRange` (قراءات Range من المخزن الخاص)، و`byteSize` من `recording_objects.byte_size`.
- لا يُفك ترميز الصوت. يُتحقق من البنية والفهرسة فقط.

**الخطوات، وكل خطوة تفشل مغلقة:**
1. **مسح الصناديق العليا:** يقرأ رؤوس 16 بايت فقط عند كل إزاحة.
   - الصناديق يجب أن تغطي الملف تمامًا، بلا بايتات زائدة.
   - حجم `0` ("حتى النهاية") مسموح لآخر صندوق `mdat` فقط.
   - 16 صندوقًا عليًا على الأكثر.
   - الأنواع المسموحة: `ftyp` (أولًا، وبعلامة من `M4A `، `mp42`، `mp41`، `isom`، `iso2`)، و`moov` واحد، و`mdat` واحد،
     و`free`/`skip`/`wide`.
   - أي `moof` أو `mfra` أو `sidx` أو `styp` أو نوع غير معروف → رفض.
2. **قراءة `moov` كاملًا:** بحد 1 MiB، وإلا رفض.
   - عمق تداخل ≤ 8، و≤ 512 صندوقًا.
   - كل ابن داخل أبيه بلا تداخل، وأحجام 64 بت بلا فيضان.
   - `mvex` (تجزئة) → رفض.
3. **المسار:** `trak` واحد فقط، مع:
   - `hdlr` = `soun`.
   - `stsd` بمدخل واحد `mp4a` يحمل `esds`، فيه `AudioSpecificConfig` بنوع كائن 2 (AAC-LC)، وتهيئة قناة 1 (أحادي)، ومعدل
     عينة في `[8000, 48000]`.
   - مقياس `mdhd` الزمني = معدل العينة.
   - SBR/PS (أنواع 5 و29) أو أي مسار آخر → رفض.
4. **جدول العينات:**
   - `stts` بحد 65536 مدخلًا، وكل `sample_delta` = 1024، عدا آخر مدخل يُسمح أن يكون في `[1, 1024]`.
   - **`duration_ms = ceil(Σ(sample_count × sample_delta) × 1000 / timescale)`**.
   - `stsz`: عدد العينات = مجموع `stts`، وكل عينة في `[1, 768]` بايت (أقصى إطار AAC-LC أحادي 6144 بت).
   - `stsc` + `stco`/`co64`: كل نطاق بايت لكل chunk داخل حمولة `mdat` الوحيدة، مرتبة، بلا تداخل.
   - مجموع أحجام العينات ≤ حمولة `mdat`.
   - البايتات غير المفهرسة في `mdat` ≤ 4 KiB.
5. **الاتساق، بحدود تسامح للتقريب وإطارات التهيئة:**
   - `mdhd` يطابق مدة `stts` ضمن 0.1 ثانية.
   - `tkhd` و`mvhd` كلٌّ ضمن ثانية واحدة منها.
   - `elst` إما غائب، أو مدخل واحد بمعدل 1، و`media_time` في `[0, 4096]` عينة، ومدته ضمن ثانية.
   - غير ذلك → رفض.
6. **الحد:** `0 < duration_ms ≤ 601000` (10 دقائق + ثانية واحدة، حتى يمر تسجيل أوقفه المسجّل عند 10:00).

**فئات الرفض** (كلها `FAILED_FINAL` بلا استدعاء مزود، ورسالة C-29):

| الفئة | المعنى |
|---|---|
| `AUDIO_DURATION_OVER_LIMIT` | مدة الإطارات فوق الحد |
| `AUDIO_CONTAINER_UNSUPPORTED` | تجزئة، أو أكثر من مسار، أو غير AAC-LC، أو غير أحادي، أو علامة أو صندوق غير معروف |
| `AUDIO_CONTAINER_INCONSISTENT` | تعارض `mvhd`/`tkhd`/`mdhd`/`elst` مع `stts`، أو عدد عينات غير متطابق |
| `AUDIO_CONTAINER_TRUNCATED` | الصناديق لا تغطي الملف، أو نطاقات خارج `mdat`، أو حجم `0` في غير موضعه |
| `AUDIO_CONTAINER_LIMIT` | `moov` أكبر من 1 MiB، أو صناديق أو مدخلات أو عمق فوق الحد |

**حدود العمل والذاكرة:**
- **القراءة:** 16 رأسًا × 16 بايت + قراءة `moov` واحدة ≤ 1 MiB. `mdat` لا يُقرأ.
- **المعالجة:** خطية في عدد المدخلات. عشر دقائق بـ48 kHz نحو 28125 إطارًا.
- **الذاكرة:** نحو 1.2 MiB لكل فحص × التزامن المحدود (§4.6.1).

**ما يثبته وما لا يثبته:**
- **يثبت** أن الصوت الذي يفهرسه الملف لا يتجاوز 10 دقائق، وأن الحاوية متسقة وغير مبتورة، وأنها مسار AAC-LC أحادي واحد.
- **لا يثبت** أن الإطارات صوت صالح، لأن فك الترميز ليس عمله. ملف بإطارات تالفة يرفضه المزود (F12).
- **لا يثبت** أن demuxer المزود يتبع الفهرس القياسي. AAC داخل MP4 بلا رؤوس تزامن، فالبايتات غير المفهرسة (≤ 4 KiB) لا تُفك
  كصوت دون الفهرس.
- **حارس لاحق:** إن أبلغ المزود مدة تتجاوز المدة المثبتة بأكثر من ثانية، تُسجَّل فئة `PROVIDER_DURATION_DISAGREEMENT` مع
  إشارة تشغيلية. التشغيل الحي OD-10 (أ) يقارن المدتين على ملفاته (PC-S4).

### 4.7 الموافقة والبوابة في المسار، مع السباقات (OD-4)

| الفعل | البوابة `PERSONAL_VOICE_NOTE` | الموافقة الحالية |
|---|---|---|
| begin / accept (موجود) | begin | begin + accept |
| المطالبة وتسجيل `SUBMITTING` | **نعم** | **نعم** |
| كل استعلام حالة لمهمة جارية | — | **نعم** |
| الالتزام بالدور | **نعم** | **نعم**، بقراءة `FOR SHARE` |
| القراءة والتشغيل والحذف والتصدير والانتهاء والمحو | لا (PO-OPS-17) | لا (PRIV-W) |
| إعادة نتيجة رفع مكتمل (`ALREADY_ACCEPTED`) | لا: لا تُنشئ شيئًا | لا |

**السباقات:**
- **السحب قبل الإرسال للمزود:** تسجيل `SUBMITTING` يقرأ صف الموافقة النشط `FOR SHARE` في معاملته، فلا يُرسل شيء بعد سحب
  مُلتزم. النتيجة `HELD_CONSENT`.
- **السحب بين تسجيل `SUBMITTING` وانتهاء رفع البايتات:** نافذة لا يمكن إغلاقها بقفل، لأن الـHTTP خارج المعاملة. هي محدودة
  ومعلنة. عند أول استعلام بعدها يُكتشف السحب.
- **السحب أثناء تشغيل المهمة لدى المزود:**
  - تُحذف المهمة، أو يُنتظر إنهاؤها ثم تُحذف.
  - **لا يُحفظ أي نص،** وإن كان قد حُفظ قبل اكتشاف السحب يُمسح.
  - تصبح الملاحظة `HELD_CONSENT`، وتُعدّ المحاولة في الحدود.
- **السحب والالتزام متزامنان:** السحب `UPDATE` على صف الموافقة النشط، والالتزام يقرؤه `FOR SHARE`، فيتسلسلان:
  - إن التزم الالتزام أولًا، فالدور قائم بموافقة صحيحة.
  - إن التزم السحب أولًا، يُرد `CONSENT_REQUIRED` ولا دور.
- **لا شيء يُحذف بالسحب.** الملاحظة المقبولة تبقى متاحة للاستماع والحذف والتصدير. إن أُعيدت الموافقة، تعود `HELD_CONSENT`
  إلى `PENDING` ضمن الحدود المتبقية.

### 4.8 حذف مهمة Speechmatics (D2)

**التسلسل:**
1. بعد حفظ النص والـband في قاعدة البيانات (الحالة `DELETION_PENDING`): يستدعي العامل `jobs.remove(jobId)` (§4.10) لكل
   مهمة معروفة المعرف لهذه الملاحظة. المحوّل ينفذ `DELETE /v2/jobs/{id}` بمهلة 10 ثوانٍ.
2. **تُسجَّل نتيجة المحاولة الأولى أيًا كانت،** ثم فقط تنتقل الملاحظة إلى `READY`. القاعدة نفسها قبل `NO_SPEECH`
   و`FAILED_*` و`CANCELLED` و`HELD_CONSENT`: لا تغادر ملاحظة `IN_PROGRESS` قبل تسجيل أول محاولة حذف لكل مهمة معروفة.
3. **الردود، كما يصنفها المحوّل في `RemovalOutcome` و`JobStatus`:**
   - 200 → `REQUESTED`، ثم `jobs.status(jobId)` للتحقق.
   - 404 أو 410 عند الحذف أو التحقق → `ABSENT` → `PROVIDER_ABSENT`.
   - 423 → `LOCKED` → `RETRYING`.
   - 429 أو 5xx أو شبكة أو مهلة → `TRANSIENT` → `RETRYING`.
   - العامل يسجل كل نتيجة عبر `server_record_voice_note_provider_deletion_v1`. المحوّل لا يسجل شيئًا.
4. **جدول إعادة الحذف** (عامل الكنس، مستقل عن الدور): بعد دقيقة، ثم 5 دقائق، ثم 30 دقيقة، ثم ساعتين، ثم 6 ساعات، ثم كل
   12 ساعة حتى اليوم السابع من إنشاء المهمة. بعدها `UNCONFIRMED`، مع عدّاد فئة بلا محتوى وإشارة تشغيلية تُعرض في تقرير
   S8B-08.
5. **المهام المرفوضة والفاشلة والملغاة** تُحذف أيضًا، فهي تحمل الصوت.
6. **`force` لا يُستخدم.** المهمة الجارية التي ترد 423 تُنتظر حتى حالة نهائية ثم تُحذف.

**هل ينتظر الالتزام إثبات الحذف؟** لا.
- ينتظر **تسجيل أول محاولة حذف** فقط. الحذف يُطلب قبل استخدام النص، ولا تتجمد المحادثة.
- إذا تعطل المزود، تفشل المحاولة الأولى خلال 10 ثوانٍ وتُسجَّل `RETRYING`. تصبح الملاحظة `READY`، ويستمر الكنس حتى
  `PROVIDER_ABSENT` أو `UNCONFIRMED`.

**ما يُثبت تقنيًا:**
- طُلب الحذف لكل مهمة معروفة.
- الـAPI لم تعد تقدّم المهمة (`PROVIDER_ABSENT`).
- كل مهمة أُنشئت بمعرف معروف لها سجل محاولة.
- لم يُرسل URL ولا مفتاح، بل البايتات فقط.
- لا webhook يحمل النص خارج النظام.

**ما لا يُثبت تقنيًا:**
- `DELETE` ثم 404 **لا يثبت** إزالة النسخ الاحتياطية أو السجلات الداخلية لدى المزود.
- مهمة `UNKNOWN_JOB` لا يمكن إثبات حذفها، وقد تبقى حتى 7 أيام.
- عدم التدريب وإعدادات حساب الإنتاج والمعالجون الفرعيون والمنطقة وشروط DPA تعاقدية (PC-S7): شرط ملزم قبل أي صوت حقيقي،
  ويخص S8B-08.

**بديل مسجّل وغير معتمد:** الـreal-time API للملفات يعارض §4.6 وD2، فلا يُعاد فتحه.

### 4.9 عقل قنديل على الدور الصوتي

#### 4.9.1 القاعدة العامة

- **مصدر الدور وband الملاحظة يقرؤهما كل Definer كاتب من `conversation_turn_voice_sources` بنفسه.** لا يُقبل مصدر أو
  band يرسله العميل أو TS.
- **قيمة الثقة الرقمية للـband يحددها الـDB، لا المستدعي (E13):**
  - دالة ثوابت `voice_private.machine_asr_memory_confidence_v1(p_band text) RETURNS double precision IMMUTABLE` تعيد 0.90
    لـHIGH و0.75 لـMEDIUM، وNULL لغيرهما.
  - هي قيم P-1 المعتمدة نفسها. تغييرها Migration، أي تغيير محكوم.
  - تهيئة TS الحالية (`MACHINE_ASR_MEMORY_CONFIDENCE_HIGH/_MEDIUM`، `memory-write-evaluator.service.ts:24-52`، الافتراضي
    0.90/0.75 وسقف 0.95) تبقى، لكن الخادم يرفض البدء إن خالفت قيمة الدالة (قراءة عند البدء).
  - **نتيجة معلنة:** S8B-02 سمح بضبط القيمتين بالتهيئة وحدها "بلا تغيير كود" (`:24`). بعد E13 يصبح الضبط Migration للدالة +
    التهيئة نفسها معًا. هذا تعارض مباشر يفرضه البند 4 ("تحت تهيئة محكومة")، لا قرار جديد. القيم المعتمدة نفسها لا تتغير.
- **التطبيق في الكتّاب الثلاثة:**
  - **v4:** ليس فيها معامل ثقة أصلًا. الثقة لكل كتابة صوتية = `machine_asr_memory_confidence_v1(band)` من مصدر الدور.
  - **finalize v2 المعاد إنشاؤه:** لدور صوتي يرفض (`22023 INVALID_MEMORY_SCORE`) أي `p_confidence` لا تساوي ثابت الـband
    تمامًا.
  - **الكاتب الحتمي `background_record_memory_v1`:** يُستبدل شرطه الحالي `p_confidence < 0.95` (`0183:1565-1567`) بشرط المساواة
    نفسه.
  - النتيجة: لا يستطيع أي استدعاء مباشر بصلاحية `service_role` أن يعطي ذاكرة صوتية درجة لا تخص الـband المسجّل للدور، ولا
    أن يغيّر مصدرها.
- **الدور المكتوب لا يتغير سلوكه في أي مسار.**

#### 4.9.2 الكاتب الحتمي `MEMORY_WRITE`

السلوك بلا تغيير، وتغيير واحد ضيق في الـDB (E13):
- HIGH → `MACHINE_ASR` 0.90، وMEDIUM → `MACHINE_ASR` 0.75، وLOW → لا شيء.
- `background_record_memory_v1` يقرأ الـband من مصدر الدور اليوم (`0183:1557-1569`)، لكنه يقبل أي `p_confidence < 0.95`.
  يُعاد إنشاؤه بشرط `p_confidence = machine_asr_memory_confidence_v1(band)`، والباقي سطرًا بسطر كما هو.
- مبرر إدخاله رغم أنه S8B-02: هو نفس ثغرة التزوير المباشر في البند 4، ولا يُغلق البند دونه.
- بعد E4 تصبح الذاكرة دليلًا جديدًا (`FRESH_EVIDENCE_CREATED`)، ثم ارتباط.

#### 4.9.3 Open Understanding v4 (OD-3، E6)

- **Open Understanding لا يُعطَّل للصوت.** يعمل بالنموذج نفسه والسلطات نفسها.
- **الـDB** (`complete_post_response_personal_capture_v4`) يقرر المصدر والثقة والعمليات المسموحة حسب الدور:

| العملية في v4 | دور مكتوب (بلا تغيير) | صوت HIGH | صوت MEDIUM | صوت LOW |
|---|---|---|---|---|
| ذاكرة جديدة عن المستخدم (SELF) | `USER_STATED` 0.80 | `MACHINE_ASR` 0.90 | `MACHINE_ASR` 0.75 | — |
| معلومة عن شخص آخر (OTHER) + تسمية شخص | `USER_STATED` 0.80 | `MACHINE_ASR` 0.90، والتسمية مرفوضة إن احتوت كلمة من `uncertain_tokens` | — | — |
| إعادة تقرير (restate) | نعم | نعم | نعم | — |
| إنهاء (PAST) | نعم | نعم | — | — |
| تصحيح (supersede) | خلف `USER_STATED` 0.80 | خلف `MACHINE_ASR` 0.90 بنسب كامل | — | — |
| نسيان (DELETE) | نعم | **لا أبدًا من الخلفية** | — | — |
| تأكيد كتابي (E9، جديد) | نعم | — | — | — |
| فهرسة وbackfill لذكريات سابقة (slot، temporal، terms) | نعم | نعم | نعم | **نعم** (مستقل عن نص الدور) |
| مصطلحات استرجاع لذكريات هذا الدور | نعم | نعم | نعم | لا يوجد ما يُفهرس |

**لماذا هذا التقسيم:**
- **MEDIUM يضيف عن المستخدم بثقة أقل،** ولا يغيّر حقيقة قائمة، ولا يُنهيها، ولا يحذفها، ولا يكتب عن شخص آخر.
- **HIGH يضيف ويغيّر بنسب كامل،** ولا يحذف.
- **الحذف الدائم من الصوت** يمر فقط عبر أمر صريح مؤكد (§4.9.4).
- **LOW لا يُنتج أثرًا دائمًا من نصه،** مع بقاء backfill المستقل.

**على الدور LOW:**
- يستدعي `PersonalUnderstandingCaptureService` المزوّد **بوضع backfill فقط**، وهو الوضع الموجود: `currentUserText = null`
  و`known` و`recentTurns` فارغة (`deepseek-personal-understanding-capture.provider.ts:138`).
- لا يُرسل نص الدور غير الموثوق.
- الـDB يرفض أي عملية غير الفهرسة من دور LOW، حتى لو استُدعي مباشرة.

**على الدور الصوتي المؤهل:**
- يتلقى المزوّد سطر M-02، الذي يعرّف أصل الرسالة ودرجتها.
- عناصر `known` تحمل مصدرها وعلم التأكيد الكتابي (E5).

**التصحيح وTruth Maintenance:**
- تصحيح HIGH يستخدم `server_supersede_memory_v1` الموجود: السلف `SUPERSEDED` بمصدره الأصلي، والخلف `MACHINE_ASR`،
  وسجل `background_memory_commands` من نوع `CORRECT`.
- L1 تعطي السلف `CORRECTED`، فتتبع الفرضيات القواعد الحالية.
- القاعدتان الموجودتان تبقيان: "رسالة أقدم لا تعيد كلمات مسحوبة" (`SUPERSEDED_BY_LATER_COMMAND`)، و"الأمر الأمامي أولًا".

#### 4.9.4 أوامر الذاكرة المنطوقة (OD-1، E8)

المفسّر الحتمي الحالي يعمل على نص الدور كما هو. ما يتغير هو التنفيذ حسب الـband، ويفرضه الـDB في
`server_finalize_memory_control_turn_v2` المعاد إنشاؤه:

| الأمر | HIGH | MEDIUM | LOW |
|---|---|---|---|
| INSPECT | ينفذ | ينفذ | ينفذ (قراءة فقط) |
| REMEMBER | `REMEMBERED` بمصدر `MACHINE_ASR` 0.90 | `REMEMBERED` بمصدر `MACHINE_ASR` 0.75 | `NOT_HEARD_CLEARLY`، لا تغيير (C-54) |
| CORRECT بهدف وحيد واضح | `CORRECTED`، خلف `MACHINE_ASR` 0.90 | `CORRECTED`، خلف `MACHINE_ASR` 0.75 | `NOT_HEARD_CLEARLY` |
| CORRECT بهدف غامض | التوضيح الموجود (`CLARIFICATION_REQUIRED`، 1–3 خيارات) | كذلك | `NOT_HEARD_CLEARLY` |
| FORGET | **سؤال تأكيد دائمًا** (`CLARIFICATION_REQUIRED` بخيار واحد، نص C-55) | كذلك | `NOT_HEARD_CLEARLY` |
| DISABLE | **سؤال تأكيد دائمًا** (C-56) | كذلك | `NOT_HEARD_CLEARLY` |
| جواب على سؤال توضيح أو تأكيد | يُقبل | لا يُقبل: لا تغيير (C-54) | لا يُقبل (C-54) |

**القواعد:**
- **أفعال الأوامر من فئة K3،** فسماع «امسح» أو «انسى» بثقة أقل من 0.85 يجعل الدور كله LOW (§4.5)، ولا يُنفذ.
- **النسيان والتعطيل المنطوقان لا يُنفذان في الدور نفسه أبدًا.** ينفذهما الجواب التالي فقط: دور مكتوب، أو دور صوتي HIGH، وفق
  قاعدة "الدور التالي مباشرة ومرة واحدة" الموجودة (`0152:478-499`). هذا أشد من شرط الغموض، لأن الحذف لا يُسترد.
- **التصحيح المنطوق الذي يحتاج تأكيدًا** يعرض القديم والجديد معًا (C-57).
  - إن جاء التأكيد مكتوبًا، يُسجَّل تأكيد كتابي على الخلف (E9).
- **الـDB يرفض** أي `REMEMBERED`، أو `CORRECTED`، أو `FORGOTTEN`، أو `DISABLED` من دور LOW، ويرفض أي
  `FORGOTTEN` أو `DISABLED` لأمر مصدره دور صوتي بلا `p_answers_command_id`، ويرفض أي `USER_STATED` لدور صوتي.
- **النتيجة الجديدة `NOT_HEARD_CLEARLY`:** إضافة واحدة إلى قائمة النتائج المسموحة، وفرع في
  `memory_control_commands_shape_check` بلا هدف ولا نتيجة ولا خيارات. الرد حتمي (C-54)، فلا يدّعي الرد تغييرًا لم يحدث.

#### 4.9.5 التأكيد الكتابي بعد معلومة صوتية (OD-2، E9)

**المشكلة المثبتة:**
- `REMEMBER` مكتوب لحقيقة موجودة بمصدر `MACHINE_ASR` يرد اليوم `ALREADY_REMEMBERED` دون أي أثر (`0152:533-541`).
- مسار Open Understanding يحوّل المكافئ إلى إعادة تقرير فقط.
- النتيجة: التأكيد البشري المكتوب يضيع.

**لماذا لا يُستخدم مسار `RECONFIRMED`/supersede الموجود:** إحلال الذاكرة الصوتية بخلف مكتوب يجعل السلف `SUPERSEDED`، وL1
تعطيه `CORRECTED` (`0152:886`)، وهو taint لا يُرفع (قاعدة CC-M3′). أي فرضية يدعمها الدليل الصوتي ستُحجب `REVIEW_PENDING`
أو `NO_REMAINING_SUPPORT` لمجرد أن المستخدم **أكّد** المعلومة. هذا يُضعف الفهم بدل أن يقويه، فيُرفض.

**الآلية المعتمدة: سجل تأكيد إضافي لا يمس الذاكرة.**
- **الجدول:** `public.memory_typed_confirmations`:
  - الأعمدة: `memory_id`، `user_id`، `source_turn_id`، و`basis ∈ {EXPLICIT_MEMORY_COMMAND, MODEL_ASSISTED_CONFIRMATION}`،
    و`command_id` أو `execution_id`، و`confirmed_at`.
  - UNIQUE على (`memory_id`، `source_turn_id`).
  - FK إلى `memories` مع `ON DELETE CASCADE`، وRLS قراءة للمالك، والكتابة لـ`service_role` عبر الـDefiners فقط.
- **شروط الكتابة (يفرضها الـDB):**
  - الذاكرة `ACTIVE` للمالك، ومصدرها `MACHINE_ASR`، وأُنشئت قبل الرسالة.
  - دور التأكيد **مكتوب** (بلا مصدر صوت).
  - لا أمر نسيان أو تصحيح لاحق لها.
- **ما يتغير:** وجود السجل فقط. يظهر للنموذج كعلم `confirmedByTyping: true` بجوار `source: MACHINE_ASR` (M-01).
- **ما لا يتغير:**
  - مصدر الذاكرة وثقتها ونصها (المصدر التاريخي لا يُعاد كتابته).
  - لا ذاكرة مكررة.
  - لا `USER_CONFIRMED`.
  - لا أهلية جديدة لـMatching (0154 يبقى بقرار بشري لكل بند).

**طريقا الاعتراف، وكلاهما موجود:**
1. **أمر `REMEMBER` مكتوب** يجد مكافئًا `MACHINE_ASR`: يبقى `ALREADY_REMEMBERED`، ويُضاف سجل تأكيد بأساس
   `EXPLICIT_MEMORY_COMMAND`. يحدث ذلك أيضًا عند تأكيد مكتوب لتصحيح منطوق (C-57).
2. **Open Understanding على دور مكتوب:**
   - مصفوفة جديدة `p_confirmed_memory_ids` (حد 3) لعناصر `known` التي أكدها المستخدم صراحة (M-03)، فيُضاف سجل بأساس
     `MODEL_ASSISTED_CONFIRMATION`، وتُحسب إعادة تقرير.
   - الصياغة العادية المكررة تبقى إعادة تقرير فقط.

**الاختباران الإلزاميان (A22):**
- **صياغة عادية لا ترقّي:** حقيقة صوتية ثم إعادة قولها كتابة → إعادة تقرير أو `EQUIVALENT_EXISTS`، بلا سجل تأكيد، والمصدر
  `MACHINE_ASR`.
- **تأكيد صريح يُعترف به:** حقيقة صوتية ثم تأكيد صريح مكتوب، بأمر أو بعنصر `confirmed` من المزوّد → سجل تأكيد. المصدر
  `MACHINE_ASR` بلا تغيير، ولا ذاكرة ثانية.

**التعارض:** إن كتب المستخدم عكس المعلومة، فهذا تصحيح، والمسارات الحالية للتصحيح والسبق الزمني وTruth Maintenance هي
المرجع. سجل التأكيد لا يمنع تصحيحًا أو نسيانًا لاحقًا، ويُمحى مع الذاكرة.

**حد معلن:**
- **ما يُثبت مجانًا:** سلوك الخادم بمزوّد وهمي.
- **ما يحتاج استدعاءً مدفوعًا:** دقة النموذج الحقيقي في التمييز بين التأكيد والصياغة العادية، وهو اختبار DeepSeek منفصل
  (PC-D، §8.4) لا يعتمد عليه أي معيار قبول.
- **الخطأ المحتمل:** علم تأكيد زائد على ذاكرة صوتية، ولا ترقية مصدر ولا أهلية جديدة.

#### 4.9.6 Fresh Evidence والفرضيات وصورة المعرفة

- **E1/E2:** `MACHINE_ASR` يدخل L2 وL1 معًا، فيبقى الثابت L2 ⊆ CURRENT.
- **E7:** الدور LOW لا يغذي توليد الفرضيات ولا استخراج النية.
- **E10:** صورة المعرفة الشخصية (CORE/CURRENT) تشمل ذكريات `MACHINE_ASR`، ويصل مصدرها إلى النموذج. دون ذلك يعرف قنديل ما
  كُتب أكثر مما قيل، وهذا يخالف المبدأ الحاكم.
- **E5:** المصدر والتأكيد يصلان إلى **كل** حدود النموذج:
  1. سياق ذاكرة الرد الأمامي.
  2. `known` لـOpen Understanding.
  3. أصل رسالة Open Understanding الحالية.
  4. مولّد الفرضيات.
  5. الارتباط.
  6. النية.

### 4.10 واجهة دورة مهمة Batch بين العامل والمحوّل (BLOCKER-2)

#### 4.10.1 لماذا منفذ جديد، وما يبقى من `SpeechRecognitionAdapter`

- **المنفذ الحالي لا يكفي للـBatch الدائم.** `SpeechRecognitionAdapter.transcribe` (`speech-recognition.adapter.ts:64`) نداء
  واحد يستهلك الصوت ويعيد المقاطع. لا يكشف معرف المهمة، فلا يبقى شيء بعد انهيار، ولا استعلام ولا حذف لاحقًا. هذا يناقض D2
  وD4.
- **التغيير المحكوم المعلن:** منفذ ثانٍ `BatchTranscriptionJobs` في وحدة المنافذ نفسها (`apps/api/src/voice/`)، وهو النصف
  الدائم لعائلة منافذ ASR. يبقى منطق المزود خلف تجريد (AGENTS §4).
- **`SpeechRecognitionAdapter` يبقى بايتًا ببايت بلا تغيير،** ومعه `FakeSpeechRecognitionAdapter` واستخدامه في
  `voice-media.spec.ts:282-289`. يبقى منفذ البث لـS8B-05.
- **لا يُربط `SPEECH_RECOGNITION_ADAPTER` إنتاجيًا في S8B-03،** ولا يستدعي أي مسار إنتاجي `transcribe`.
- **تعليق موثق في المنفذ:** "`transcribe` غير دائم؛ الـBatch الإنتاجي يمر عبر `BatchTranscriptionJobs`".
- **التزام S8B-02 §11.8** (ربط Speechmatics خلف تجريد ASR لـS8B-03) يتحقق بهذا المنفذ، ويُسجَّل ذلك في السجل والتعديل المحكوم.

#### 4.10.2 العقد (TypeScript contract sketch)

```ts
// apps/api/src/voice/batch-transcription-jobs.port.ts  (port only: no network, no env, no provider name in values)
export const BATCH_TRANSCRIPTION_JOBS = Symbol('BATCH_TRANSCRIPTION_JOBS');

/** Opaque provider job identity: the worker stores it, never parses it; never logged. */
export type ProviderJobId = string & { readonly __brand: 'ProviderJobId' };

export interface BatchSubmitRequest {
  readonly audio: AsyncIterable<Buffer>;     // read by the worker through VoiceMediaService; no key, no URL
  readonly byteSize: number;                 // exact, from recording_objects.byte_size
  readonly contentType: 'audio/mp4';
  readonly language: 'ar_en';
  readonly reference: string;                // = attempt_id (random UUID, no user data) -> tracking.reference
  readonly signal: AbortSignal;              // ends THIS call only; never cancels the durable process
}

export type BatchFailure =
  | 'UNSUPPORTED_AUDIO' | 'CONFIG_REJECTED' | 'TOO_LARGE' | 'AUTH'        // permanent
  | 'RATE_LIMITED' | 'UNAVAILABLE' | 'TIMEOUT' | 'NETWORK';               // transient

export type SubmitOutcome =
  | { readonly kind: 'CREATED'; readonly jobId: ProviderJobId }
  | { readonly kind: 'REJECTED'; readonly failure: Extract<BatchFailure, 'UNSUPPORTED_AUDIO' | 'CONFIG_REJECTED' | 'TOO_LARGE' | 'AUTH'> }
  | { readonly kind: 'NOT_SENT'; readonly failure: Extract<BatchFailure, 'RATE_LIMITED' | 'UNAVAILABLE' | 'NETWORK'> } // proven: no byte left
  | { readonly kind: 'UNKNOWN' };   // bytes may have left and no decisive answer arrived: never treated as "not created"

export type JobStatus =
  | { readonly kind: 'RUNNING' } | { readonly kind: 'DONE' }
  | { readonly kind: 'FAILED'; readonly failure: BatchFailure }
  | { readonly kind: 'ABSENT' }                                   // 404 / 410: the API no longer serves the job
  | { readonly kind: 'TRANSIENT'; readonly failure: BatchFailure };

export interface RecognizedWord {
  readonly text: string;
  readonly confidence: number | null;   // provider-reported, NOT a probability of meaning; null when absent (-> LOW)
  readonly startMs: number; readonly endMs: number;
}

export type FetchOutcome =
  | { readonly kind: 'RESULT'; readonly words: readonly RecognizedWord[]; readonly providerDurationMs: number | null }
  | { readonly kind: 'MALFORMED' } | { readonly kind: 'ABSENT' }
  | { readonly kind: 'TRANSIENT'; readonly failure: BatchFailure };

export type RemovalOutcome =
  | { readonly kind: 'REQUESTED' } | { readonly kind: 'ABSENT' } | { readonly kind: 'LOCKED' }
  | { readonly kind: 'TRANSIENT'; readonly failure: BatchFailure };

export type FindOutcome =
  | { readonly kind: 'FOUND'; readonly jobId: ProviderJobId }
  | { readonly kind: 'NOT_FOUND_IN_COMPLETE_LISTING' }
  | { readonly kind: 'UNSUPPORTED' }                              // default until PC-S2 is proven
  | { readonly kind: 'TRANSIENT'; readonly failure: BatchFailure };

export interface BatchTranscriptionJobs {
  readonly provider: 'SPEECHMATICS';
  submit(request: BatchSubmitRequest): Promise<SubmitOutcome>;
  status(jobId: ProviderJobId, signal: AbortSignal): Promise<JobStatus>;
  fetchResult(jobId: ProviderJobId, signal: AbortSignal): Promise<FetchOutcome>;
  remove(jobId: ProviderJobId, signal: AbortSignal): Promise<RemovalOutcome>;
  findByReference(reference: string, signal: AbortSignal): Promise<FindOutcome>;
}
```

**قواعد المنفذ:**
- كل طريقة **لا ترمي استثناءً لنتيجة متوقعة.** الاستثناء يعني خلل برمجة فقط، ويعامله العامل كـ`TRANSIENT`.
- المحوّل **لا يحفظ حالة دائمة،** ولا يعيد المحاولة داخليًا لـ`submit`. يجوز له إعادة واحدة داخلية لـ`status` و`remove`
  و`fetchResult` على أخطاء الشبكة فقط، لأنها قراءات أو عمليات لا تضر إعادتها.
- `findByReference` يعيد `UNSUPPORTED` ما لم تُفعَّل التهيئة `SPEECHMATICS_RECONCILE_BY_REFERENCE=true`. لا تُفعَّل إلا بعد
  إثبات PC-S2.
- **الـband ليس عمل المحوّل.** يعيد ثقة الكلمات كما أبلغها المزود، ويحسب الـband `asr-confidence` في قنديل (§4.5). هذا تمييز
  معلن عن نص منفذ S8B-02، الذي يطلب "band لا احتمال": الكلمات هنا قيم المزود الخام، ولا يُعرض أي منها احتمالًا.

#### 4.10.3 من يملك ماذا

| المسؤولية | المالك الوحيد |
|---|---|
| HTTP إلى Speechmatics، والمصادقة، وmultipart المتدفق، وتحليل json-v2، وتصنيف الردود، وحد المعدل لكل نسخة | `SpeechmaticsBatchJobsAdapter` (`apps/api/src/voice/speechmatics/`)، والملفات الوحيدة المسموح لها `fetch` و`process.env` (عبر خدمة التهيئة) في `voice/` |
| التسلسل، والمطالبة والعقد، والاستئناف، وحدود المحاولات والحجر، والقرار بعد كل نتيجة، وكنس الحذف | `VoiceNoteTranscriptionWorker` (`apps/api/src/voice/`)، وهو المستدعي الإنتاجي الوحيد لـ`BATCH_TRANSCRIPTION_JOBS` |
| `provider_job_id`، و`attempt_state`، و`provider_deletion_state`، والطوابع | `voice_private.note_transcription_attempts` عبر Definers `0186` |
| قراءة صوت الملاحظة | `VoiceMediaService.openNoteForTranscription` / `readNoteRange` (المالك الوحيد لأوامر التسجيل والمخزن الخاص) |
| الربط | `voice.module.ts` يربط `BATCH_TRANSCRIPTION_JOBS` بالمحوّل فقط عند وجود المفتاح؛ دونه لا يُربط، والعامل متعطل |

#### 4.10.4 تسلسل الاستدعاءات لمحاولة واحدة

```text
worker: claim(recording) ─────────────────────────── DB  (lease 120 s, renewed while working)
worker: proveM4aAudioDuration(readNoteRange) ─────── no provider
worker: begin_ai_provider_call_v3 + server_begin_voice_note_submission_v1 ─ DB  (SUBMITTING, consent FOR SHARE)
worker: jobs.submit({audio: openNoteForTranscription(...), reference: attemptId, signal: callSignal})
   CREATED  ─► server_record_voice_note_submission_v1(jobId)            ─ DB (SUBMITTED)
   NOT_SENT ─► record_failure(transient) ─► next_attempt_at (auto, within 3)
   REJECTED ─► record_failure(permanent) ─► FAILED_FINAL
   UNKNOWN  ─► server_record_voice_note_submission_v1(unknown)          ─ DB (OUTCOME_UNKNOWN, §4.6 rule 5)
loop: jobs.status(jobId) with back-off 2 s → 30 s, total ≤ 15 min; consent re-read each round (§4.7)
   DONE ─► jobs.fetchResult(jobId) ─► classify (§4.5) ─► server_record_voice_note_transcript_v1 ─ DB (DELETION_PENDING)
worker: jobs.remove(jobId) for every known job id ─► server_record_voice_note_provider_deletion_v1 ─ DB (READY / final)
worker: settle_ai_provider_call_v2
sweeper: server_list_voice_note_deletions_due_v1 ─► jobs.remove / jobs.status ─► record ─ DB (until ABSENT / UNCONFIRMED)
```

#### 4.10.5 `AbortSignal`

- كل استدعاء للمنفذ يأخذ `AbortSignal.any([workerShutdown, AbortSignal.timeout(perCall)])`.
- **المهلات:**
  - `submit`: 60 ثانية + زمن الرفع عند 64 KB/s للحجم المعلن، وحد أقصى 8 دقائق.
  - `status`، و`fetchResult`، و`remove`، و`findByReference`: 10 ثوانٍ لكل منها.
- **إلغاء `submit` بعد أول بايت أُرسل** يعيد `UNKNOWN`، لا `NOT_SENT`. المحوّل يعرف أن الطلب بدأ الإرسال، ويعيد `NOT_SENT`
  فقط حين يفشل قبل أي بايت جسم، مثل DNS أو الاتصال أو حد المعدل المحلي.
- **الإشارة تنهي النداء فقط.** إيقاف الخدمة لا يغيّر الحالة الدائمة، والعقد ينتهي فيستأنف عامل آخر من آخر أثر (§4.3).

#### 4.10.6 الـFakes

- **`FakeSpeechRecognitionAdapter` بلا تغيير.**
- **جديد:** `apps/api/src/voice/testing/fake-batch-transcription-jobs.ts`، حتمي وللاختبار فقط، لا تركّبه أي وحدة (حارس
  S8B-02 القائم). يحتوي:
  - سيناريو نتائج لكل طريقة.
  - عدّادات استدعاء لكل طريقة، وهي أساس إثبات "لا إعادة تفريغ".
  - نقاط حقن: `UNKNOWN` بعد استهلاك الصوت، وانهيار قبل أو بعد كل تسجيل في الـDB، و`LOCKED`، و`ABSENT`، و`TRANSIENT`.
  - إعادة استخدام صيغة سيناريو الكلمات.
- **المحوّل الحقيقي** يُختبر ضد خادم HTTP وهمي على loopback في spec خاص به: تصنيف الردود، وmultipart المتدفق، و`UNKNOWN`
  بعد الإرسال، وحد المعدل، و`Retry-After`.

#### 4.10.7 لا مسار شبكة ثانٍ

إعادة تثبيت حارس S8B-02 (§5.8):
- `fetch(` و`process.env` مسموحان في `apps/api/src/voice/speechmatics/**` وحده، وممنوعان في بقية `voice/`، بما فيها العامل
  وملف المنفذ.
- اسم المزود خارج `voice/` يبقى ممنوعًا.
- لا SDK للمزود في `package.json`.
- اختبار إضافي: لا ملف خارج `voice/speechmatics/` يستورد منه، عدا `voice.module.ts`.

---

## 5. Controlled Amendments

**نطاق التعديل:**
- **Migration واحدة:** `0186_s8b_03_personal_voice_notes_v1.sql`.
- **وحدة استبدال:** `database/voice-notes-0186-substitutions.mjs` بنمط 0183. كل جسم يُعاد إنشاؤه = جسمه الأصلي +
  تعديلات معلنة بدقة، ويفشل الفحص عند أي فرق غير معلن.
- **وثيقة التعديل المحكوم:** `QANDEEL_S8B-03_MACHINE_ASR_FRESH_EVIDENCE_CONTROLLED_AMENDMENT_v1.0.md` بجوار تعديل
  S8B-01، ويُلحق بعقد الصوت §4.2.

### 5.1 حالة التفريغ وDefiners الخاصة به

- **الجداول:** جدولا §4.6، مع RLS بلا سياسات، وسحب كل الصلاحيات، وتسجيلهما في إحصاء المحو.
- **الـDefiners** (`service_role` فقط):

  | الـDefiner | الغرض |
  |---|---|
  | `server_claim_voice_note_transcription_v1` | مطالبة بعقد، مع إعادة فحص البوابة والموافقة |
  | `server_begin_voice_note_submission_v1` | تسجيل `SUBMITTING` مع قراءة الموافقة `FOR SHARE` |
  | `server_record_voice_note_submission_v1` | `provider_job_id`، أو `OUTCOME_UNKNOWN` |
  | `server_record_voice_note_transcript_v1` | النص والـband والكلمات غير المؤكدة، مرة واحدة وidempotent، → `DELETION_PENDING` |
  | `server_record_voice_note_provider_deletion_v1` | نتيجة كل محاولة حذف؛ أول نتيجة تنقل إلى `READY` أو الحالة النهائية |
  | `server_record_voice_note_transcription_failure_v1` | فئة الفشل والانتقال |
  | `server_hold_voice_note_for_consent_v1` | `HELD_CONSENT` ومسح النص إن وُجد |
  | `server_retry_voice_note_transcription_v1` | إعادة يطلبها المستخدم ضمن الحد |
  | `server_read_voice_note_status_v1` | الحالة للمالك |
  | `server_list_session_pending_voice_notes_v1` | المقبولة غير الملتزمة لجلسة، للاستعادة |
  | `server_read_session_voice_turns_v1` | دور → تسجيل/توفّر/مدة للسجل، بلا مفتاح |
  | `server_read_my_voice_note_capability_v1` | البوابة للعميل |
  | `server_list_voice_note_deletions_due_v1` | قائمة الحذف المستحق للكنس |

- **لماذا لا أضيق؟** الدفتر محاسبي ولا يحمل نصًا ولا حالة إعادة، والذاكرة تُفقد عند الانهيار، وهذا يخالف D4.
- **القراءة للتفريغ** لا تحتاج Definer جديدًا: `server_claim_voice_note_transcription_v1` يعيد `recording_id` و`storage_key`
  و`byte_size` للعامل (`service_role`)، و`VoiceMediaService` يقرأ الكائن بالمفتاح كما يفعل التشغيل اليوم.
- **حذف `provider_job_id`:** يبقى في الصف حتى انتهاء الكنس، ثم يُمسح مع النص عند المحو (§4.8). لا يُعرض للعميل ولا يُسجَّل
  في السجلات.

### 5.2 إصلاح إعادة رفع ملاحظة مقبولة (BLOCKER-1)

**القرار: يبقى التوقيع v1 كما هو، بلا v2 ولا DROP ولا قراءة جديدة.**

**الحقيقة المقيدة من الكود:**
- `server_begin_voice_note_upload_v1(p_user_id, p_session_id, p_command_id, p_byte_size)` يعيد `(outcome, recording_id,
  storage_key, upload_deadline)` فقط (`0183`). لا عمود فيه لـ`accepted_at` أو `retention_expires_at`.
- `server_accept_voice_note_v1(p_user_id, p_recording_id, p_byte_size)` يعيد `(outcome, accepted_at, retention_expires_at)`.
  لتسجيل `STORED` يعيد `'ACCEPTED'` والقيم **المخزنة** دون أي كتابة (`0183:2439-2442`). هذا القبول المتكرر مثبت اليوم
  ("A completed operation stays safely retryable"، `verify-migration-0183.mjs:858-859`)، ويعمل حتى بعد سحب الموافقة.
- `uploadNote` (`voice-media.service.ts:105-146`) يحوّل كل نتيجة غير `BEGUN` إلى `notFound()`، وهذا سبب الملاحظة المكررة.

**التغيير في SQL:** `CREATE OR REPLACE` لـ`server_begin_voice_note_upload_v1` بالتوقيع نفسه، فتبقى الصلاحيات (`service_role`
فقط). فرع واحد داخل كتلة `FOUND` الموجودة، وهي تسبق فحص ملكية الجلسة والبوابة والموافقة والحجم اليوم:

```sql
-- 0183:2377-2391 today: IF FOUND THEN  IF ..PENDING_UPLOAD..no consent -> CONSENT_REQUIRED
--                                      ELSIF ..PENDING_UPLOAD.. -> BEGUN
--                                      ELSE  CASE owner -> UNAVAILABLE, other -> COMMAND_CONFLICT
-- 0186 inserts ONE ELSIF before that ELSE, and narrows the ELSE's owner case (table below):
    ELSIF v_existing.user_id = p_user_id AND v_existing.session_id = p_session_id
       AND v_existing.recording_kind = 'VOICE_NOTE' AND v_existing.recording_state = 'STORED'
       AND clock_timestamp() < v_existing.retention_expires_at
       AND EXISTS (SELECT 1 FROM voice_private.recording_objects o
                    WHERE o.recording_id = v_existing.id AND o.byte_size = p_byte_size) THEN
      RETURN QUERY SELECT 'ALREADY_ACCEPTED'::text, v_existing.id, NULL::text, NULL::timestamptz;
    ELSE
      RETURN QUERY SELECT CASE WHEN v_existing.user_id <> p_user_id THEN 'COMMAND_CONFLICT'
                               WHEN v_existing.session_id <> p_session_id THEN 'COMMAND_CONFLICT'
                               WHEN v_existing.recording_state = 'STORED'
                                    AND clock_timestamp() < v_existing.retention_expires_at THEN 'COMMAND_CONFLICT' -- size differs
                               ELSE 'UNAVAILABLE' END,
                          NULL::uuid, NULL::text, NULL::timestamptz;
```

- المحو الحكومي للحساب يحذف صفوف التسجيل داخل معاملته (`0183:369-385`)، فلا توجد حالة "محو مستحق" على صف حي تحتاج
  شرطًا إضافيًا.

- **معاني الحقول لا تتغير:** `recording_id` هو التسجيل نفسه. `storage_key` و`upload_deadline` يعودان NULL لأنه لا رفع.
  لا يُرسل أي تاريخ في حقل يعني شيئًا آخر.
- **قيمة نتيجة جديدة فقط:** `ALREADY_ACCEPTED`، ومستدعيها الوحيد `VoiceMediaService`.

**الفروع:**

| الحالة | النتيجة |
|---|---|
| المالك نفسه، والجلسة نفسها، و`STORED`، وصالح، والحجم نفسه | `ALREADY_ACCEPTED` (جديد) |
| مستخدم آخر | `COMMAND_CONFLICT` كما اليوم، دون أي بيانات عن التسجيل |
| المالك نفسه بجلسة أخرى، أو حجم مختلف | `COMMAND_CONFLICT` (جديد، بدل `UNAVAILABLE`): لا إعادة استخدام هوية قديمة لمحتوى أو سياق مختلف، والقيمة موجودة في التوقيع اليوم |
| `DELETED` أو `EXPIRED` أو `DISCARDED`، أو `STORED` انتهت مدته أو استحق محوه | `UNAVAILABLE` كما اليوم: لا إحياء |
| `PENDING_UPLOAD` | المنطق الحالي بلا تغيير (`CONSENT_REQUIRED` عند السحب، و`BEGUN`) |
| لا تسجيل للأمر | المسار الحالي كاملًا، بفحص البوابة والموافقة: لا تسجيل جديد دونهما |

**التغيير في الخدمة** (`voice-media.service.ts` و`voice-media.repository.ts`):
1. `BeginNoteRow.outcome` يُقرأ كاتحاد صريح يضم `ALREADY_ACCEPTED`. لا تغيير في `AcceptNoteRow`.
2. على `ALREADY_ACCEPTED`:
   - يُصرف جسم الطلب دون تخزين (`request.resume()` حتى النهاية، بحد Content-Length نفسه). لا `putStream`.
   - يُستدعى `repository.acceptNote(userId, recordingId, byteSize)` الموجود، أي فرع `STORED` للقراءة فقط في accept v1، بنطاق
     المالك.
   - إن كانت النتيجة `ACCEPTED` و`retention_expires_at > now`، يُعاد الجواب بالشكل نفسه تمامًا: `{outcome:'ACCEPTED',
     recordingId, acceptedAt, availableUntil}`، وهي القيم المخزنة نفسها التي أعادها القبول الأول.
   - غير ذلك، أي سباق مع حذف أو انتهاء بين النداءين: `notFound()`، و**لا `discard` أبدًا** لأن التسجيل ليس لهذا الطلب.
3. لا تغيير في فرع `BEGUN`، ولا في `discard` (`:289-291`)، ولا في الاحتفاظ.

**لماذا هذا هو الأضيق؟**
- v2 يحتاج نسخة جديدة وتحديث المستدعين، وتعيش v1 بجانبها بلا مستدعٍ أو تُحذف بلا ضرورة.
- قراءة منفصلة "ابحث بالأمر" تضيف Definer ومسار تفويض ثانيًا.
- الحل هنا قيمة نتيجة واحدة في دالة قائمة، وإعادة استخدام قراءة مثبتة.

**الأمان:**
- لا تسرّب بين المستخدمين: مستخدم آخر يتلقى `COMMAND_CONFLICT` قبل أي قراءة، وaccept v1 يتحقق من الملكية مرة ثانية.
- لا رفع ثانٍ، ولا تغيير في `retention_expires_at` لأن accept v1 لـ`STORED` لا يكتب.
- لا تجاوز للموافقة: الإعادة لا تنشئ تسجيلًا، وهذا مطابق لسلوك القبول المتكرر المثبت في 0183.

**الإثبات:**
- **SQL مباشر (verify-0186 V-R1…R7):**
  - V-R1: إعادة begin لأمر `STORED` تعيد `ALREADY_ACCEPTED` والمعرف نفسه وNULL في الحقلين، ثم accept v1 يعيد
    `accepted_at` و`retention_expires_at` مطابقين بالبايت للقبول الأول. يفشل على 0185.
  - V-R2: مستخدم آخر بالأمر نفسه → `COMMAND_CONFLICT` بلا معرف.
  - V-R3: جلسة أخرى → `COMMAND_CONFLICT`. V-R4: حجم مختلف → `COMMAND_CONFLICT`.
  - V-R5: `DELETED`/`EXPIRED`/`DISCARDED` و`STORED` منتهٍ → `UNAVAILABLE`.
  - V-R6: الإعادة بعد سحب الموافقة أو تعطيل البوابة → `ALREADY_ACCEPTED` بلا أي صف جديد، وأمر جديد → الرفض الحالي.
  - V-R7: عدد الصفوف في `recordings` و`recording_objects` و`retention_expires_at` بلا تغيير بعد الإعادة.
- **spec الخدمة (jest):** begin يعيد `ALREADY_ACCEPTED` → لا `putStream`، ولا `deleteRecording`، واستدعاء `acceptNote`
  واحد، والجواب يساوي جواب الرفع الأول بالعمق. حالة السباق (`acceptNote` → `UNAVAILABLE`) → 404 بلا `discard`.

### 5.3 الـDefiner الذري للدور

- **جديد:** `server_commit_voice_note_turn_v1` (§4.4).
- **مبرر رفض البدائل:**
  - توسيع `create_user_conversation_turn` يمنح رمز المستخدم كتابة مصدر الصوت، ويكسر default-deny.
  - الخطوتان مع حارس حالة تتركان نافذة دور يتيم.
- **`server_attach_turn_voice_source_v1` يبقى بلا تغيير** للمكالمة (S8B-05).

### 5.4 تعديل العقل المحكوم (D1 + R1)

| # | التغيير | الموضع | لماذا هو الأضيق |
|---|---|---|---|
| E1 | `MACHINE_ASR` في بوابة L2 (الخطوة B) مع بقاء `SELF` و`DERIVED_INSIGHT` والتكرار وحد 64 | إعادة إنشاء `canonical_eligible_memory_ids_v1` | كل القراء يمرون بها |
| E2 | توسيع L1 بالتوازي (CURRENT وNOT_SELF وUNATTRIBUTED) | إعادة إنشاء `personal_evidence_standing_v1` | دونه يُحجب ما يدعمه دليل صوتي فقط، ويُكسر L2 ⊆ CURRENT |
| E3 | أنواع TS والإسقاط ومدقق الارتباط تقبل `MACHINE_ASR` | `evidence.types.ts:21`؛ `evidence.service.ts:62,77`؛ `…association.provider.ts:48` | مرآة E1 |
| E4 | حذف سطر الـSKIP | `enrichment.service.ts:133-135` | السطر الذي ينشئ الفجوة |
| E5 | المصدر و`confirmedByTyping` في حمولة الحدود الستة (§4.9.6)، وM-01 في كل prompt يستقبل ذاكرة، وM-02 لرسالة Open Understanding الصوتية | المولّد `:111`؛ الارتباط؛ النية؛ `deepseek-personal-understanding-capture.provider.ts:79`؛ مُصيِّر `ModelRouterMemoryContext` للرد الأمامي (يحدده CP1 ويثبت وصول `source`) | يحقق "لا يُعامل كنص مكتوب" عند حدود النموذج، بلا أنواع دليل جديدة |
| E6 | **Open Understanding v4:** دالة `complete_post_response_personal_capture_v4` = جسم v3 + قراءة مصدر الدور + مصفوفة العمليات حسب الـband (§4.9.3) + الثقة من `machine_asr_memory_confidence_v1(band)` داخل الـDB، **بلا أي معامل ثقة** (E13) + `p_confirmed_memory_ids`. **v3 يُعاد إنشاؤه غلافًا** يستدعي v4 بقائمة تأكيد فارغة، فيرفض أي كتابة غير مسموحة لدور صوتي عند استدعائه مباشرة. شكل النتيجة v3 بلا تغيير (المؤكدة ضمن `updatedMemoryIds`) | `0186`؛ `personal-understanding-capture.service.ts`؛ `post-response-intelligence.repository.ts:47` | يحفظ كل سلطات v3 ويضيف حدًا واحدًا. البديل، تعطيل الصوت، رفضه PO |
| E7 | الدور LOW لا يغذي توليد الفرضيات ولا النية (`NOT_ELIGIBLE`) | الموزّع `:119` وسلطة النية | الفرضية أثر فهم دائم |
| E8 | **Memory Control المنطوق:** إعادة إنشاء `server_finalize_memory_control_turn_v2` بقراءة مصدر الدور، والمصدر حسب الـband، و`p_confidence` يجب أن **تساوي** ثابت الـband (E13) وإلا `22023`، ورفض LOW، وتأكيد إلزامي للنسيان والتعطيل، والنتيجة `NOT_HEARD_CLEARLY`، وقبول الجواب الصوتي من HIGH فقط (§4.9.4)؛ + `memory-control.service.ts` و`.copy.ts` | `0152:413-…` | يستخدم مسار التوضيح الموجود (خيار واحد، `0152:242`؛ `memory-control.copy.ts:135-140`)، ويحل محل انحراف S8B-02 رقم 8 |
| E9 | **التأكيد الكتابي:** جدول `memory_typed_confirmations`؛ فرع في REMEMBER لمكافئ `MACHINE_ASR`؛ تأكيد التصحيح المنطوق؛ `p_confirmed_memory_ids` في v4 (§4.9.5) | `0186`؛ `0152:517-560` | سجل إضافي بلا إحلال ولا taint |
| E10 | صورة المعرفة تشمل `MACHINE_ASR` بمصدره | `personal-knowledge.projection.ts:49` (+ `personal_knowledge_sources_v1` إن صفّى بالمصدر، ويُتحقق في CP1) | سطر ثابت واحد |
| E11 | `uncertain_tokens` على صف التفريغ؛ v4 يرفض تسمية شخص فيها كلمة غير مؤكدة | `0186` | حماية للأسماء بلا فئة أسماء مخترعة |
| E12 | الدور LOW يستدعي Open Understanding بوضع backfill الموجود فقط | `personal-understanding-capture.service.ts` | يحفظ الأعمال المستقلة بلا إرسال نص غير موثوق |
| E13 | **ثقة الصوت من الـDB:** دالة الثوابت `voice_private.machine_asr_memory_confidence_v1(band)` (HIGH 0.90، MEDIUM 0.75، وإلا NULL، IMMUTABLE)؛ v4 بلا معامل ثقة؛ finalize v2 و`background_record_memory_v1` يشترطان المساواة بدل `< 0.95`؛ فحص بدء في TS يرفض اختلاف P-1 عن الدالة (§4.9.1) | `0186`؛ `0183:1557-1569`؛ خدمة تهيئة الصوت | البند 4 من R2: قيمة الثقة لا تُزوَّر باستدعاء مباشر. شرط واحد في كل كاتب، بلا تغيير سلوك للقيم المعتمدة |

**ما لا يتغير، وله إثبات انحدار:**
- 0154 (Matching onboarding بقرار بشري لكل بند).
- 0156–0166.
- 0176 (`INELIGIBLE`).
- مسارات Public النصية.
- لا كاتب `USER_CONFIRMED`.
- لا عمود `transcript_origin` على الذاكرة.
- `background_record_memory_v1` بلا تغيير في سلوكه، عدا شرط المساواة في E13.
- **كل مسار مكتوب:** v4 للدور المكتوب يطابق v3 سطرًا بسطر في الأثر.

**Truth Maintenance:** لا كود جديد. فروع WITHDRAWN وCORRECTED وLAPSED تسبق اختبار المصدر، فالنسيان والتعطيل والتصحيح
والانتهاء تنتشر بعد E2.

**الـverifiers:** إعادة تثبيت صريحة ومؤرخة في `verify-migration-0151/0152/0028/0173`، وفي كل ما يثبّت أجسام v3 أو
finalize v2، إلى الخلف المعلن (سابقة `verify-0152:357-361`).

**تحقق مطلوب في CP1 قبل الكتابة** (لا يغيّر التصميم إن اختلف؛ يُعاد إنشاء الجسم المعني ضمن الوحدة):
- `server_supersede_memory_v1` و`server_create_memory_v1` و`guard_memory_provenance_record_v1` تقبل `MACHINE_ASR` مع
  نسب الموضوع.

### 5.5 نص الموافقة

- `0186` تستدعي `voice_private.install_consent_text_v1('VOICE_RECORDING_V1', <ar>, <en>)` بصلاحية postgres (سابقة
  `0154:222`)، بنص C-01 … C-11 بعد اعتماده.
- **إعادة التثبيت اللازمة:**
  - `verify-migration-0183` S0c وفحص البقايا: "فارغ قبل 0186، وصف واحد مطابق للـdigest بعده".
  - deploy guard 0183 G2 لا يتأثر، لأنه يُقيَّم وقت تطبيق 0183.
  - `prove-0185` يعيد النص الأصلي بعد اختباره، أو يعمل على نسخة.
- **كل فعل تسجيل يبقى مرفوضًا،** لأن البوابة `DISABLED`.

### 5.6 VA-6 (الميكروفون) بتوضيح ضيق (OD-7)

- **حارس صوت جديد** `apps/mobile/scripts/verify-voice-note-native.mjs`، يشترط:
  - `RECORD_AUDIO` حاضرًا، و`NSMicrophoneUsageDescription` = نص C-12 المعتمد في `locales/ar.json` و`en.json`.
  - غياب `UIBackgroundModes`، وكل `FOREGROUND_SERVICE*`، و`voip`.
  - إضافة `expo-audio` بـ`enableBackgroundRecording: false` و`enableBackgroundPlayback: false`.
- **حارس الصور** يحتفظ بقواعد الكاميرا والتخزين، ويفقد قاعدة الميكروفون فقط.
- **توضيح VA-6:** "الـpicker لا يُطلق أبدًا بوضع يلتقط صوتًا".
  - يبقى `mediaTypes: images` بلا كاميرا (`photo-source.ts:66-76`)، ويُثبت بحارس مصدري.
  - يأخذ الـpicker نص C-12 نفسه بدل `false`.
  - لا تُضاف أي صلاحية مكالمة أو خلفية.

### 5.7 الموبايل: إعادات تثبيت معلنة

1. قائمة الإضافات في 6 اختبارات + إحصاء الاعتماديات (`expo-audio ~57.0.4` بمبرر) + `qan-inf-03`.
2. `s6-06-…:101-116` و`introduction-sharing.test.tsx:187-192`.
3. `w1a-01-…:281-296`:
   - `voice` و`microphone` مسموحتان في ملفات تركيب الملاحظة فقط.
   - رمز `mic` من `P2_CALL_GLYPHS.mic` الموجود.
   - المنطق في `apps/mobile/src/voice-note/`.
4. `s8b-02-voice-foundation-contract.test.mjs:188-190`: السطح المسموح محدد بالمجلد.
5. **لا تغيير** في حظر الصوت في Shared World وReplay player.

### 5.8 الخادم: إعادات تثبيت معلنة

- **`tests/s8b-02-voice-foundation-contract.test.mjs`:**
  - `fetch` و`process.env` (عبر خدمة التهيئة) مسموحان في `apps/api/src/voice/speechmatics/` وحده.
  - يبقى "لا SDK للمزود": المحوّل بـ`fetch` وmultipart متدفق يدوي.
  - لا ملف خارج `voice/speechmatics/` يستورد منه، عدا `voice.module.ts` (§4.10.7).
  - العامل لا يقرأ المخزن الخاص مباشرة: صوت الملاحظة عبر `VoiceMediaService` وحده، فتبقى قاعدة "الوسائط للخدمة وحدها".
  - `FakeBatchTranscriptionJobs` يُضاف لقائمة الـfakes غير المركّبة في أي وحدة، و`FakeSpeechRecognitionAdapter` بلا تغيير.
  - `SpeechRecognitionAdapter` بلا تغيير وبلا ربط إنتاجي (§4.10.1).
  - قائمة مستدعي الـDefiners تتوسع باسم كل إضافة.
- **سطر `UNSUPPORTED_SOURCE_MODALITY`** (`conversation-unit-commitment.service.ts:81-82`) يبقى.
- **مثبّتات المهمة الحالية الأربعة:** `S8B-03 — Personal Voice Notes`.
- **إحصاء حد المعدل** لكل مسار جديد، و`data-api-retry-hazard-guard` لكل نقطة `public` جديدة.
- **العقود الثابتة لـMemory Control وOpen Understanding** (W3-MEGA-M، MEM-AR-01، S8A-03): تُعاد تثبيتها للأجسام والنسخ
  الجديدة باسم كل فرق.

---

## 6. Failure & Recovery Matrix

| # | الموقف | ما يحدث | كيف ينتهي أو يتعافى | يمنع التكرار |
|---|---|---|---|---|
| F1 | الشبكة تنقطع أثناء الرفع | الـPUT يُجهض، والملاحظة `DISCARDED` | المسودة باقية على الجهاز؛ «إعادة المحاولة». نفس `commandId` يرد `UNAVAILABLE`، فيدوّر العميل `commandId` المسودة | لا ملاحظتان مقبولتان |
| F2 | الرفع نجح وضاع الرد | — | إعادة بنفس `commandId` والحجم نفسه: begin v1 → `ALREADY_ACCEPTED`، ثم accept v1 (فرع `STORED` للقراءة فقط) → `ACCEPTED` بالقيم المخزنة نفسها، والجسم يُصرف بلا تخزين (§5.2). جلسة أو حجم مختلف → `COMMAND_CONFLICT` → 404 | لا PUT ثانٍ، ولا تغيير في الاحتفاظ، ولا `discard` |
| F3 | قبول بلا جواب | `STORED` أو `PENDING` حتى الكنس | `STORED` → F2. `PENDING` منتهٍ أو `DISCARDED` → `UNAVAILABLE` → أمر جديد للمسودة. سباق حذف أو انتهاء بين begin وaccept → 404 بلا `discard` | نعم |
| F4 | سحب الموافقة أثناء الرفع | accept يرفض، والملاحظة `DISCARDED` | المسودة باقية؛ C-32 | — |
| F5 | البوابة مغلقة | begin يرد `NOT_AVAILABLE_NOW`؛ الميكروفون لا يُعرض | C-31؛ الكتابة متاحة | — |
| F6 | التطبيق يُغلق أثناء التسجيل | إيقاف عند إشارة الخلفية، والمكتمل يبقى مسودة. **force-quit قد يقطع الحاوية** | ملف غير قابل للتشغيل → C-23 ويُحذف بإذن | **قيد إثبات** على Android |
| F7 | التطبيق يُغلق بعد `ACCEPTED` | العامل يكمل | الاستعادة من العنصر المحلي أو `pending`، ثم الالتزام | الالتزام idempotent |
| F8 | خطأ عابر قبل إرسال البايتات أو أثناء الاستعلام | المحاولة `FAILED`، و`next_attempt_at` بتأجيل تصاعدي | حتى 3 تلقائية، ثم `FAILED_RETRYABLE` و«إعادة المحاولة» حتى 5، ثم `FAILED_FINAL` | محاولة نشطة واحدة |
| F9 | انقطاع أو مهلة أو إلغاء `AbortSignal` أثناء POST بعد أول بايت | `jobs.submit` → `UNKNOWN` → `OUTCOME_UNKNOWN`؛ غياب المعرف ليس إثبات عدم الإنشاء. فشل قبل أي بايت → `NOT_SENT` → F8 | مع PC-S2: مطابقة، فتبنٍّ أو حسم. دونه: حجر 30 دقيقة ثم `FAILED_RETRYABLE` بلا إعادة تلقائية، و`UNKNOWN_JOB` معلنة | لا إعادة إرسال عمياء؛ تُعدّ في الحدين |
| F10 | انهيار العامل بعد معرفة `job_id` | `SUBMITTED` و`provider_job_id` في الصف | انتهاء العقد → عامل آخر يطالب ويستدعي `jobs.status(jobId)` ثم `fetchResult` للمهمة نفسها (§4.3) | `submit` = 1 (A6) |
| F10a | انهيار بعد تسجيل `SUBMITTING` وقبل تسجيل المعرف | `SUBMITTING` بلا معرف | يُعامل كـ`OUTCOME_UNKNOWN` (F9)، لا كإرسال لم يحدث | لا إعادة إرسال عمياء |
| F11 | المهمة لا تنتهي (أكثر من 15 دقيقة) | انتظار الإنهاء ثم الحذف، والمحاولة `FAILED` | وفق F8 | نعم |
| F12 | ملف مرفوض: مدة مثبتة فوق الحد، أو بنية غير مدعومة أو متعارضة أو مقطوعة أو فوق حدود الفحص (§4.6.2)، أو رفض المزود | محليًا: `FAILED_FINAL` بفئة `AUDIO_DURATION_OVER_LIMIT` / `AUDIO_CONTAINER_UNSUPPORTED` / `_INCONSISTENT` / `_TRUNCATED` / `_LIMIT` **بلا استدعاء ولا محاولة محسوبة**. من المزود: `REJECTED` → `FAILED_FINAL`، والمهمة تُحذف إن عُرف معرفها | الملاحظة للاستماع والحذف؛ C-29 | لا محاولات بلا جدوى، ولا تكلفة للرفض المحلي |
| F13 | صمت | `NO_SPEECH` بعد أول محاولة حذف | C-30؛ الاستماع والحذف متاحان | نهائي |
| F14 | فشل حذف مهمة المزود | `RETRYING` بالجدول؛ بعد 7 أيام `UNCONFIRMED` + إشارة | لا يمنع الدور؛ تقرير S8B-08 | — |
| F15 | الالتزام محدود بالقبول | `ADMISSION_LIMITED`، والتفريغ `READY` | العميل يعيد لاحقًا من النص المخزن | لا استدعاء ASR |
| F16 | الالتزام نجح وضاع الرد | — | `ALREADY_COMMITTED` + الدور نفسه | دور واحد |
| F17 | فشل توليد الرد | الدور `FAILED` بالقواعد الحالية | «تعذّر الرد» الموجود؛ الرسالة الصوتية تبقى | لا رد مكرر |
| F18 | `RECEIVED` أو `GENERATING` بعد انقطاع | — | إعادة الفحص بالمفتاح `voice-note:<id>` بعد 125 ث | نعم |
| F19 | فشل الترسيخ الدلالي | أدوار بلا وحدات | إعادة `establish`؛ مصدر الصوت قبل أي وحدة، فتُلتزم `VOICE_NOTE` | نعم |
| F20 | سحب الموافقة بعد القبول وقبل الإرسال للمزود | المطالبة أو `SUBMITTING` ترفض → `HELD_CONSENT` | C-33؛ الاستماع والحذف والتصدير متاحة؛ تُستأنف عند إعادة الموافقة | — |
| F21 | المالك يحذف أثناء التفريغ | `CANCELLED`؛ كل مهمة معروفة تُحذف | — | — |
| F22 | المالك يحذف بعد الالتزام | الصوت يُمحى؛ النص والوحدات والذاكرة تبقى (OD-5) | الفقاعة: C-38 + «اعرض النص»؛ التصحيح والنسيان بالأوامر | — |
| F23 | انتهاء الاحتفاظ قبل الالتزام | `EXPIRED` → `CANCELLED` | C-37؛ لا دور | — |
| F24 | انتهاء الاحتفاظ بعد الالتزام | الصوت يُمحى | فقاعة غير تفاعلية + «اعرض النص» | — |
| F25 | محو الحساب | التسجيلات والتفريغ والمحاولات وسجلات التأكيد (CASCADE)؛ المهام المعروفة تُحذف | المسودات المحلية تُحذف عند تأكيد الحذف على الجهاز | — |
| F26 | تسجيل الخروج أو تغيير الحساب مع مسودة | المسودة في مساحة الحساب (OD-6) | لا يراها حساب آخر؛ تعود لصاحبها | — |
| F27 | حذف التطبيق | النظام يمحو التخزين الخاص | — | — |
| F28 | مقاطعة صوتية أو فصل سماعة | إيقاف وحفظ مسودة | C-18 | — |
| F29 | إرسال المسودة نفسها مرتين | `commandId` ثابت للمسودة حتى `UNAVAILABLE` | F1/F2 | نعم |
| F30 | فشل التصدير وسط الحفظ | التحقق `exists && size === bytes` لكل ملف؛ عند الفشل محاولة حذف المجلد ثم التحقق من غيابه | التنظيف مؤكد → C-51؛ غير مؤكد → C-53 | لا "نجاح" جزئي ولا ادعاء تنظيف غير مثبت |
| F31 | سحب الموافقة أثناء تشغيل المهمة لدى المزود | الاستعلام التالي يكتشف السحب: حذف المهمة، لا نص محفوظ (يُمسح إن حُفظ)، `HELD_CONSENT` | C-33 | تُعدّ المحاولة |
| F32 | السحب والالتزام متزامنان | تسلسل بقفل صف الموافقة | التزام قبل السحب صحيح؛ بعده `CONSENT_REQUIRED` | — |
| F33 | انهيار بعد حفظ النص وقبل محاولة الحذف | `DELETION_PENDING` | المطالبة التالية تستدعي `jobs.remove` وحده، وتسجل النتيجة، ثم `READY` | `submit` = 1 و`fetchResult` = 1: النص لا يُعاد طلبه (A6) |
| F34 | المزود معطل عند الحذف | المحاولة الأولى تفشل خلال 10 ث → `RETRYING` | `READY`، والكنس يستمر | لا تجميد للمحادثة |
| F35 | ملاحظة LOW | دور ورد نصي عاديان؛ لا ذاكرة ولا دليل ولا كتابة Open Understanding من النص ولا فرضيات؛ backfill مستقل فقط | M-01 يجعل النموذج يعامل النص كغير مؤكد؛ «اعرض النص» | — |
| F36 | كلمة نفي أو رقم أو فعل أمر بثقة منخفضة | الـband `LOW` (§4.5) | F35 | — |
| F37 | REMEMBER أو CORRECT منطوق في دور LOW | `NOT_HEARD_CLEARLY`، لا تغيير | C-54: الكتابة أو إعادة التسجيل | — |
| F38 | FORGET أو DISABLE منطوق | سؤال تأكيد (C-55/C-56) بلا تنفيذ | جواب مكتوب أو صوتي HIGH في الدور التالي ينفذ؛ جواب MEDIUM أو LOW → C-54 ولا تغيير؛ غير ذلك يسقط السؤال | لا حذف من سماع خاطئ |
| F39 | إعادة قول حقيقة صوتية كتابة | إعادة تقرير أو `EQUIVALENT_EXISTS` | المصدر `MACHINE_ASR`؛ لا سجل تأكيد | لا ترقية |
| F40 | تأكيد صريح مكتوب لحقيقة صوتية | سجل تأكيد إضافي (E9) | المصدر بلا تغيير؛ يظهر للنموذج | لا ذاكرة ثانية |
| F41 | اسم أو صلة شخص بثقة منخفضة في صوت HIGH | تسمية الشخص مرفوضة (E11)، والمعلومة عن الآخر لا تُكتب | لا أثر دائم خاطئ | — |
| F42 | Open Understanding يفهم «انسَ» من دور صوتي | لا تنفيذ في الخلفية | الأمر الصريح المؤكد هو الطريق | لا حذف من الخلفية |
| F43 | `mvhd` (أو `tkhd`/`elst`) يعلن مدة قصيرة، والصوت المفهرس أطول، أو بايتات صوت خارج الفهرس | المدة تُحسب من `stts` لا من الرؤوس؛ أي فرق فوق السماح → `_INCONSISTENT`؛ أكثر من 4 KiB غير مفهرسة في `mdat` → `_INCONSISTENT`؛ فوق 601 ثانية → `_OVER_LIMIT` | F12 قبل المزود. بعد التفريغ، مدة المزود أطول من المثبتة بأكثر من ثانية → `PROVIDER_DURATION_DISAGREEMENT` (حارس لاحق، يُسجَّل للمراجعة) | لا استدعاء مدفوع لملف مضلِّل |
| F44 | أُرسل DELETE ولم تُسجَّل نتيجته (انهيار) | `DELETION_PENDING` أو `RETRYING` بلا نتيجة جديدة | تُعاد `jobs.remove` فقط؛ 404/410 → `ABSENT` يُقبل كنتيجة | لا `submit` ولا `fetchResult` جديدان |
| F45 | محاولة مباشرة (`service_role`) لكتابة ذاكرة صوتية بثقة لا تطابق الـband، أو بمصدر غير `MACHINE_ASR` | v4 لا يقبل ثقة؛ finalize v2 و`background_record_memory_v1` → `22023 INVALID_MEMORY_SCORE`؛ المصدر يُقرأ من الدور | لا أثر | لا تزوير للدرجة ولا للمصدر (A27) |

---

## 7. Product Copy Gate — كل الصفوف `PROPOSED FOR PO APPROVAL`

**القواعد:**
- فصحى مبسطة محايدة (LANG-01)، بلا مخاطبة مجنسة، وبلا مصطلحات المزود.
- صياغة الفشل إجرائية، والبديل يُسمّى دائمًا.
- لا نص يعد بضمان غير مثبت، ولا كلمة توحي بوظيفة لا ينفذها S8B-03.
- نصوص G1.2 العامية PROOF فقط ولا تُستخدم.
- **لا صف يصبح `APPROVED` بإصدار هذا العقد.** عمود "v1.1" يعلّم الصفوف التي تغيّرت عن v1.0.

**الأولوية:** C-01 … C-12، وC-54 … C-57، وM-01 … M-03 قبل CP1. الباقي قبل CP2.

### 7.1 الموافقة (إصدار `VOICE_RECORDING_V1`)

**النطاق:** نطاق هذا الإصدار ما ينفذه S8B-03 فقط، أي الرسائل الصوتية. إصدار جديد يضيف المكالمات وصوت قنديل ويسمّي المزودين
عند S8B-04 (VA-11، OD-9).

| ID | العربية | English | v1.1 |
|---|---|---|---|
| C-01 | التسجيل الصوتي في قنديل | Voice recording in Qandeel | — |
| C-02 | تُحفظ كل رسالة صوتية تُرسل إلى قنديل تسجيلًا صوتيًا. | Each voice message sent to Qandeel is kept as an audio recording. | نطاق الرسائل فقط |
| C-03 | تُحفظ التسجيلات 30 يومًا من وصولها إلى قنديل، ثم تُحذف تلقائيًا. ويمكن حذف أي تسجيل قبل ذلك. | Recordings are kept for 30 days after they reach Qandeel, then deleted automatically. Any recording can be deleted sooner. | البداية `accepted_at`؛ دُمج الحذف المبكر |
| C-04 | يُحوَّل التسجيل إلى نص يفهمه قنديل ويرد عليه، ويمكن الاستماع إليه طوال مدة حفظه. | The recording is converted to text that Qandeel understands and replies to, and it can be listened to while it's kept. | أُزيلت "إعادة العرض" (S8B-07) |
| C-05 | يبقى النص المستخرج في المحادثة بعد حذف التسجيل أو انتهاء مدته، ويبقى ما تذكّره قنديل منه حتى يُصحَّح أو يُطلب نسيانه. | The transcribed text stays in the conversation after the recording is deleted or expires, and what Qandeel remembers from it stays until it's corrected or forgotten on request. | جديد (OD-5) |
| C-06 | يحوّل مزوّد خدمة خارجي الكلام إلى نص، ويطلب قنديل منه حذف التسجيل بعد التحويل مباشرة. | An external service provider converts speech to text, and Qandeel asks it to delete the recording right after conversion. | أُزيل ادعاء عدم التدريب |
| C-07 | قد يلتقط التسجيل أصواتًا قريبة. | A recording may capture nearby voices. | — |
| C-08 | النسخة التي تُنزَّل أو تُشارَك تخرج من قنديل ولا يمكن استرجاعها. | A downloaded or shared copy leaves Qandeel and cannot be recalled. | — |
| C-09 | يمكن سحب الموافقة في أي وقت من الإعدادات. سحبها يوقف الرسائل الصوتية الجديدة ولا يحذف التسجيلات الحالية. | Consent can be withdrawn at any time in Settings. Withdrawing it stops new voice messages and doesn't delete existing recordings. | OD-4 |
| C-10 | أوافق وأتابع | Agree and continue | — |
| C-11 | ليس الآن | Not now | — |

**عن C-06:** عدم التدريب والاحتفاظ الصفري يبقيان شرطًا تشغيليًا ملزمًا (PC-S7)، والبوابة لا تُفتح دونهما. لا يذكرهما النص
كضمان قبل التحقق منهما على حساب الإنتاج. إن أراد Product Owner إضافة الإفصاح بعد التحقق، فذلك إصدار موافقة جديد.

### 7.2 الإذن الأصلي

| ID | العربية | English | الاستخدام | v1.1 |
|---|---|---|---|---|
| C-12 | يستخدم قنديل الميكروفون عند تسجيل الرسائل الصوتية وأثناء المكالمات، ولا يستخدمه لتشغيل التسجيلات. | Qandeel uses the microphone when recording voice messages and during calls. It isn't used to play recordings. | `NSMicrophoneUsageDescription`، والـpicker (OD-7) | صُحح الإيحاء بالتشغيل |

### 7.3 التسجيل والمسودة

| ID | العربية | English | v1.1 |
|---|---|---|---|
| C-13 | رسالة صوتية | Voice message | — |
| C-14 | جارٍ التسجيل | Recording | — |
| C-15 | إلغاء التسجيل | Cancel recording | — |
| C-16 | إرسال الرسالة الصوتية | Send voice message | — |
| C-17 | توقّف التسجيل عند مغادرة شاشة المحادثة، وحُفظ مسودةً على هذا الجهاز. | Recording stopped when the conversation screen was left. It's saved as a draft on this device. | يشمل المغادرة داخل التطبيق |
| C-18 | توقّف التسجيل بسبب مقاطعة صوتية، وحُفظ مسودةً على هذا الجهاز. | Recording stopped because of an audio interruption. It's saved as a draft on this device. | اتساق مع C-17 |
| C-19 | بلغ التسجيل الحد الأقصى للمدة، وحُفظ مسودةً. | The recording reached its maximum length and was saved as a draft. | اتساق |
| C-20 | حذف المسودة | Delete draft | — |
| C-21 | الميكروفون غير متاح لقنديل. الكتابة متاحة. | The microphone isn't available to Qandeel. Writing is available. | — |
| C-22 | فتح الإعدادات | Open Settings | — |
| C-23 | تعذّرت استعادة المسودة. | The draft couldn't be restored. | — |

### 7.4 الإرسال والمعالجة

| ID | العربية | English | v1.1 |
|---|---|---|---|
| C-24 | جارٍ إرسال الرسالة الصوتية | Sending voice message | — |
| C-25 | لم تُرسَل الرسالة الصوتية. ما زالت محفوظة على هذا الجهاز. | The voice message wasn't sent. It's still saved on this device. | — |
| C-26 | إعادة المحاولة | Try again | — |
| C-27 | جارٍ تحويل الرسالة إلى نص | Converting the message to text | — |
| C-28 | تعذّر تحويل الرسالة إلى نص الآن. التسجيل محفوظ. | The message couldn't be converted to text right now. The recording is saved. | — |
| C-29 | تعذّر تحويل هذه الرسالة إلى نص. يمكن الاستماع إليها أو حذفها، والكتابة متاحة. | This message couldn't be converted to text. It can be listened to or deleted, and writing is available. | — |
| C-30 | لم يُتعرَّف على كلام في هذه الرسالة. | No speech was recognized in this message. | — |
| C-31 | الرسائل الصوتية غير متاحة الآن. الكتابة متاحة. | Voice messages aren't available right now. Writing is available. | — |
| C-32 | تحتاج الرسائل الصوتية إلى الموافقة على التسجيل. | Voice messages need consent to recording. | محايد |
| C-33 | لم تُعالَج هذه الرسالة لأن الموافقة على التسجيل مسحوبة. التسجيل محفوظ. | This message wasn't processed because recording consent was withdrawn. The recording is saved. | OD-4 |

### 7.5 الفقاعة والتشغيل والنص

| ID | العربية | English | v1.1 |
|---|---|---|---|
| C-34 | تشغيل الرسالة الصوتية / إيقاف الرسالة الصوتية مؤقتًا | Play voice message / Pause voice message | — |
| C-35 | اعرض النص / أخفِ النص | Show text / Hide text | — |
| C-36 | نص مستخرج آليًا، وقد يحتوي على أخطاء | Automatically transcribed text; it may contain errors | — |
| C-37 | انتهت مدة الاحتفاظ بالتسجيل | The recording's retention period has ended | — |
| C-38 | حُذف التسجيل | The recording was deleted | — |
| C-39 | تعذّر تشغيل الرسالة الآن | The message can't be played right now | — |
| C-40 | متاحة حتى {date} | Available until {date} | — |

### 7.6 الحذف والإعدادات والتصدير

| ID | العربية | English | v1.1 |
|---|---|---|---|
| C-41 | حذف التسجيل | Delete recording | — |
| C-42 | سيُحذف التسجيل الصوتي نهائيًا. يبقى النص المستخرج في المحادثة، ويبقى ما تذكّره قنديل منه حتى يُصحَّح أو يُطلب نسيانه. | The voice recording will be deleted permanently. The transcribed text stays in the conversation, and what Qandeel remembers from it stays until it's corrected or forgotten on request. | OD-5 |
| C-43 | حذف / إلغاء | Delete / Cancel | — |
| C-44 | الرسائل الصوتية | Voice messages | — |
| C-45 | تُحفظ التسجيلات الصوتية 30 يومًا من وصولها إلى قنديل، ثم تُحذف تلقائيًا. | Voice recordings are kept for 30 days after they reach Qandeel, then deleted automatically. | البداية `accepted_at` |
| C-46 | سحب الموافقة على التسجيل | Withdraw recording consent | — |
| C-47 | لن تُرسل رسائل صوتية جديدة، ولن تُعالَج الرسائل التي لم يكتمل تحويلها إلى نص. تبقى التسجيلات الحالية متاحة للاستماع والحذف والحفظ حتى انتهاء مدتها. | New voice messages can't be sent, and messages not yet converted to text won't be processed. Existing recordings stay available to listen to, delete and save until their period ends. | OD-4 |
| C-48 | الموافقة على التسجيل مسحوبة | Recording consent withdrawn | — |
| C-49 | حفظ التسجيلات الصوتية | Save voice recordings | — |
| C-50 | حُفظت التسجيلات الصوتية | Voice recordings saved | — |
| C-51 | تعذّر حفظ التسجيلات الصوتية، وحُذفت الملفات التي بدأ حفظها. | Voice recordings couldn't be saved, and the files that had started saving were removed. | يُعرض فقط بعد التحقق من الحذف |
| C-52 | بعض التسجيلات لم تعد متاحة. | Some recordings are no longer available. | — |
| C-53 | تعذّر حفظ التسجيلات الصوتية. قد تبقى بعض الملفات في المجلد المختار، ويمكن حذفها منه. | Voice recordings couldn't be saved. Some files may remain in the chosen folder and can be deleted from there. | جديد: التنظيف غير مؤكد |

### 7.7 نصوص موجّهة للنموذج (إنجليزية فقط، وتحتاج اعتمادًا)

| ID | الموضع | النص | v1.1 |
|---|---|---|---|
| M-01 | كل prompt يستقبل ذكريات أو أدلة | `source MACHINE_ASR: automatically transcribed from the user's voice message; recognition errors are possible, especially in negation, names and numbers; never treat or quote it as words the user typed. confirmedByTyping: the user later confirmed this item explicitly in typed text; its source is still MACHINE_ASR.` | وُسّع |
| M-02 | Open Understanding، رسالة صوتية مؤهلة فقط | `This message was transcribed automatically from the user's voice (band {HIGH|MEDIUM}). Recognition errors are possible, especially in negation, names and numbers. Do not propose forgetting anything from it.` | جديد |
| M-03 | Open Understanding، رسالة مكتوبة | `confirmedKnown: list a known item only when this typed message explicitly confirms that exact item as true, for example a clear yes to it. Saying the same thing again is a restatement, not a confirmation.` | جديد |

### 7.8 ردود قنديل على أوامر الذاكرة المنطوقة (`memory-control.copy.ts`)

| ID | العربية | English | v1.1 |
|---|---|---|---|
| C-54 | لم تكن الرسالة الصوتية واضحة بما يكفي لتنفيذ هذا الطلب، لذلك لم أغيّر شيئًا. يمكن كتابة الطلب أو تسجيله من جديد. | The voice message wasn't clear enough to act on this request, so I haven't changed anything. The request can be typed or recorded again. | جديد |
| C-55 | هل المقصود نسيان {«…»}؟ | Should I forget {“…”}? | جديد |
| C-56 | هل المقصود التوقف عن الاعتماد على {«…»}؟ | Should I stop relying on {“…”}? | جديد |
| C-57 | هل المقصود تصحيح {«…»} إلى {«…»}؟ | Should I change {“…”} to {“…”}? | جديد |

**عدد الصفوف:** 57 صفًا للواجهة والردود (C-01 … C-57)، و3 للنموذج (M-01 … M-03)، أي **60 صفًا، كلها
`PROPOSED FOR PO APPROVAL`**.

---

## 8. CP1 / CP2 Implementation Contract

### 8.1 CP1 — Server & Intelligence

**التبعيات:**
- اعتماد Product Owner لهذا العقد.
- اعتماد صفوف C-01 … C-12، وC-54 … C-57، وM-01 … M-03.
- `main` يحوي S8B-02 (متحقق).

**النطاق:**

| المجال | الملفات |
|---|---|
| Migration | `0186_s8b_03_personal_voice_notes_v1.sql`: §5.1، §5.2، §5.3، §5.4 (E1، E2، E6، E8، E9، E11، E13)، §5.5، المحو والإحصاء، deploy guards (البوابات الأربع `DISABLED`؛ لا تنفيذ لأدوار العميل؛ إحصاء دوال `voice_private`) |
| وحدة الاستبدال | `database/voice-notes-0186-substitutions.mjs` (تشمل begin v1 وfinalize v2 و`background_record_memory_v1` وv3) |
| إعادة الرفع | `voice-media.service.ts` (`uploadNote`: فرع `ALREADY_ACCEPTED` → صرف الجسم + `acceptNote`، §5.2)؛ `voice-media.repository.ts` (اتحاد النتائج) |
| منفذ الـBatch | `apps/api/src/voice/batch-transcription-jobs.port.ts`: `BATCH_TRANSCRIPTION_JOBS` والأنواع (§4.10.2). `speech-recognition.adapter.ts` بلا تغيير |
| المحوّل | `apps/api/src/voice/speechmatics/speechmatics-batch-jobs.adapter.ts`: ينفذ المنفذ؛ fetch، multipart متدفق، نقطة EU قابلة للتهيئة، `tracking.reference`، json-v2، حذف بلا `force`، حد المعدل لكل نسخة (§4.6.1)، وفئات أخطاء بلا محتوى، مع تمييز `NOT_SENT` عن `UNKNOWN` |
| الـFake | `apps/api/src/voice/testing/fake-batch-transcription-jobs.ts` (اختبار فقط، غير مركّب)؛ `fake-speech-recognition.adapter.ts` بلا تغيير |
| الثقة | `apps/api/src/voice/asr-confidence/`: الخوارزمية والقائمة المغلقة (§4.5)، وفحص البدء لتطابق P-1 مع `machine_asr_memory_confidence_v1` (E13) |
| فحص المدة | `apps/api/src/voice/m4a/m4a-audio-duration.ts`: `proveM4aAudioDuration` (§4.6.2) عبر `VoiceMediaService.readNoteRange`؛ `apps/api/src/voice/testing/m4a-fixture.writer.ts` لتوليد fixtures اصطناعية |
| التهيئة | `SPEECHMATICS_API_KEY` (خادم فقط)، `SPEECHMATICS_BATCH_BASE_URL`، العتبات، حدود المحاولات والمدة والحجر. التحقق عند البدء، وغياب المفتاح يعطّل العامل. `.env.example` بأسماء بلا قيم |
| الوحدة | `apps/api/src/voice/voice.module.ts` |
| العامل | `voice-note-transcription.worker.ts` + كنس الحذف؛ متعطل افتراضيًا في `test` |
| الدفتر | مستودع TS لـv3/v2: `PROVIDER_REPORTED` إن أبلغ المزود المدة، وإلا `GATEWAY_MEASURED` من الفحص المحلي، و`ABSENT` عند الحسم بلا استخدام |
| API | `GET /voice/consent`، `POST /voice/consent/grant {commandId, version}`، `POST /voice/consent/withdraw {commandId}`، `GET /voice/capability`، `GET /voice/notes/:recordingId/status`، `POST /voice/notes/:recordingId/transcription/retry`، `POST /voice/notes/:recordingId/turn`، `GET /voice/notes/pending?sessionId`، وحقل `voiceNote` اختياري في سجل المحادثة (بلا مفتاح ولا band) |
| العقل | E3، E4، E5، E6 (TS)، E7، E8 (TS + الردود)، E9 (TS)، E10، E12 |
| القياس | فئات `VOICE_TRANSCRIPTION` و`VOICE_CAPTURE_OPERATION_WITHHELD` و`VOICE_MEMORY_COMMAND_NOT_HEARD`، بلا محتوى ولا معرفات |
| الوثائق | التعديل المحكوم؛ ملاحظات مؤرخة في عقد الصوت §4.2/§4.6/§10/§12؛ سجل `docs/e2e/QANDEEL_S8B_03_PERSONAL_VOICE_NOTES_IMPLEMENTATION_RECORD_v1.md`؛ المحددات والـBacklog في نفس التغيير |

**معايير القبول (كلها بإثبات مجاني):**

| ID | المعيار | الإثبات |
|---|---|---|
| A1 | إعادة رفع ملاحظة مقبولة → begin v1 بالتوقيع نفسه يعيد `ALREADY_ACCEPTED` (`recording_id` نفسه، والمفتاح والموعد NULL)، ثم accept v1 للقراءة فقط، فيجيب API بـ`ACCEPTED` ونفس `recordingId` و`accepted_at` و`availableUntil` دون PUT ودون تغيير الاحتفاظ. مستخدم آخر، أو جلسة أخرى، أو حجم مختلف → `COMMAND_CONFLICT` بلا إفصاح. `DELETED`/`EXPIRED`/`DISCARDED` → `UNAVAILABLE` بلا إحياء. لا تسجيل جديد دون البوابة والموافقة. سباق بين النداءين → 404 بلا `discard` | **SQL:** verify-0186 V-R1..R7 (V-R1 يفشل على 0185؛ إحصاء أن توقيع begin v1 وصلاحياته بلا تغيير). **خدمة:** jest لـ`uploadNote`: `putStream` = 0، `deleteRecording` = 0، `acceptNote` = 1، الجواب يساوي الأول بالعمق، وحالة السباق |
| A2 | الدور ومصدر الصوت في معاملة واحدة؛ حقن فشل بعد الإدراج يرجع كل شيء | verify-0186 V-C1/V-C2 |
| A3 | الالتزام idempotent: دور USER واحد، ودور ASSISTANT واحد، واستدعاء Model Router واحد | verify-0186 V-C3 + spec بموجّه وهمي يعدّ |
| A4 | الالتزام يطبق حدود القبول، ويرفض: جلسة غير TEXT، وتسجيلًا منتهيًا أو محذوفًا أو لغير المالك، وتفريغًا غير `READY`، وبوابة مغلقة، وموافقة مسحوبة | verify-0186 V-C4 |
| A5 | النص يمر بالـOrchestrator بلا تغيير، والوحدات `VOICE_NOTE` | spec تكامل على PostgreSQL حقيقي |
| A6 | **مرة واحدة منطقيًا داخل قنديل، تحت الانهيار:** تسجيل ودور ورد واحد لكل أمر تحت الإعادات والانهيارات وإعادات `ADMISSION_LIMITED`؛ النص يُحفظ مرة؛ الالتزام لا يستدعي ASR أبدًا. سيناريوهات انهيار العامل (عقد ينتهي ثم عامل ثانٍ) بعدادات `FakeBatchTranscriptionJobs`: (1) بعد `submit` وقبل تسجيل المعرف → `OUTCOME_UNKNOWN`، و`submit` = 1، ولا إعادة تلقائية؛ (2) بعد تسجيل المعرف → `status`/`fetchResult` للمعرف نفسه، و`submit` = 1؛ (3) بعد حفظ النص وقبل الحذف → `remove` فقط، و`submit` = 1 و`fetchResult` = 1؛ (4) بعد إرسال `remove` وقبل تسجيله → `remove` ثانٍ فقط | spec العامل بالـfake + verify-0186 V-T* (انتقالات الحالة والمطالبة بعد انتهاء العقد) |
| A6b | **المحوّل:** تصنيف الردود (201/4xx/429/5xx/مهلة قبل البايت الأول وبعده) إلى `CREATED`/`REJECTED`/`NOT_SENT`/`UNKNOWN`؛ `Retry-After`؛ حد المعدل لكل نسخة؛ multipart متدفق؛ `findByReference` = `UNSUPPORTED` دون التهيئة؛ لا تسجيل للمحتوى ولا للمعرف | spec المحوّل ضد خادم HTTP وهمي على loopback |
| A7 | الحدود 3 تلقائية و5 إجمالًا، والمحاولات المجهولة محسوبة؛ الأعطال الدائمة نهائية؛ `NO_SPEECH` بلا دور. **إثبات المدة (§4.6.2):** يُقبل: ملف صالح 1 ث، و600 ث، و601 ث، و`stts` بأكثر من إدخال. يُرفض **و`submit` = 0 ولا محاولة محسوبة**: 602 ث؛ `mvhd` قصير والصوت المفهرس أطول؛ `tkhd` أو `mdhd` متعارض؛ `elst` بمعدل غير 1 أو أكثر من إدخال؛ صوت غير مفهرس أكثر من 4 KiB في `mdat`؛ مجزأ (`moof`/`mvex`)؛ مساران؛ ستيريو؛ SBR/PS أو AOT غير 2؛ `stsz` بعينة فوق 768؛ إزاحة خارج `mdat` أو متداخلة؛ مقطوع (صندوق يتجاوز الملف)؛ `moov` فوق 1 MiB، أو صناديق أو عمق فوق الحد؛ `ftyp` غائب أو علامة غير مسموحة. حد الذاكرة والقراءات مقاس | jest نقي بـfixtures من `m4a-fixture.writer.ts` + قارئ يعدّ البايتات والقراءات + spec العامل (صفر `submit`) + verify-0186 V-T* |
| A8 | **عدم اليقين الخارجي:** `jobs.submit` → `UNKNOWN` → `OUTCOME_UNKNOWN`، بلا إعادة تلقائية عمياء. مع `findByReference` → `FOUND` (fake مع التهيئة) → تبنٍّ وحذف. دون مطابقة → حجر ثم `FAILED_RETRYABLE` و`UNKNOWN_JOB`. كل معرف معروف يدخل الحذف. غياب المعرف لا يُعامل كعدم إنشاء. إلغاء `AbortSignal` بعد أول بايت → `UNKNOWN`. لا `force` | spec العامل بالـfake + spec المحوّل: مهلة بعد الإرسال، اتصال مقطوع، إلغاء الإشارة، قائمة تحوي المرجع أو لا تحويه |
| A9 | الدفتر: كل محاولة صف v3 مربوط؛ `settle` بـ`PROVIDER_REPORTED` أو `GATEWAY_MEASURED` أو `ABSENT`؛ `UNPRICED` | spec + verify-0186 V-L1 |
| A10 | **حسب الـband، معًا:** HIGH/MEDIUM: `MEMORY_WRITE` بـ`MACHINE_ASR` 0.90/0.75 → `FRESH_EVIDENCE_CREATED` → ارتباط، وv4 ينشئ ذكريات `MACHINE_ASR` بثقة الـband. LOW: لا ذاكرة ولا دليل ولا كتابة v4 من النص ولا فرضيات ولا نية. استدعاء v3 أو v4 مباشرة لدور LOW لا يكتب شيئًا | verify-0186 V-E1..E6 + jest الموزّع والارتباط والالتقاط |
| A11 | **Truth Maintenance بعد الدليل الصوتي:** النسيان → WITHDRAWN → حجب → فصل. تصحيح HIGH (v4 أو أمر) → السلف CORRECTED بمصدره، والخلف `MACHINE_ASR` بنسب `background_memory_commands`/`memory_control_commands`. الانتهاء → LAPSED. إحصاء L2 ⊆ CURRENT. فرضية يدعمها دليل صوتي فقط لا تُحجب دون سبب | verify-0186 V-TM1..TM5 |
| A12 | **لا ترقية تلقائية:** لا كاتب `USER_CONFIRMED` (إحصاء أجسام الدوال)؛ لا مسار يغيّر `source` لذاكرة `MACHINE_ASR`؛ الصياغة المكتوبة المكافئة لا تغيّر المصدر ولا تنشئ سجل تأكيد؛ لا `USER_STATED` من أي دور صوتي عبر v4 أو finalize v2 أو الكاتب الحتمي | verify-0186 V-P1..P4 (إحصاء + سيناريوهات) |
| A13 | Matching onboarding (0154) والمشترك (0176) ومسارات Public النصية تستبعد `MACHINE_ASR` | verify-0186 V-G* |
| A14 | **Open Understanding يعمل مع الصوت المؤهل** وفق جدول §4.9.3 خلية بخلية: HIGH يضيف ويعيد التقرير وينهي ويصحح، ولا ينسى. MEDIUM يضيف عن المستخدم ويعيد التقرير، ولا يكتب عن آخرين ولا يغيّر. LOW يجري backfill فقط ولا يُرسل نصه للمزوّد. الفهرسة المستقلة تعمل في كل الحالات. لا تسرّب `USER_STATED` | verify-0186 V-OU1..OU9 (استدعاء مباشر لكل خلية) + spec الخدمة |
| A15 | **المصدر عند حدود النموذج:** `source` و`confirmedByTyping` في الحمولة الخارجة للحدود الستة؛ M-01 حرفيًا حيث تُعرض ذاكرة؛ M-02 على الرسالة الصوتية؛ M-03 على المكتوبة؛ صورة المعرفة تشمل `MACHINE_ASR` بمصدره | spec لكل مزوّد يفحص الحمولة الفعلية الخارجة، لا النوع فقط |
| A16 | **الأوامر المنطوقة:** جدول §4.9.4 خلية بخلية. LOW → `NOT_HEARD_CLEARLY` وC-54 بلا تغيير. FORGET/DISABLE صوتي → سؤال تأكيد ولا تنفيذ في الدور نفسه. جواب MEDIUM/LOW لا يُقبل. فعل أمر بثقة منخفضة → LOW. الـDB يرفض الاستدعاء المباشر المخالف | verify-0186 V-MC1..MC8 + spec المفسّر والخدمة |
| A17 | المحو: الحساب يزيل التفريغ والمحاولات وسجلات التأكيد؛ الإحصاء مسجل؛ المهام المعروفة تُحذف | verify-0186 V-X + verify-0183 A11 |
| A18 | الخصوصية: لا نص ولا صوت ولا مفتاح ولا `job_id` ولا كلمات غير مؤكدة في السجلات والقياس | العقد الثابت + `observability.spec` |
| A19 | الذاكرة المتدفقة: ملاحظة 24 MiB تُرسل للمحوّل الوهمي دون احتجاز أكثر من 16 MiB | prove-0186 (CI) |
| A20 | البوابات الأربع `DISABLED`؛ نص الموافقة مطابق للـdigest المعتمد؛ لا دور عميل ينفذ Definer جديدًا | deploy guards + verify-0186 C0 |
| A21 | **المسارات المكتوبة بلا تغيير:** A1 الذهبية لـS8B-02؛ v4 للدور المكتوب = v3 في الأثر على مجموعة سيناريوهات 0173؛ finalize v2 للمكتوب = سلوكه السابق؛ ردود Memory Control المكتوبة بايتًا ببايت | verify-0183 A1 + verify-0173 + verify-0152 بعد إعادة التثبيت + العقود الثابتة |
| A22 | **التأكيد الكتابي:** (1) صياغة عادية → لا سجل ولا ترقية؛ (2) REMEMBER مكتوب → `ALREADY_REMEMBERED` + سجل `EXPLICIT_MEMORY_COMMAND`، والمصدر بلا تغيير، ولا ذاكرة ثانية؛ (3) `p_confirmed_memory_ids` من دور مكتوب → سجل؛ (4) من دور صوتي → مرفوض بالـDB؛ (5) تصحيح أو نسيان لاحق يتقدم على السجل؛ (6) لا taint على الفرضيات بسبب التأكيد | verify-0186 V-CF1..CF6 + spec |
| A23 | **تصنيف الـband:** fixtures json-v2 اصطناعية للنفي بثقة منخفضة، ونمط «م…ش»، والأرقام، وأسماء الشهور، والمزج، والثقة الغائبة → LOW؛ العتبات؛ النص الفارغ → `NO_SPEECH`؛ رفض البدء بعتبات خارج الحدود | jest نقي |
| A24 | **سباقات الموافقة:** السحب قبل `SUBMITTING` → لا إرسال؛ السحب أثناء المهمة → حذف ولا نص و`HELD_CONSENT`؛ السحب مع الالتزام بالترتيبين بجلستين متوازيتين | verify-0186 V-RC1..RC3 + spec |
| A25 | **ترتيب الحذف عبر المنفذ:** لا `READY` ولا حالة نهائية قبل تسجيل أول نتيجة `jobs.remove` لكل مهمة معروفة؛ `REQUESTED`/`ABSENT`/`LOCKED`/`TRANSIENT` تُسجَّل بـ`server_record_voice_note_provider_deletion_v1` من العامل وحده؛ المزود المعطل لا يؤخر الالتزام أكثر من مهلة المحاولة الأولى (10 ث)؛ جدول الكنس؛ `UNCONFIRMED` في اليوم السابع؛ `LOCKED` يُعاد ولا `force` | spec العامل والكنس بالـfake وساعة مزيفة + spec المحوّل (200/404/410/423/429) + verify-0186 V-D* |
| A26 | **تسمية الأشخاص من الصوت:** HIGH فقط، وتُرفض إن احتوت كلمة غير مؤكدة؛ MEDIUM لا يكتب عن آخرين | verify-0186 V-OU10..OU11 |
| A27 | **الثقة مطابقة للـband ولا تُزوَّر:** `machine_asr_memory_confidence_v1` تعيد 0.90/0.75/NULL وIMMUTABLE؛ v4 بلا معامل ثقة، وذكرياتها الصوتية تحمل ثابت band الدور بالضبط؛ استدعاء مباشر لـfinalize v2 أو `background_record_memory_v1` لدور صوتي بثقة 0.94 أو 0.80 أو 0.90 لدور MEDIUM أو NULL → `22023`؛ المصدر لا يُقبل من المستدعي؛ الدور المكتوب بلا تغيير؛ الخادم يرفض البدء إن خالفت تهيئة P-1 الدالة | verify-0186 V-CS1..CS5 (استدعاء مباشر لكل كاتب) + jest فحص البدء |

**الاختبارات (مستهدفة، بلا دورات كاملة لا داعي لها):**
- `verify-migration-0186.mjs` الجديد، مرتين على قاعدة واحدة.
- verify-0183/0185/0151/0152/0173/0028 بعد إعادة التثبيت فقط.
- `test:database`.
- Jest للوحدات المتأثرة، ومنها: `voice-media.spec` (إعادة الرفع)، و`voice-note-transcription.worker.spec` (سيناريوهات
  الانهيار بالعدادات)، و`speechmatics-batch-jobs.adapter.spec` (loopback)، و`m4a-audio-duration.spec` (fixtures A7)،
  و`asr-confidence.spec` (فحص البدء E13).
- العقود الثابتة المعاد تثبيتها، و`test:task-closure-governance-contract`.
- `prove-0186-voice-notes-postgrest.mjs` (PostgREST + rclone + خادم Speechmatics وهمي)، في CI فقط.
- CI على GitHub هو المرجع.

**الإغلاق:** CP1 لا يُغلق S8B-03. السجل يحمل شريط CP1.

### 8.2 CP2 — Mobile & Integration (والإغلاق)

**التبعيات:**
- دمج CP1.
- اعتماد C-13 … C-53.
- جهاز Android الخاص بـProduct Owner.
- خلفية تطوير محلية للإثبات (وصفة S6-06 / S7-05).

**النطاق:**
- **الاعتماديات:** `expo-audio ~57.0.4`، والإضافة بالخلفيتين `false`، ونص C-12، والـpicker حسب OD-7.
- **`apps/mobile/src/voice-note/`:**

  | المكوّن | المسؤولية |
  |---|---|
  | المسجّل | Android `mpeg4`/`aac`؛ iOS `MPEG4AAC`؛ قناة واحدة، 32000 bps، 16000 Hz (يُثبت بالفحص) |
  | الإيقاف عند المغادرة | مغادرة شاشة المحادثة داخل التطبيق، والخلفية (`foreground-signal.ts`)، وتغيير العمق، والمقاطعة، وفصل السماعة |
  | حد المدة | 10 دقائق، مع توقف يحفظ المسودة (C-19) |
  | مخزن المسودة | `Paths.document/qandeel-voice-drafts/<accountId>/<draftId>.m4a` + بيانات في `expo-sqlite/kv-store` بمساحة الحساب. لا `cache` كتخزين دائم. استثناء ضيق من النسخ الاحتياطي: قواعد Android لمجلد المسودات وعلم iOS، أو وحدة Expo محلية إن لزمت. حذف عند `ACCEPTED` المؤكد، أو الإلغاء، أو تأكيد حذف الحساب. تبقى بعد تسجيل الخروج، وتظهر لصاحبها فقط |
  | الرافع | `Uint8Array` عبر `createAuthorizedFetch`، مع مهلة وAbortController. `commandId` محفوظ مع المسودة ويُدوَّر فقط عند `UNAVAILABLE` |
  | المعالج | عنصر "قيد المعالجة" كإرسال جارٍ: استعلام بتأجيل، ثم التزام، ثم مسار PENDING الموجود. استعادة من الحالة المحلية أو `pending` |
  | الفقاعة | P4-C3: تشغيل 44 pt عبر Range برأس `Authorization` لـ`useAudioPlayer`، ويُثبت مبكرًا (البديل: تنزيل إلى cache ثم التشغيل والحذف). «اعرض النص» + C-36. حالات الانتهاء والحذف |
  | الموافقة | شاشة الموافقة قبل أول ملاحظة؛ الإعدادات (C-44 … C-48)؛ الحذف المبكر من الفقاعة (C-41 … C-43) |
  | حافظ التصدير | يمدد `export-file.ts`: تنزيل متدفق، ثم نسخ، ثم تحقق الحجم. عند الفشل حذف المجلد ثم التحقق من غيابه → C-51 أو C-53 |

- **الحراس وإعادات التثبيت:** §5.6 و§5.7.
- **الإغلاق في نفس التغيير:**
  - BG-08: `QAN-BL-VOICE-01` بملاحظة current-truth، وكل residue مؤهل يُقبل بمالك مسمّى، بما فيه شروط PC-S غير المغلقة
    كشروط لفتح البوابة.
  - BG-09: شريط السجل.
  - المحددات الثلاثة.
  - ربط VA-3 وVA-6 من دمج S8B-03.
  - `npm run test:task-closure-governance-contract`.

**معايير القبول:**

| ID | المعيار | الإثبات |
|---|---|---|
| B1 | الحالات العشر لـG1.2 §E (عدا «تشغيل رد قنديل») بالنصوص المعتمدة؛ لا نقر طويل وحيد؛ RTL/LTR | jest + Maestro + لقطات |
| B2 | الإذن عند النية؛ الرفض → الكتابة + «فتح الإعدادات»؛ لا طلب إذن عند التشغيل | Android حقيقي + iOS Sim (`simctl privacy`) |
| B3 | J1: مغادرة شاشة المحادثة، والخلفية، والمكالمة، وفصل السماعة توقف وتحفظ؛ لا تسجيل في الخلفية | Android حقيقي؛ iOS Sim للخلفية |
| B4 | D3: المسودة تبقى بعد إعادة التشغيل؛ صفر طلبات شبكة قبل الإرسال؛ لا إرسال عند الاستعادة؛ عزل الحساب بعد الخروج والعودة؛ تُحذف بعد `ACCEPTED`؛ الاستثناء من النسخ الاحتياطي مثبت | Android حقيقي (فحص الملفات + `adb backup`/قواعد الاستثناء)؛ iOS: فحص العلم |
| B5 | الصيغة AAC-LC (`mp4a.40.2`)، أحادية، حوالي 32 kbps، M4A؛ تُشغَّل على الجهازين؛ ملفات الجهازين (قصيرة، و~10 دقائق، ومقطوعة بالإيقاف) تمر على `proveM4aAudioDuration` بمدة تطابق مدة التسجيل ضمن 0.1 ث، وتُضاف fixtures للريبو بلا صوت مستخدم (تسجيل صمت أو نغمة) | فحص الحاوية + تشغيل + jest على fixtures الأجهزة |
| B6 | المسار الكامل بخادم تفريغ وهمي (أو حي باعتماد OD-10 المنفصل) | Android حقيقي + iOS Sim |
| B7 | D4 على الجهاز: قطع الشبكة أثناء الرفع وبعد القبول؛ فشل تفريغ مع «إعادة المحاولة»؛ لا رسالة مكررة | Android حقيقي + وهمي قابل للحقن |
| B8 | الانتهاء والحذف: فقاعة غير تفاعلية مع بقاء النص؛ C-42 يُعرض قبل الحذف | محاكاة على القاعدة المحلية |
| B9 | التصدير بايتًا ببايت (sha256)؛ فشل مع تنظيف مؤكد → C-51؛ فشل مع تنظيف غير مؤكد (محقون) → C-53؛ ملف منتهٍ → C-52 | Android حقيقي (+ iOS Sim) |
| B10 | الحراس ناجحة، والعيوب المزروعة مرفوضة؛ حارس الصور بلا تراجع | `mobile-ci` |
| B11 | الوصول: أسماء وأدوار؛ TalkBack على Android حقيقي؛ بنية VoiceOver في المحاكي؛ Reduced Motion | يدوي موثق |
| B12 | لا مفتاح ولا URL ولا نص في السجلات؛ لا `expo-secure-store` ولا `AsyncStorage` | العقود |
| B13 | شاشة الموافقة تعرض النص المطابق للـdigest المثبت في `0186` | jest + لقطة |
| B14 | الإغلاق: BG-08 / BG-09 / المحددات / التعديل المحكوم؛ governance contract | CI |

### 8.3 قيود الإثبات المعلنة (D5)

- **iOS Simulator بلا ميكروفون:**
  - التسجيل غالبًا صمت، والتدفق يُثبت بخادم وهمي.
  - **لا يُثبت:** جودة الصوت، ومسار الميكروفون الحقيقي، والمطالبة الحقيقية. تُسجَّل في قائمة Stage 9 التي يقبلها S8B-08.
- **سلامة الحاوية بعد force-quit:** تُثبت على Android فقط. على iOS قيد.
- **قدرات `expo-audio` و`expo-file-system`:** التشغيل برأس مصادقة، واستثناء iOS من النسخ الاحتياطي، وتوافق SAF.
  - تُثبت مبكرًا في CP2، ولكل منها بديل محدد سلفًا.
  - لا تحتاج استدعاءً مدفوعًا.
- **كمون التفريغ الحقيقي:** لا يُدّعى، ويُقاس فقط إن اعتُمد تشغيل OD-10.

### 8.4 شروط الإثبات الخارجية التي لا تُغلق دون إذن مستقل

| # | الشرط | ما يغلقه | السلوك الآمن حتى الإغلاق | المالك إن لم يُغلق |
|---|---|---|---|---|
| PC-S1 / S1b | سلوك الحذف الفعلي (200/404/410/423) والتحقق | تشغيل OD-10 (أ) | §2.6: 423 يُعاد، و404/410 `PROVIDER_ABSENT`، ولا `force` | شرط لفتح البوابة (S8B-08) |
| PC-S2 | بقاء `tracking.reference` واكتمال القائمة | تشغيل OD-10 (أ) | لا مطابقة؛ الحجر وإعادة المستخدم المحسوبة (§4.6) | يبقى السلوك المحافظ دائمًا إن لم يُثبت |
| PC-S3 | قبول `ar_en` + `enhanced` في Batch | تشغيل OD-10 (أ) | `PROVIDER_CONFIG_REJECTED` | شرط لفتح البوابة |
| PC-S4 | مدة المهمة في json-v2، ومقارنتها بالمدة المثبتة محليًا (§4.6.2) لملف حقيقي | تشغيل OD-10 (أ) | المدة المثبتة محليًا للدفتر؛ `PROVIDER_DURATION_DISAGREEMENT` عند فرق فوق ثانية | لا يمنع الدمج؛ فرق مثبت في التشغيل الحي يمنع فتح البوابة حتى يُفسَّر |
| PC-S5 | ثقة كل كلمة ومقياسها | تشغيل OD-10 (أ) | الغياب → LOW | شرط لفتح البوابة (دونه كل شيء LOW) |
| PC-S6 | نقطة EU للـBatch | تشغيل OD-10 (أ) أو وثيقة الحساب | تهيئة، ولا فتح للبوابة | شرط لفتح البوابة |
| PC-S7 | عدم التدريب والاحتفاظ على حساب الإنتاج | إعداد حساب الإنتاج والعقد | البوابة مغلقة | S8B-08 |
| PC-D | جودة DeepSeek في M-02/M-03 (تمييز التأكيد، والحذر مع الصوت) | تشغيل DeepSeek مدفوع منفصل | سلوك الخادم مثبت مجانًا؛ الخطأ المحتمل محدود (§4.9.5) | تسجيل في السجل، دون منع الإغلاق |

**قاعدة:** لا معيار من A1 … A27 أو B1 … B14 يعتمد على أي من هذه الشروط. إغلاقها مطلوب لفتح البوابة، لا لدمج CP1 أو CP2.

---

## 9. Decisions and Assumptions

### 9.1 القرارات OD-1 … OD-10: نتيجة واحدة لكل قرار

| ID | القرار النهائي | المرجع |
|---|---|---|
| **OD-1** | REMEMBER/CORRECT المنطوقان يُحفظان بمصدر `MACHINE_ASR` وثقة الـband. LOW لا ينفذ أي عملية دائمة، والرد C-54. FORGET/DISABLE المنطوقان لا يُنفذان أبدًا في الدور نفسه: سؤال تأكيد، والجواب المكتوب أو الصوتي HIGH ينفذ. الغموض يمر بالتوضيح الموجود. الـDB يفرض ذلك (§4.9.4، E8) | Product Owner، R1 |
| **OD-2** | المصدر الأصلي `MACHINE_ASR` لا يُعاد كتابته، ولا ترقية بالتطابق النصي. التأكيد الكتابي الصريح يُسجَّل في `memory_typed_confirmations` عبر أمر REMEMBER المكتوب أو Open Understanding على دور مكتوب، ويظهر للنموذج. التعارض لقواعد التصحيح وTruth Maintenance (§4.9.5، E9) | Product Owner، R1 |
| **OD-3** | Open Understanding يعمل مع الصوت. HIGH/MEDIUM وفق جدول §4.9.3 بمصدر `MACHINE_ASR` وثقة الـband. LOW بلا أثر دائم من نصه، مع backfill مستقل. الـDB يمنع LOW و`USER_STATED` حتى عند الاستدعاء المباشر (E6، E11، E12) | Product Owner، R1 (رُفضت توصية التخطي) |
| **OD-4** | السحب يمنع المعالجة الجديدة، ويوقف غير المكتملة (حذف المهمة، لا نص، `HELD_CONSENT`)، ولا يحذف التسجيلات. القراءة والحذف والتصدير متاحة. السباقات مختبرة (§4.7، A24) | Product Owner، R1 |
| **OD-5** | حذف التسجيل يحذف الصوت فقط. النص والذاكرة يبقيان، وأوامر التصحيح والنسيان متاحة، وواجهة الحذف تقول ذلك (C-42، C-05) | Product Owner، R1 |
| **OD-6** | `Paths.document` بمساحة الحساب، واستثناء ضيق مثبت من النسخ الاحتياطي. تبقى بعد الخروج لصاحبها فقط، وتُحذف عند الإرسال المؤكد أو الإلغاء أو حذف الحساب. لا `cache` كتخزين دائم | Product Owner، R1 |
| **OD-7** | الـpicker يأخذ نص C-12 بدل `false`، مع حارس VA-6 الضيق: الـpicker لا يلتقط صوتًا، ولا صلاحيات خلفية أو مكالمة مبكرة | Product Owner، R1 |
| **OD-8** | حد 10 دقائق؛ `HIGH ≥ 0.85`، `MEDIUM ≥ 0.65`، وإلا `LOW`؛ 3 تلقائية و5 إجمالًا؛ مع قاعدة الكلمات عالية الأثر (K1–K5) والفشل الآمن إلى LOW. لا ادعاء Calibration (§4.5) | Product Owner، R1 |
| **OD-9** | نص موافقة عام بنطاق الرسائل الصوتية، وإصدار جديد عند S8B-04 للإفصاحات الخاصة بالمزود (VA-11). لا وعد بخصوصية أو عدم تدريب غير متحقق (C-06) | Product Owner، R1 |
| **OD-10** | لا استدعاء مدفوع الآن. مستقبلًا: (أ) smoke واحد لـSpeechmatics في نهاية CP1، و(ب) E2E قصير على Android في CP2. كلٌّ بإذن منفصل وسقف 0.05 USD. لا معيار قبول يعتمد عليهما. يغلقان PC-S1 … PC-S6 لفتح البوابة | Product Owner، R1 |

**لا توجد قرارات مفتوحة.**

### 9.2 قرارات هندسية مشتقة (للمراجعة، دون سؤال)

- العامل بالاستعلام الدوري، لا webhook.
- الالتزام يقوده العميل.
- Definer ذري واحد.
- الـband على مستوى الملاحظة.
- المرساة والقياس من مدة الملف المحلية.
- نص الموافقة عبر `0186`.
- لا مستوى صوت حي.
- إرسال واحد في كل مرة.
- v3 غلاف لـv4.
- سجل التأكيد إضافي.
- النسيان من الخلفية لا يُنفذ من الصوت أبدًا.
- الحذف المنطوق يحتاج تأكيدًا دائمًا.
- `force` لا يُستخدم.
- **(R2)** إعادة الرفع بقيمة نتيجة `ALREADY_ACCEPTED` في begin v1 + قراءة accept v1 القائمة، لا v2 ولا قراءة جديدة.
- **(R2)** منفذ `BatchTranscriptionJobs` منفصل؛ `SpeechRecognitionAdapter` بلا تغيير وبلا ربط إنتاجي.
- **(R2)** المحوّل بلا حالة؛ الـDB يملك `provider_job_id`؛ العامل وحده يسلسل.
- **(R2)** المدة من جدول عينات مسار الصوت، لا من `mvhd`؛ فاحص ذاتي محدود بلا مكتبة؛ التعذر = رفض قبل المزود.
- **(R2)** ثقة الصوت ثابت في الـDB بالمساواة، وفحص بدء يطابق تهيئة TS.

### 9.3 الافتراضات وما لم يُتحقق منه

1. **خصائص Speechmatics:** §2.6 وPC-S1 … PC-S7. لكل منها سلوك آمن ولا يعتمد عليها أي معيار.
2. **`expo-audio` 57.0.4:** الإيقاف عند الخلفية، ودعم المحاكي، ورأس المصادقة في المشغّل، تُثبت مبكرًا في CP2 بلا تكلفة.
3. **استثناء iOS من النسخ الاحتياطي:** البديل وحدة Expo محلية (مسموحة وفق `apps/mobile/README.md`).
4. **SAF:** البديل الكتابة بـ`FileHandle` على دفعات.
5. **16 kHz:** يُثبت بالفحص.
6. **مُصيِّر سياق الذاكرة للرد الأمامي:** لم يُحدد موضعه في هذا البحث. يحدده CP1، ويثبت A15 وصول `source` في الحمولة الخارجة.
7. **صلاحية أجسام الذاكرة المساعدة لـ`MACHINE_ASR`** (§5.4، تحقق CP1).
8. **أرقام الأسطر:** على `a3b04d7a`، وتُعاد قراءتها عند التنفيذ.
9. **التكلفة:** batch Enhanced حوالي 0.75 USD/ساعة (S8B-01 §10.2)، أي حوالي 0.0125 USD لكل دقيقة، و`UNPRICED`.

**تحفظات تنفيذ حقيقية لم تُغلق في R2 (بدليل من الكود، لا افتراض عام):**

10. **بنية ملف المسجّل الحقيقي غير مثبتة حتى CP2.**
    - الدليل: لا يوجد في الريبو اليوم أي مسجّل صوت ولا أي ملف M4A. `expo-audio` غير موجود في
      `apps/mobile/package.json`، وحارس S8B-02 يمنع الصوت في `apps/mobile/src` (`s8b-02-voice-foundation-contract.test.mjs:188-190`).
    - الأثر: إن أخرج مسجّل Android أو iOS بنية خارج §4.6.2 (مثل `stts` بدلتا غير 1024، أو `elst` بإزاحة أكبر، أو `free`
      داخل `mdat`)، فسيرفض الفاحص كل الملاحظات بأمان، دون تكلفة.
    - المعالجة المعلنة: B5 في CP2 يمرر ملفات الأجهزة الحقيقية على الفاحص. أي رفض يُعالج بتغيير إعدادات التسجيل أو بتعديل
      محكوم معلن للحد، لا بتليين صامت.
11. **أن demuxer المزود يتبع فهرس العينات افتراض محدود.**
    - الدليل: لا وثيقة Speechmatics في §2.6 تصف كيف يقرأ الحاوية، والفاحص يثبت الصوت المفهرس فقط.
    - الحد: بايتات غير مفهرسة ≤ 4 KiB، أي حوالي ثانية عند 32 kbps (B5). أسوأ حالة نظرية لإطارات صمت AAC صغيرة جدًا تبلغ
      حوالي 15 ثانية إضافية (4 KiB ÷ ~6 بايت للإطار × 21.3 ms)، أي حوالي 0.003 USD لكل ملف. ملف يفك المزود منه أكثر من المفهرس يُكشف بعد الدفع
      بـ`PROVIDER_DURATION_DISAGREEMENT`، ولا يُمنع قبله. الحد 24 MiB يبقى فوق الكل.
12. **`transcribe` يبقى في `SpeechRecognitionAdapter` بلا ربط.**
    - الدليل: المنفذ (`speech-recognition.adapter.ts`) يعرّف `transcribe` و`openStream` معًا، وعقد S8B-02 الثابت يثبت شكله.
    - الأثر: طريقة Batch غير دائمة تبقى في الواجهة حتى S8B-05، ويُمنع ربطها إنتاجيًا بحارس، لا بحذفها، لأن حذفها يغيّر عقدًا
      مثبتًا خارج نطاق الإصلاح.
13. **حد معدل المزود الفعلي لكل حساب غير مثبت.**
    - الدليل: قيم §4.6.1 (2 POST/ث، و10 GET-or-DELETE/ث لكل نسخة) محافظة ومهيأة، لا مأخوذة من حساب الإنتاج.
    - المعالجة: `429` → `TRANSIENT RATE_LIMITED` مع `Retry-After`، فلا خطأ دائم من حد خاطئ. التحقق ضمن PC-S7.

### 9.4 نتائج معلنة لهذه القرارات

- **إصدار موافقة جديد** عند S8B-04 (المزوّد وصوت قنديل). إن لم تُضف المكالمات معه، فإصدار آخر عند S8B-05. الآلية مبنية
  أصلًا.
- **التصنيف المحافظ** يرفع نسبة الملاحظات LOW. هذا مقصود، ولا يُقاس قبل الصوت الحقيقي.
- **مهمة مجهولة لم يُعرف معرفها** قد تبقى لدى المزود حتى 7 أيام إن لم يثبت PC-S2. هي خطر متبقٍّ معلن ومعدود.
- **MEDIUM لا يصحح حقيقة قائمة عبر الفهم الخلفي.** التصحيح المنطوق الصريح يبقى متاحًا عبر الأمر.
- **(R2) ضبط ثقة P-1 لم يعد تهيئة فقط:** يتطلب Migration لـ`machine_asr_memory_confidence_v1` مع التهيئة المطابقة، وإلا يرفض
  الخادم البدء (§4.9.1). القيم 0.90/0.75 بلا تغيير.
- **(R2) ملف لا تثبت مدته يُرفض بلا تفريغ،** حتى لو كان صوتًا صالحًا يشغله الجهاز. C-29 يغطيه، والملاحظة تبقى للاستماع والحذف.

---

## 10. Implementation Authorization Boundary

**ما فُعل في هذه الجولة:** قراءة الكود على `a3b04d7a`، وكتابة هذا المستند خارج الريبو.

**ما لم يُفعل:**
- لا كود إنتاج، ولا Migration.
- لا Branch، ولا PR، ولا Commit، ولا دفع، ولا دمج.
- لا تعديل لمستندات الريبو.
- لا بوابة فُتحت، ولا API مدفوعة، ولا بيانات حقيقية، ولا تغيير في الاستضافة.
- لا بدء لـCP1.

**ما يلزم قبل بدء CP1:**
1. اعتماد Product Owner الصريح لهذا العقد.
2. اعتماد صفوف C-01 … C-12، وC-54 … C-57، وM-01 … M-03.
3. أمر صريح ببدء CP1.

**ما يلزم لأي استدعاء مدفوع:** إذن منفصل لكل تشغيل، بسقف 0.05 USD (OD-10، PC-D).

**البوابات:** تبقى الأربع `DISABLED` في CP1 وCP2 وعند الإغلاق. فتحها خارج S8B-03.

### المراجعة الذاتية النهائية

| الشرط | النتيجة |
|---|---|
| كل قرار من OD-1 … OD-10 له نتيجة واحدة معتمدة | ✔ §9.1 |
| لا `OPEN DECISION` يكرر أمرًا محسومًا | ✔ لا قرارات مفتوحة |
| لا تناقض بين النص والمخطط والجداول والاختبارات | ✔ §4.9.3 ↔ E6 ↔ F35/F41/F42 ↔ A10/A14/A26؛ §4.9.4 ↔ E8 ↔ F37/F38 ↔ C-54…C-57 ↔ A16؛ §4.9.5 ↔ E9 ↔ F39/F40 ↔ M-01/M-03 ↔ A22 |
| لا مسار يحوّل صوت LOW إلى `USER_STATED` | ✔ الكتّاب الثلاثة (v4، finalize v2، الكاتب الحتمي) يقرؤون المصدر من الدور، وA12 يحصيها |
| Open Understanding لا يُعطَّل للصوت | ✔ §4.9.3؛ حُذف كل نص عن التخطي |
| التأكيدات المكتوبة لا تضيع بالـDeduplication | ✔ §4.9.5؛ A22 |
| لا وعود مبالغ فيها عن Speechmatics | ✔ §4.3، §4.8، C-06؛ لا `exactly-once` خارجي، ولا ادعاء محو للنسخ الاحتياطية |
| لا تغيير لنص أو مسار مكتوب قديم دون ضرورة معلنة | ✔ A21؛ إعادات التثبيت معلنة بالاسم |
| لكل نقطة تنفيذ معيار وإثبات | ✔ A1–A27 (مع A6b)، B1–B14 |
| **R2 / BLOCKER-1:** إعادة الرفع تتوافق مع توقيع begin v1 الفعلي | ✔ §5.2: قيمة `ALREADY_ACCEPTED` فقط، والحقول بمعانيها، والقيم من accept v1 القائم (`0183:2439-2442`)؛ ↔ §4.1 ↔ F2/F3 ↔ A1 (SQL + خدمة) |
| **R2 / BLOCKER-2:** دورة مهمة دائمة بمالك لكل جزء | ✔ §4.10 (العقد، الملكية، الإشارة، الـfakes، لا مسار شبكة ثانٍ) ↔ §4.3 ↔ §4.8 ↔ F9/F10/F10a/F33/F44 ↔ A6/A6b/A8/A25 ↔ §5.8 |
| **R2 / BLOCKER-3:** المدة من مسار الصوت، والتعذر رفض قبل المزود | ✔ §4.6.2 ↔ F12/F43 ↔ A7 ↔ PC-S4؛ الحد 10 دقائق وAAC-LC أحادي بلا تغيير؛ C-29 بلا تغيير |
| **R2 / البند 4:** الثقة لا تخالف الـband ولا تُزوَّر مباشرة | ✔ §4.9.1/§4.9.2 ↔ E6/E8/E13 ↔ F45 ↔ A27 |
| قرارات Product Owner وCopy Gate محفوظة | ✔ OD-1 … OD-10 بلا تغيير؛ Copy Gate 60 صفًا `PROPOSED` بلا تعديل نصي؛ لا Stage ولا CP ثالث |
| لا عيب معروف يمنع صحة الصوت أو خصوصيته يُرحَّل | ✔ التسرّب، وإعادة الرفع، والدور اليتيم، والميكروفون، والتأكيد الضائع، والأوامر المنطوقة، كلها في CP1/CP2 |
| البوابات مغلقة | ✔ |
| لا خطوة تعتمد على استدعاء مدفوع غير مأذون | ✔ §8.4 |

**الحالة:** `FINAL — READY FOR PRODUCT OWNER APPROVAL — IMPLEMENTATION NOT AUTHORIZED`
