-- =====================================================================================================================
-- 0280 — ANDEEL FULL IDENTITY MIGRATION-01: brand-only consent and provider-disclosure versions (decision D-1).
--        Provisional number, after 0279 (the identifier rename); coordinated with the Intelligence workstream.
--
-- Authority: the Product Owner's D-1 (a brand-only version re-asks; docs/brand/ANDEEL_FULL_IDENTITY_MIGRATION_PLAN_v1.md
-- §7) and "ANDEEL — OFFICIAL IDENTITY MIGRATION-01 Resumption & Coordinated Integration Authorization" (2026-12-19), which
-- authorizes completing the approved brand-only consent versions without expanding consent scope or provider permissions.
--
-- WHAT CHANGES. Each current text is installed again under its next version with the brand rule applied and NO other
-- character changed (docs/brand/ANDEEL_BRAND_IDENTITY_MIGRATION_RECORD_v1.md §4: «قنديل» → «أنديل», attached prefixes kept;
-- "a QANDEEL" → "an ANDEEL"; QANDEEL / Qandeel as a word → ANDEEL), through the act that installed its predecessor:
--   VOICE_RECORDING_V6                    = VOICE_RECORDING_V5 (0261), via voice_private.install_consent_text_v1 (0183);
--   PROVIDER_DISCLOSURE_REPLY_V2          = …_REPLY_V1 (0269), via 0265's record_approval_v1 + install_text_v1;
--   PROVIDER_DISCLOSURE_SHARED_WORLD_V2   = …_SHARED_WORLD_V1 (0269), the same acts;
--   PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2   = …_PUBLIC_WORLD_V1 (0269), the same acts;
--   MATCHING_ONBOARDING_ASSISTANCE_V2     = …_V1 (0154), into the same catalogue, the predecessor kept as history.
-- Every new version carries its predecessor's purpose and provider set. The predecessors stay installed, unchanged, as
-- history; their digests, every grant, decision and audit row stay as they are.
--
-- THE RE-ASK follows each catalogue's existing rule, unchanged: only a grant of the CURRENT text counts (voice: 0183's
-- consent_state_v1; onboarding: 0154's grant / state; disclosures: 0265 / 0269's state).
--
-- WHAT DOES NOT CHANGE. No function, table, grant or policy. Disclosure ENFORCEMENT stays OFF (no row is added to
-- disclosure_private.enforcement; installing is not requiring). The operator-installed catalogues
-- (matching_enrollment_private, cognition_private) are not touched: rebranding activates nothing.
-- =====================================================================================================================

-- One transaction: every version is installed, or none is.
BEGIN;

-- ---------------------------------------------------------------------------------------------------------------------
-- 0. PRECONDITIONS: the exact predecessors are current, and disclosure enforcement is off
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regprocedure('public.andeel_keepalive()') IS NULL THEN
    RAISE EXCEPTION 'ANDEEL 0280: 0279 is not applied';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t WHERE t.version = 'VOICE_RECORDING_V5' AND t.is_current
                    AND t.text_ar_sha256 = '5fc8677ecb56fad9f3548c24a5fc5c5207cf1dfcb84bb7ae170b9432958434d2' AND t.text_en_sha256 = '09d0abfe18dc0d583e1eb4ec9ac77be601dcc6558e394041bdbd32f48019df5a') THEN
    RAISE EXCEPTION 'ANDEEL 0280: VOICE_RECORDING_V5 is not the current voice consent text';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM introductions_preparation_private.consent_texts t WHERE t.consent_version = 'MATCHING_ONBOARDING_ASSISTANCE_V1' AND t.is_current
                    AND t.sha256_ar = '0d8cd2313412deda0c67fa0fc937a8bde36750c3e6d8b24ec983ad3b2e4bfa71' AND t.sha256_en = '68edf8a44076a44eb129a3a5e6b74ef319922f16ee63355ead5e16c7f3fa04a1') THEN
    RAISE EXCEPTION 'ANDEEL 0280: MATCHING_ONBOARDING_ASSISTANCE_V1 is not the current onboarding consent text';
  END IF;
  IF (SELECT count(*) FROM disclosure_private.texts t WHERE t.is_current AND (t.service, t.version, t.text_ar_sha256, t.text_en_sha256) IN (
        ('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V1', 'a2b37dcc66951bd6e8a40c801a057b7bb89d3b8f410d3cac7980029271291ead', '3c7ed5b97e27f0ec82c05c710bebeb4093a3f2251554ffaab2c9415a82e0d664'),
        ('SHARED_WORLD', 'PROVIDER_DISCLOSURE_SHARED_WORLD_V1', 'dba13d6606ac96e52decdca6ef46d92872247113d10df01b834ad02c03944095', 'f798c93277234ac89aaa6293dda413fbe4324e9605b1dba2c4c76e53744441ae'),
        ('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V1', '18303d26280fd9551d0b01cc7be62683d075f7e8973aefcc76cc849816751a54', '34fa07aae5bc8b065d1a0134876cc69145278e6880c7e108c2cdaa9b22167e84'))) <> 3 THEN
    RAISE EXCEPTION 'ANDEEL 0280: the 0269 disclosure texts are not the current ones';
  END IF;
  IF EXISTS (SELECT 1 FROM disclosure_private.enforcement) THEN
    RAISE EXCEPTION 'ANDEEL 0280: a disclosure is enforced; a brand-only version is installed only while enforcement is off';
  END IF;
END$$;

-- ---------------------------------------------------------------------------------------------------------------------
-- 1. VOICE_RECORDING_V6 — VOICE_RECORDING_V5's sixteen rows, one per line, in order, the brand rule applied
-- ---------------------------------------------------------------------------------------------------------------------
SELECT voice_private.install_consent_text_v1(
  'VOICE_RECORDING_V6',
  $consent_ar$التسجيل الصوتي وصوت أنديل
تُحفظ كل رسالة صوتية تُرسل إلى أنديل تسجيلًا صوتيًا. وإذا استخدمت المكالمات مع أنديل عند توفرها، تُحفظ كل مكالمة تسجيلًا صوتيًا يشمل صوت أنديل كما سُمع فيها.
تُحفظ رسائلك الصوتية وردود أنديل الصوتية ضمن سجل المحادثة، وتظل متاحة للاستماع إليها ما دامت الرسائل موجودة. تُحفظ تسجيلات المكالمات الصوتية لمدة 30 يومًا من تاريخ بدء المكالمة، ثم تُحذف تلقائيًا. يمكنك حذف رسائلك وبياناتك وفق خيارات الحذف والخصوصية المتاحة في التطبيق.
يُحوَّل الكلام إلى نص يفهمه أنديل ويرد عليه، ويمكن الاستماع إلى التسجيل طوال مدة حفظه.
عندما يصبح الصوت متاحًا في إعادة عرض المحادثة، يمكن استخدام التسجيل فيها خلال مدة حفظه، وبطلب منك فقط.
يبقى النص المستخرج في المحادثة بعد حذف التسجيل أو انتهاء مدته، ويبقى ما تذكّره أنديل منه حتى يُصحَّح أو يُطلب نسيانه.
تحوّل خدمة Speechmatics الكلام إلى نص. أثناء تسجيل رسالة صوتية يُرسل صوتك إليها مباشرةً لتحويله لحظيًا، قبل الضغط على «إرسال»، ليصل الرد أسرع؛ ووفق شروطها تعالج هذا الصوت اللحظي في الذاكرة دون حفظه. وبعد الإرسال قد يُرسل إليها التسجيل المحفوظ أيضًا لتحويله، ويطلب أنديل منها حذفه بعد التحويل مباشرة. ولم يأذن لها أنديل باستخدام صوتك في تدريب نماذجها. وإذا ألغيت الرسالة قبل إرسالها، لا يُنشئ أنديل منها رسالة ولا يتذكر منها شيئًا، أما ما وصل إلى الخدمة قبل الإلغاء فيكون قد عولج بالفعل.
أثناء المكالمات، يُرسل صوتك إلى Speechmatics لتحويله إلى نص.
عندما ترسل رسالة صوتية، يرد أنديل بصوته تلقائيًا: يُرسل نص الرد إلى Google لتحويله إلى صوت أثناء كتابته. ويحدث ذلك أيضًا عند الضغط على «استمع»، وفي المكالمات عند توفرها. ولا تُرسل تسجيلاتك إلى Google. وقد يتضمن نص الرد شيئًا مما قلته. ويُحفظ صوت رد أنديل على رسالتك الصوتية ضمن سجل المحادثة، ويظل متاحًا للاستماع إليه ما دامت الرسالة موجودة.
لا تستخدم Google هذا النص لتدريب نماذجها. وقد تحتفظ بالنصوص التي ترصدها أنظمتها كإساءة استخدام محتملة مدة تصل إلى 90 يومًا، وقد يراجعها موظفون مخوّلون لديها وفق شروط خدمتها.
لا يراجع أحد في أنديل تسجيلاتك أو محتواك الصوتي.
قد يلتقط التسجيل أصواتًا قريبة.
النسخة التي تُنزَّل أو تُشارَك تخرج من أنديل ولا يمكن استرجاعها.
يمكن سحب الموافقة في أي وقت من الإعدادات. سحبها يوقف الرسائل الصوتية الجديدة والردود الصوتية والمكالمات و«استمع»، ولا يحذف التسجيلات الحالية.
أوافق وأتابع
ليس الآن$consent_ar$,
  $consent_en$Voice recording and ANDEEL's voice
Each voice message sent to ANDEEL is kept as an audio recording. If you use calls with ANDEEL once they're available, each call is kept as an audio recording that includes ANDEEL's voice as heard in it.
Your voice messages and ANDEEL's voice replies are kept in the conversation history and stay available to listen to for as long as the messages exist. Voice call recordings are kept for 30 days from the start of the call, then deleted automatically. You can delete your messages and your data with the deletion and privacy options in the app.
Speech is converted to text that ANDEEL understands and replies to, and the recording can be listened to while it's kept.
When audio becomes available in Conversation replay, a recording can be used in it while it's kept, and only when you ask.
The transcribed text stays in the conversation after the recording is deleted or expires, and what ANDEEL remembers from it stays until it's corrected or forgotten on request.
Speechmatics converts speech to text. While you record a voice message, your voice is streamed to it for live conversion, before you press Send, so the reply comes faster; under its terms, it processes this live audio in memory without storing it. After you send, the saved recording may also be sent to it for conversion, and ANDEEL asks it to delete that recording right after conversion. ANDEEL hasn't allowed it to use your audio to train its models. If you cancel a message before sending it, ANDEEL creates no message and remembers nothing from it, but whatever already reached the service before you cancelled has already been processed.
During calls, your voice is sent to Speechmatics to be converted to text.
When you send a voice message, ANDEEL replies in its voice automatically: the text of its reply is sent to Google to turn it into speech as it's written. This also happens when you press Listen, and in calls once they're available. Your recordings aren't sent to Google. The reply text may include something you said. ANDEEL's voice reply to your voice message is kept in the conversation history and stays available to listen to for as long as the message exists.
Google doesn't use this text to train its models. It may keep text its systems flag as possible misuse for up to 90 days, and authorized Google staff may review it under Google's service terms.
No one at ANDEEL reviews your recordings or voice content.
A recording may capture nearby voices.
A downloaded or shared copy leaves ANDEEL and cannot be recalled.
Consent can be withdrawn at any time in Settings. Withdrawing it stops new voice messages, spoken replies, calls and Listen, and doesn't delete existing recordings.
Agree and continue
Not now$consent_en$);

-- ---------------------------------------------------------------------------------------------------------------------
-- 2. THE PROVIDER DISCLOSURES, V2 of each: recorded and installed through 0265's guarded operator acts, NOT enforced
-- ---------------------------------------------------------------------------------------------------------------------
SELECT disclosure_private.record_approval_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V2',
  'bd76d75e8539644ff77ff6a1fc0c7210129ed855b4abb879cf2c02e97a92264f',
  '42d83dd344e285f04cd02ebf9a31f27226898b65e7399ad8132f869796f822da',
  ARRAY['DEEPSEEK', 'OPENAI'], 'Product Owner, "ANDEEL - OFFICIAL IDENTITY MIGRATION-01 Resumption & Coordinated Integration Authorization", 2026-12-19 (D-1: brand-only version of PROVIDER_DISCLOSURE_REPLY_V1, re-asked)');
SELECT disclosure_private.install_text_v1('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V2',
  $disclosure_ar$ردود أنديل

لكي يكتب أنديل ردوده في المحادثات المكتوبة والصوتية، وفي المكالمات، تُرسل رسالتك، أو كلامك بعد تحويله إلى نص، مع جزء من المحادثة وما يعرفه أنديل عنك مما يساعده على الرد، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.

لا يستطيع أنديل حذف ما سبق إرساله إليها مباشرةً.

دون موافقتك، لا يستطيع أنديل كتابة ردوده.$disclosure_ar$,
  $disclosure_en$ANDEEL's replies

So that ANDEEL can write its replies in written and voice conversations, and in calls, your message, or your speech once turned into text, is sent to OpenAI or DeepSeek, depending on the model in use, together with part of the conversation and what ANDEEL knows about you that helps it reply.

ANDEEL cannot directly delete what has already been sent there.

Without your consent, ANDEEL cannot write its replies.$disclosure_en$,
  ARRAY['DEEPSEEK', 'OPENAI']);

SELECT disclosure_private.record_approval_v1('SHARED_WORLD', 'PROVIDER_DISCLOSURE_SHARED_WORLD_V2',
  'e0e39a872e1783f765e048f546003463dcb2ffc16b0599c09269bfe21a4547c4',
  '351846f17b06c8aca054a9152ad66f1633ed77491e908b7494bbd0a9542d249c',
  ARRAY['DEEPSEEK', 'OPENAI'], 'Product Owner, "ANDEEL - OFFICIAL IDENTITY MIGRATION-01 Resumption & Coordinated Integration Authorization", 2026-12-19 (D-1: brand-only version of PROVIDER_DISCLOSURE_SHARED_WORLD_V1, re-asked)');
SELECT disclosure_private.install_text_v1('SHARED_WORLD', 'PROVIDER_DISCLOSURE_SHARED_WORLD_V2',
  $disclosure_ar$أنديل في العالم المشترك

لكي يفهم أنديل ما يُكتب في العالم المشترك وينظمه ويرد فيه، تُرسل رسائل أعضائه وأسماؤهم، وما يعرفه أنديل عن هذا العالم، وما سمح أعضاؤه بمشاركته فيه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.

لا يستطيع أنديل حذف ما سبق إرساله إليها مباشرةً.$disclosure_ar$,
  $disclosure_en$ANDEEL in Shared World

So that ANDEEL can understand, organise and reply to what is written in a Shared World, its members' messages and names, what ANDEEL knows about that World and what its members allowed to be shared there are sent to OpenAI or DeepSeek, depending on the model in use.

ANDEEL cannot directly delete what has already been sent there.$disclosure_en$,
  ARRAY['DEEPSEEK', 'OPENAI']);

SELECT disclosure_private.record_approval_v1('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2',
  '24819feb66cfaf9cb0516f205a1db60e5a750d498c74a3b2d20728f82dc82f12',
  '5c899f4bd0447118dc1dfc37b54c3aab26b35268194bc92305882158198ad697',
  ARRAY['DEEPSEEK', 'OPENAI'], 'Product Owner, "ANDEEL - OFFICIAL IDENTITY MIGRATION-01 Resumption & Coordinated Integration Authorization", 2026-12-19 (D-1: brand-only version of PROVIDER_DISCLOSURE_PUBLIC_WORLD_V1, re-asked)');
SELECT disclosure_private.install_text_v1('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2',
  $disclosure_ar$أنديل في العالم العام

لكي يفهم أنديل ما يُنشر في العالم العام ويرد في نقاشاته عندما يُطلب منه ذلك، يُرسل نص ما تنشره فيه وما تكتبه عنه، والنقاش الذي يُطلب منه الرد فيه مع موضوعه، إلى OpenAI أو DeepSeek بحسب النموذج المستخدم.

لا يستطيع أنديل حذف ما سبق إرساله إليها مباشرةً.$disclosure_ar$,
  $disclosure_en$ANDEEL in Public World

So that ANDEEL can understand what is published in Public World and reply in its discussions when asked, the text of what you publish there and what you write about it, and the discussion it is asked to reply in, with its topic, are sent to OpenAI or DeepSeek, depending on the model in use.

ANDEEL cannot directly delete what has already been sent there.$disclosure_en$,
  ARRAY['DEEPSEEK', 'OPENAI']);

-- ---------------------------------------------------------------------------------------------------------------------
-- 3. MATCHING_ONBOARDING_ASSISTANCE_V2 — the one current onboarding consent text; V1 stays installed as history
-- ---------------------------------------------------------------------------------------------------------------------
UPDATE introductions_preparation_private.consent_texts SET is_current = false WHERE consent_version = 'MATCHING_ONBOARDING_ASSISTANCE_V1' AND is_current;
INSERT INTO introductions_preparation_private.consent_texts
  (consent_version, purpose, text_ar, text_en, sha256_ar, sha256_en, is_current)
SELECT v, 'MATCHING_ONBOARDING_ASSISTANCE', ar, en,
       encode(sha256(convert_to(ar, 'UTF8')), 'hex'), encode(sha256(convert_to(en, 'UTF8')), 'hex'), true
  FROM (VALUES ('MATCHING_ONBOARDING_ASSISTANCE_V2',
    $onboarding_ar$يعرض أنديل ما يعرفه عنك من محادثاتك السابقة، معلومةً تلو الأخرى، لتأكيدها أو تصحيحها أو رفضها أثناء التحضير للتعارف. لا يُستخدم ذلك لتقييم أي شخص، ولا يُعرض على أحد، ويمكن إلغاء هذا الإذن في أي وقت.$onboarding_ar$,
    $onboarding_en$ANDEEL shows what it knows about you from your past conversations, one item at a time, for you to confirm, correct or reject while you prepare for Introductions. It is not used to evaluate anyone and is not shown to anyone. You can withdraw this permission at any time.$onboarding_en$)) AS t(v, ar, en);

-- ---------------------------------------------------------------------------------------------------------------------
-- 4. POSTCONDITION: the new versions current, byte-exact; the predecessors history, unchanged; nothing enforced
-- ---------------------------------------------------------------------------------------------------------------------
DO $$
BEGIN
  IF (SELECT count(*) FROM voice_private.consent_texts t WHERE t.is_current) <> 1
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t WHERE t.purpose = 'VOICE_RECORDING' AND t.version = 'VOICE_RECORDING_V6'
                       AND t.is_current AND t.text_ar_sha256 = '8d5d32031239a09e181fca1d73ec98c2c9d8458ed9274e3febd8c418be50ae17' AND t.text_en_sha256 = 'b73da40bd05bc5842d25575aa166e9732b062cc714a2181027bebe5549c19c1e')
     OR NOT EXISTS (SELECT 1 FROM voice_private.consent_texts t WHERE t.version = 'VOICE_RECORDING_V5' AND NOT t.is_current
                       AND t.text_ar_sha256 = '5fc8677ecb56fad9f3548c24a5fc5c5207cf1dfcb84bb7ae170b9432958434d2' AND t.text_en_sha256 = '09d0abfe18dc0d583e1eb4ec9ac77be601dcc6558e394041bdbd32f48019df5a') THEN
    RAISE EXCEPTION 'ANDEEL 0280: VOICE_RECORDING_V6 must be the one current text and VOICE_RECORDING_V5 history, unchanged';
  END IF;
  IF (SELECT count(*) FROM disclosure_private.texts t WHERE t.is_current) <> 3
     OR EXISTS (
       SELECT 1 FROM (VALUES
        ('REPLY', 'PROVIDER_DISCLOSURE_REPLY_V2', 'bd76d75e8539644ff77ff6a1fc0c7210129ed855b4abb879cf2c02e97a92264f', '42d83dd344e285f04cd02ebf9a31f27226898b65e7399ad8132f869796f822da', 'PROVIDER_DISCLOSURE_REPLY_V1', 'a2b37dcc66951bd6e8a40c801a057b7bb89d3b8f410d3cac7980029271291ead', '3c7ed5b97e27f0ec82c05c710bebeb4093a3f2251554ffaab2c9415a82e0d664'),
        ('SHARED_WORLD', 'PROVIDER_DISCLOSURE_SHARED_WORLD_V2', 'e0e39a872e1783f765e048f546003463dcb2ffc16b0599c09269bfe21a4547c4', '351846f17b06c8aca054a9152ad66f1633ed77491e908b7494bbd0a9542d249c', 'PROVIDER_DISCLOSURE_SHARED_WORLD_V1', 'dba13d6606ac96e52decdca6ef46d92872247113d10df01b834ad02c03944095', 'f798c93277234ac89aaa6293dda413fbe4324e9605b1dba2c4c76e53744441ae'),
        ('PUBLIC_WORLD', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V2', '24819feb66cfaf9cb0516f205a1db60e5a750d498c74a3b2d20728f82dc82f12', '5c899f4bd0447118dc1dfc37b54c3aab26b35268194bc92305882158198ad697', 'PROVIDER_DISCLOSURE_PUBLIC_WORLD_V1', '18303d26280fd9551d0b01cc7be62683d075f7e8973aefcc76cc849816751a54', '34fa07aae5bc8b065d1a0134876cc69145278e6880c7e108c2cdaa9b22167e84')) AS x(service, version, ar, en, prior, prior_ar, prior_en)
        WHERE NOT EXISTS (SELECT 1 FROM disclosure_private.texts t JOIN disclosure_private.approved_texts a USING (service, version)
                           WHERE t.service = x.service AND t.version = x.version AND t.is_current
                             AND t.text_ar_sha256 = x.ar AND t.text_en_sha256 = x.en AND a.text_ar_sha256 = x.ar AND a.text_en_sha256 = x.en
                             AND t.providers = ARRAY['DEEPSEEK', 'OPENAI'] AND a.providers = ARRAY['DEEPSEEK', 'OPENAI'])
           OR NOT EXISTS (SELECT 1 FROM disclosure_private.texts t WHERE t.service = x.service AND t.version = x.prior AND NOT t.is_current
                             AND t.text_ar_sha256 = x.prior_ar AND t.text_en_sha256 = x.prior_en)) THEN
    RAISE EXCEPTION 'ANDEEL 0280: the V2 disclosures are not installed byte-exact, or a V1 changed';
  END IF;
  IF EXISTS (SELECT 1 FROM disclosure_private.enforcement)
     OR disclosure_private.in_force_v1('REPLY') OR disclosure_private.in_force_v1('SHARED_WORLD') OR disclosure_private.in_force_v1('PUBLIC_WORLD') THEN
    RAISE EXCEPTION 'ANDEEL 0280: a disclosure is in force; a brand-only version must not start enforcement';
  END IF;
  IF (SELECT count(*) FROM introductions_preparation_private.consent_texts t WHERE t.is_current) <> 1
     OR NOT EXISTS (SELECT 1 FROM introductions_preparation_private.consent_texts t WHERE t.consent_version = 'MATCHING_ONBOARDING_ASSISTANCE_V2'
                       AND t.is_current AND t.sha256_ar = 'f5393a480189dfff7a65e2283b987e1c2e2a5a1c7cdd454758233e50d00021a2' AND t.sha256_en = 'b4b8b16df5e170f6cdf4626b728d8a94d3b87698d14b801942aa3fb74fd83ca0')
     OR NOT EXISTS (SELECT 1 FROM introductions_preparation_private.consent_texts t WHERE t.consent_version = 'MATCHING_ONBOARDING_ASSISTANCE_V1' AND NOT t.is_current
                       AND t.sha256_ar = '0d8cd2313412deda0c67fa0fc937a8bde36750c3e6d8b24ec983ad3b2e4bfa71' AND t.sha256_en = '68edf8a44076a44eb129a3a5e6b74ef319922f16ee63355ead5e16c7f3fa04a1') THEN
    RAISE EXCEPTION 'ANDEEL 0280: MATCHING_ONBOARDING_ASSISTANCE_V2 must be the one current text and MATCHING_ONBOARDING_ASSISTANCE_V1 history, unchanged';
  END IF;
END$$;

COMMIT;
