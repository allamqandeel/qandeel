-- =====================================================================================================================
-- 0260 — INTEL-SEMANTIC-REVIEW-01 (ISR-01), ARC 1 G2 Closure: VOICE_RECORDING_V5, the Speechmatics disclosure of calls.
--        Provisional number (integration may renumber it).
--
-- Authority: the Product Owner's "ARC 1 — Final PO Decisions & G2 Closure Directions" (2026-12-15, docs/e2e/
-- intel-semantic-review-01/QANDEEL_INTEL_SEMANTIC_REVIEW_01_FINAL_PO_DECISIONS_G2_CLOSURE_v1.md) §1: DEC-22 row 31 is
-- replaced verbatim by «أثناء المكالمات، يُرسل صوتك إلى Speechmatics لتحويله إلى نص.»; "VOICE_RECORDING_V5 is approved.
-- Consent is re-asked before any voice processing that the new version covers." (DEC-18, the Final Corrective Round.)
--
-- WHAT CHANGES. Exactly what 0234 did for V4, through the same act (0183's voice_private.install_consent_text_v1):
--   VOICE_RECORDING_V5 = V4's fifteen rows, word for word, with ONE new row K-16 (the approved sentence) right after K-07,
--   the Speechmatics row; the two decisions K-14 / K-15 stay the last two rows. One row per line, in order. V5 becomes the
--   one current text; V4 becomes history, installed and unchanged (as V1, V2 and V3 are). K-16's English is PROPOSED for the
--   Product Copy Gate. apps/api/src/voice-media/voice-consent-text.ts and apps/mobile/src/voice-note/voice-note-copy.ts carry
--   the same rows; the deploy guard pins the digests.
--
-- THE RE-ASK. voice_private.consent_state_v1 (0183) is GRANTED_CURRENT only for a grant of the CURRENT text, so from this
-- migration a person who agreed only to V4 is VERSION_NOT_CURRENT, and every voice act refuses CONSENT_REQUIRED until V5 is
-- agreed: a voice message (0234's accept and 0186's acts), Listen / spoken replies (0187 / 0188), and a live call at
-- admission (0189 server_begin_call_v1) and at activation (0191 server_activate_call_v1) - both BEFORE the API opens the
-- call's recognizer (Speechmatics) on the first audio, which it does only on ACTIVE (voice/call/live-call.connection.ts).
-- No function is changed; the call's queue order, permits and latency are untouched.
--
-- WHAT DOES NOT CHANGE. COGNITIVE_ANALYSIS_V1 (byte-exact, NOT installed: the cognition consent catalogue stays empty);
-- every person stays LEGACY; no earlier migration's function or counted edit. The sensitive categories ETHNIC_ORIGIN,
-- GENDER_IDENTITY and CRIMINAL_HISTORY (now APPROVED, §2) carry no PROPOSED-only flag in 0255's SQL: nothing to edit here.
-- =====================================================================================================================

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. VOICE_RECORDING_V5 — K-01 … K-07, K-16, K-08 … K-15, one row per line, in order.
-- ---------------------------------------------------------------------------------------------------------------------
SELECT voice_private.install_consent_text_v1(
  'VOICE_RECORDING_V5',
  $consent_ar$التسجيل الصوتي وصوت قنديل
تُحفظ كل رسالة صوتية تُرسل إلى قنديل تسجيلًا صوتيًا. وإذا استخدمت المكالمات مع قنديل عند توفرها، تُحفظ كل مكالمة تسجيلًا صوتيًا يشمل صوت قنديل كما سُمع فيها.
تُحفظ رسائلك الصوتية وردود قنديل الصوتية ضمن سجل المحادثة، وتظل متاحة للاستماع إليها ما دامت الرسائل موجودة. تُحفظ تسجيلات المكالمات الصوتية لمدة 30 يومًا من تاريخ بدء المكالمة، ثم تُحذف تلقائيًا. يمكنك حذف رسائلك وبياناتك وفق خيارات الحذف والخصوصية المتاحة في التطبيق.
يُحوَّل الكلام إلى نص يفهمه قنديل ويرد عليه، ويمكن الاستماع إلى التسجيل طوال مدة حفظه.
عندما يصبح الصوت متاحًا في إعادة عرض المحادثة، يمكن استخدام التسجيل فيها خلال مدة حفظه، وبطلب منك فقط.
يبقى النص المستخرج في المحادثة بعد حذف التسجيل أو انتهاء مدته، ويبقى ما تذكّره قنديل منه حتى يُصحَّح أو يُطلب نسيانه.
تحوّل خدمة Speechmatics الكلام إلى نص. أثناء تسجيل رسالة صوتية يُرسل صوتك إليها مباشرةً لتحويله لحظيًا، قبل الضغط على «إرسال»، ليصل الرد أسرع؛ ووفق شروطها تعالج هذا الصوت اللحظي في الذاكرة دون حفظه. وبعد الإرسال قد يُرسل إليها التسجيل المحفوظ أيضًا لتحويله، ويطلب قنديل منها حذفه بعد التحويل مباشرة. ولم يأذن لها قنديل باستخدام صوتك في تدريب نماذجها. وإذا ألغيت الرسالة قبل إرسالها، لا يُنشئ قنديل منها رسالة ولا يتذكر منها شيئًا، أما ما وصل إلى الخدمة قبل الإلغاء فيكون قد عولج بالفعل.
أثناء المكالمات، يُرسل صوتك إلى Speechmatics لتحويله إلى نص.
عندما ترسل رسالة صوتية، يرد قنديل بصوته تلقائيًا: يُرسل نص الرد إلى Google لتحويله إلى صوت أثناء كتابته. ويحدث ذلك أيضًا عند الضغط على «استمع»، وفي المكالمات عند توفرها. ولا تُرسل تسجيلاتك إلى Google. وقد يتضمن نص الرد شيئًا مما قلته. ويُحفظ صوت رد قنديل على رسالتك الصوتية ضمن سجل المحادثة، ويظل متاحًا للاستماع إليه ما دامت الرسالة موجودة.
لا تستخدم Google هذا النص لتدريب نماذجها. وقد تحتفظ بالنصوص التي ترصدها أنظمتها كإساءة استخدام محتملة مدة تصل إلى 90 يومًا، وقد يراجعها موظفون مخوّلون لديها وفق شروط خدمتها.
لا يراجع أحد في قنديل تسجيلاتك أو محتواك الصوتي.
قد يلتقط التسجيل أصواتًا قريبة.
النسخة التي تُنزَّل أو تُشارَك تخرج من قنديل ولا يمكن استرجاعها.
يمكن سحب الموافقة في أي وقت من الإعدادات. سحبها يوقف الرسائل الصوتية الجديدة والردود الصوتية والمكالمات و«استمع»، ولا يحذف التسجيلات الحالية.
أوافق وأتابع
ليس الآن$consent_ar$,
  $consent_en$Voice recording and Qandeel's voice
Each voice message sent to Qandeel is kept as an audio recording. If you use calls with Qandeel once they're available, each call is kept as an audio recording that includes Qandeel's voice as heard in it.
Your voice messages and Qandeel's voice replies are kept in the conversation history and stay available to listen to for as long as the messages exist. Voice call recordings are kept for 30 days from the start of the call, then deleted automatically. You can delete your messages and your data with the deletion and privacy options in the app.
Speech is converted to text that Qandeel understands and replies to, and the recording can be listened to while it's kept.
When audio becomes available in Conversation replay, a recording can be used in it while it's kept, and only when you ask.
The transcribed text stays in the conversation after the recording is deleted or expires, and what Qandeel remembers from it stays until it's corrected or forgotten on request.
Speechmatics converts speech to text. While you record a voice message, your voice is streamed to it for live conversion, before you press Send, so the reply comes faster; under its terms, it processes this live audio in memory without storing it. After you send, the saved recording may also be sent to it for conversion, and Qandeel asks it to delete that recording right after conversion. Qandeel hasn't allowed it to use your audio to train its models. If you cancel a message before sending it, Qandeel creates no message and remembers nothing from it, but whatever already reached the service before you cancelled has already been processed.
During calls, your voice is sent to Speechmatics to be converted to text.
When you send a voice message, Qandeel replies in its voice automatically: the text of its reply is sent to Google to turn it into speech as it's written. This also happens when you press Listen, and in calls once they're available. Your recordings aren't sent to Google. The reply text may include something you said. Qandeel's voice reply to your voice message is kept in the conversation history and stays available to listen to for as long as the message exists.
Google doesn't use this text to train its models. It may keep text its systems flag as possible misuse for up to 90 days, and authorized Google staff may review it under Google's service terms.
No one at Qandeel reviews your recordings or voice content.
A recording may capture nearby voices.
A downloaded or shared copy leaves Qandeel and cannot be recalled.
Consent can be withdrawn at any time in Settings. Withdrawing it stops new voice messages, spoken replies, calls and Listen, and doesn't delete existing recordings.
Agree and continue
Not now$consent_en$);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. DEPLOY GUARD: V5 current and exactly the approved rows; V4, V3, V2 and V1 historical and unchanged; the re-ask and
--    the call's admission check still in place; the cognition consent catalogue still empty.
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT count(*) FROM voice_private.consent_texts) <> 5
     OR (SELECT count(*) FROM voice_private.consent_texts t WHERE t.is_current) <> 1
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t
                     WHERE t.purpose = 'VOICE_RECORDING' AND t.version = 'VOICE_RECORDING_V5' AND t.is_current
                       AND t.text_ar_sha256 = '5fc8677ecb56fad9f3548c24a5fc5c5207cf1dfcb84bb7ae170b9432958434d2'
                       AND t.text_en_sha256 = '09d0abfe18dc0d583e1eb4ec9ac77be601dcc6558e394041bdbd32f48019df5a')
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t
                     WHERE t.purpose = 'VOICE_RECORDING' AND t.version = 'VOICE_RECORDING_V4' AND NOT t.is_current
                       AND t.text_ar_sha256 = 'acb1f064ac8a53b90a0e081ad98b7b70508ac565db57a6835f3ec941ff4a64f6'
                       AND t.text_en_sha256 = '6941d721e1c53e03bfa8c7bbbac1cdb6da8d3548e5e77b63489241c85f50c731')
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t
                     WHERE t.purpose = 'VOICE_RECORDING' AND t.version = 'VOICE_RECORDING_V3' AND NOT t.is_current
                       AND t.text_ar_sha256 = '2550241d69c0cf2fc510c3b09e9fa857012ad4fe0360e3febb2b0d7452e0226b'
                       AND t.text_en_sha256 = 'b593945f15f8e0858e35befeef191d89273ab3149cdee28cd5fbcda3e080bec9')
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t
                     WHERE t.purpose = 'VOICE_RECORDING' AND t.version = 'VOICE_RECORDING_V2' AND NOT t.is_current
                       AND t.text_ar_sha256 = '84b546b49ed718f683bc38388c9191310da125b853a6d6d0e2a97466d3141740'
                       AND t.text_en_sha256 = 'c3297ff4142651fb7b175060172c92769570ca636ec3f0572d15bb479dc5ccce')
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t
                     WHERE t.purpose = 'VOICE_RECORDING' AND t.version = 'VOICE_RECORDING_V1' AND NOT t.is_current
                       AND t.text_ar_sha256 = '1c2f6a050372da5175a918d040c1259031df798beff5eacfd2a947f3dc4d3f3d'
                       AND t.text_en_sha256 = 'ea01b715e384c14a239f4e18c0366d77006bb86d931ff326ee95e93c88bd1426') THEN
    RAISE EXCEPTION 'ISR-01 0260: VOICE_RECORDING_V5 must be the current approved text and V1 - V4 historical and unchanged';
  END IF;
  -- The re-ask rests on 0183's state: only a grant of the current text is GRANTED_CURRENT.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'voice_private.consent_state_v1(uuid)'::regprocedure)
       NOT LIKE '%t.version = v_version AND t.is_current%' THEN
    RAISE EXCEPTION 'ISR-01 0260: the voice consent state no longer requires the current text';
  END IF;
  -- Call admission and activation refuse without the current consent (0189 / 0191), before any audio reaches the recognizer.
  IF (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_begin_call_v1(uuid,uuid,uuid,uuid)'::regprocedure)
       NOT LIKE '%voice_private.consent_state_v1(p_user_id) <> ''GRANTED_CURRENT''%'
     OR (SELECT p.prosrc FROM pg_proc p WHERE p.oid = 'public.server_activate_call_v1(uuid,uuid,bigint)'::regprocedure)
       NOT LIKE '%voice_private.consent_state_v1(p_user_id) <> ''GRANTED_CURRENT''%' THEN
    RAISE EXCEPTION 'ISR-01 0260: call admission no longer checks the current voice consent';
  END IF;
  -- COGNITIVE_ANALYSIS_V1 stays NOT installed: the cognition consent catalogue is empty.
  IF EXISTS (SELECT 1 FROM cognition_private.consent_texts) THEN
    RAISE EXCEPTION 'ISR-01 0260: the cognition consent catalogue must stay empty';
  END IF;
END$$;
