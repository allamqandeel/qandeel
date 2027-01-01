# ANDEEL — R3 WP3 — تقرير فحوص PR 456 وتوصية الدمج (2026-12-31)

**الرأس:** `20b8628e`. **التوصية:** الدمج باستثناءين محددين. لا تصحيح مطلوب في WP3، ولم يُعد تشغيل أي فحص.

> **بعد القرار ([النص](ANDEEL_R3_WP3_MERGE_WP2_INTEGRATION_AND_WP4B_AUTHORIZATION_PO_DECISION_2026-12-31.md) §1):** نُشر الاستثناءان، وأُعيد تشغيل `merge-gate` وحده فسمح بالدمج بالاستثناء. دُمج PR 456 في `main` عند `4ccc0330b925ca7a0a9f0ba7ca311918dfbd09d6`، ومحتواه مطابق للرأس المعتمد. الاسم الدقيق للوظيفة الصغيرة هو `iPhone SE (3rd generation)|iPhone 16e en`، بعلامة `|`. يبقى `NAV-07` و`CI-04` مفتوحين.

## النتائج

| البوابة | النتيجة | السبب |
|---|---|---|
| API CI، وiOS Live Call، وiOS Replay | PASSED | — |
| Mobile CI | ENVIRONMENT FAILED | وظيفة بناء نسخة iPhone لم يستلمها أي جهاز من GitHub. لم تبدأ منها خطوة، فأُلغيت بعد 54 دقيقة ولم تُجرَ تجربة الإقلاع التالية لها. نجحت بقية الوظائف، ومنها Android |
| iOS World، iPhone SE | ENVIRONMENT FAILED | السبب نفسه: لم يستلمها جهاز، وأُلغيت بعد 57 دقيقة |
| iOS World، iPhone 17 بالإنجليزية | NOT TESTED | خمس حالات لم تُختبر، ولم تفشل أي حالة. التفصيل أدناه |
| iOS World، iPhone 17 بالعربية | PASSED | ومنها الحالات الخمس نفسها |
| merge-gate | BLOCKED | لأن كل ما سبق ليس نجاحًا |

نص GitHub في الوظيفتين الملغاتين: `The job was not acquired by Runner of type hosted even after multiple attempts`.

## iPhone 17 بالإنجليزية

- أول ضغطة على «Analysis» بعد فتح التطبيق سُجلت مكتملة، على مكان الزر نفسه، وبقي التطبيق في المحادثة. لذلك لم تُختبر: `P-TAP-RAIL` و`P-TAP` و`F1-RESOLVED` و`P-PAN` و`P-PAN-RAIL`.
- في التشغيل نفسه فتح الزر الخريطة لاحقًا، في `P-LAND` وفي اختبارات اللمس الأصلية، ونجحت كلها.
- **سابق على WP3:** النتيجة نفسها، بالضغطة نفسها والحالات الخمس نفسها، على `main` عند `16905e74` (التشغيل 52920529031، iPhone SE).
- أمر فتح الخريطة في هذه الشاشة لم يتغير في WP3.
- السبب الأصلي غير محدد: لا يوجد تسجيل يبيّن هل وصلت الضغطة إلى التطبيق. مسجل في `NAV-07` وتحت مانع الإطلاق `CI-04`.

**الحكم:** عيب سابق، وليس Regression ثابتًا من WP3. أقول «ليس ثابتًا»، لأن السبب الأصلي لم يُحدد.

## ما لا يثبته هذا الرأس

- إقلاع نسخة iPhone الفعلية لم يُجرَّب عليه، وWP3 غيّر بداية التطبيق. الدليل المتاح: بناء تطبيق الاختبار على iPhone نجح في أربع وظائف، وفُتح وعمل فيها.
- iPhone SE لم يُجرَّب عليه.

**الشرط المقترح:** تُنفذ هاتان الوظيفتان فعليًا في PR الخاص بـWP2، لأن رأسه يحمل WP3 كاملًا، ولا يُدمج WP2 دون نتيجة حقيقية لهما أو قرار مستقل منك. بهذا لا نحتاج إلى دورة إضافية لـWP3.

## نص الاستثناءين (لا يُنشر إلا بعد الاعتماد)

```
ANDEEL-MERGE-EXCEPTION
head: 20b8628e1488ee51c9818d5a03ec6aba0bbbd3ee
gate: Mobile CI
accepts: ENVIRONMENT FAILED
cases: iOS Release simulator app — BUILD PRODUCER
decision: <قرار مالك المنتج>
```

```
ANDEEL-MERGE-EXCEPTION
head: 20b8628e1488ee51c9818d5a03ec6aba0bbbd3ee
gate: iOS World gate (COSMOS stages, touch)
accepts: NOT TESTED
cases: P-TAP-RAIL; P-TAP; F1-RESOLVED; P-PAN; P-PAN-RAIL; iOS World gate — iPhone SE (3rd generation)/iPhone 16e en
decision: <قرار مالك المنتج>
```

الاستثناء لهذا الرأس وحده، ولا يعني نجاح الفحص. بعد نشره يُعاد تشغيل `merge-gate` وحده، ثم الدمج.
