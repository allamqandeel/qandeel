/**
 * S8B-07 CP2-B (contract v0.2 FINAL §10) — the ONE place the finished-video sheet's own words are written: its Product
 * Copy Gate (one gate inside CP-2). Every row is PROPOSED until the Product Owner approves it; none is approved by this file.
 *
 * Rules the rows keep (contract §4, §10): no row claims the video was SENT or RECEIVED (Android's chooser hand-over is
 * «فُتحت قائمة المشاركة», never «أُرسل»); no row claims any copy outside QANDEEL can be withdrawn or erased (withdrawal stops
 * PUBLIC WORLD showing it, nothing more); no row names a server word, a status value, an id, a file, a path or an
 * engineering term. Fixed Arabic is simplified Modern Standard Arabic and gender-considerate (LANG-01): nouns and passive
 * forms, no second-person verb that marks gender. Two rows are reused VERBATIM from the closed S7-02 gate and are not
 * reopened: «هذا غير متاح الآن.» and «تعذّر ذلك الآن.».
 */
import type { ChromeLanguage } from '../orientation-chrome';

export type ReplayDistributionCopyStatus = 'APPROVED' | 'PROPOSED';

interface Row {
  readonly ar: string;
  readonly en: string;
  readonly status: ReplayDistributionCopyStatus;
  readonly source: string;
}

const proposed = (ar: string, en: string): Row => ({ ar, en, status: 'PROPOSED', source: 'S8B-07 CP2-B Product Copy Gate (PROPOSED)' });
const reused = (ar: string, en: string): Row => ({ ar, en, status: 'APPROVED', source: 'S7-02 Product Copy Gate (CLOSED), reused verbatim' });

export const REPLAY_DISTRIBUTION_COPY_ROWS = Object.freeze({
  title: proposed('الفيديو جاهز', 'The video is ready'),
  preview: proposed('معاينة الفيديو', 'Preview the video'),
  save: proposed('حفظ على الهاتف', 'Save to the phone'),
  saved: proposed('حُفظ الفيديو على الهاتف.', 'The video was saved to the phone.'),
  saveDenied: proposed('لم يُسمح بحفظ الفيديو في الصور.', 'Saving the video to Photos was not allowed.'),
  share: proposed('مشاركة', 'Share'),
  handed: proposed('فُتحت قائمة المشاركة.', 'The share menu was opened.'),
  shareDone: proposed('سُلّم الفيديو إلى التطبيق المختار.', 'The video was handed to the chosen app.'),
  publish: proposed('نشر في PUBLIC WORLD', 'Publish in PUBLIC WORLD'),
  publishConfirmText: proposed(
    'سيُعرض هذا الفيديو في PUBLIC WORLD لمن يُسمح لهم برؤيته. يمكن سحبه لاحقًا من هنا، فيتوقف عرضه في PUBLIC WORLD.',
    'This video will be shown in PUBLIC WORLD to the people allowed to see it. It can be withdrawn later from here, and PUBLIC WORLD stops showing it.'),
  publishConfirm: proposed('تأكيد النشر', 'Confirm publishing'),
  uploading: proposed('جارٍ رفع الفيديو…', 'Uploading the video…'),
  cancel: proposed('إلغاء', 'Cancel'),
  cancelled: proposed('أُلغي.', 'Cancelled.'),
  published: proposed('منشور في PUBLIC WORLD.', 'Published in PUBLIC WORLD.'),
  withdraw: proposed('سحب من PUBLIC WORLD', 'Withdraw from PUBLIC WORLD'),
  withdrawn: proposed('سُحب الفيديو، ولم يعد يُعرض في PUBLIC WORLD.', 'The video was withdrawn and is no longer shown in PUBLIC WORLD.'),
  liveCall: proposed('توقف الرفع بسبب المكالمة.', 'Uploading stopped because of the call.'),
  tooLarge: proposed('الفيديو أكبر من الحد المسموح به للنشر.', 'The video is larger than the publishing limit.'),
  expired: proposed('انتهت مدة هذه النسخة. يمكن تصدير الفيديو من جديد.', 'This copy has expired. The video can be exported again.'),
  discard: proposed('إغلاق وحذف النسخة', 'Close and delete this copy'),
  unavailable: reused('هذا غير متاح الآن.', 'This is not available now.'),
  failed: reused('تعذّر ذلك الآن.', 'That could not be done now.'),
  /** iOS NSPhotoLibraryAddUsageDescription (add-only access; the app never reads Photos for this). */
  photosAddPurpose: proposed('يحفظ قنديل في الصور الفيديو الذي يُطلب حفظه فقط.', 'Qandeel saves to Photos only the video you ask it to save.'),
} satisfies Record<string, Row>);

export type ReplayDistributionCopyKey = keyof typeof REPLAY_DISTRIBUTION_COPY_ROWS;

export function replayDistributionCopy(language: ChromeLanguage): Record<ReplayDistributionCopyKey, string> {
  const out = {} as Record<ReplayDistributionCopyKey, string>;
  for (const [k, row] of Object.entries(REPLAY_DISTRIBUTION_COPY_ROWS)) out[k as ReplayDistributionCopyKey] = language === 'ar' ? row.ar : row.en;
  return out;
}
