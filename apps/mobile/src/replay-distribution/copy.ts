/**
 * S8B-07 CP2-B (contract v0.2 FINAL §10) — the ONE place the Replay video's own words are written (the Player bar's
 * «إنشاء فيديو» and the finished-video sheet): its Product Copy Gate (one gate inside CP-2), CLOSED by the Product Owner's
 * R2 FINAL decisions (2026-11-30): every row below is APPROVED as written here, five of them in the Product Owner's own
 * wording (shareDone, publishConfirmText, withdraw, withdrawn, expired).
 *
 * Rules the rows keep (contract §4, §10): no row claims the video was SENT or RECEIVED (Android's chooser hand-over is
 * «فُتحت قائمة المشاركة», never «أُرسل»); no row claims any copy outside QANDEEL can be unpublished or erased (unpublishing
 * stops Public World showing it, nothing more); no row names a server word, a status value, an id, a file, a path or an
 * engineering term. Public World is «العالم العام» in Arabic, always. Unpublishing is «إلغاء النشر» in Arabic, always,
 * never «السحب» / «سحب الفيديو» (the Product Owner's binding rule, 2026-11-30): it removes the video from Public World and
 * stops it being available to the public, and it deletes neither the conversation, nor the Replay, nor a copy saved on the
 * phone or shared outside QANDEEL. The code's own names (withdraw, the route and the state) are not Copy and stay as they are.
 * Fixed Arabic is simplified Modern Standard Arabic and gender-considerate (LANG-01). Two rows are reused VERBATIM from
 * the closed S7-02 gate and are not reopened: «هذا غير متاح الآن.» and «تعذّر ذلك الآن.».
 */
import type { ChromeLanguage } from '../orientation-chrome';

export type ReplayDistributionCopyStatus = 'APPROVED' | 'PROPOSED';

interface Row {
  readonly ar: string;
  readonly en: string;
  readonly status: ReplayDistributionCopyStatus;
  readonly source: string;
}

const approved = (ar: string, en: string): Row => ({ ar, en, status: 'APPROVED', source: 'S8B-07 CP2-B Product Copy Gate (CLOSED, R2 FINAL 2026-11-30)' });
const approvedDist01 = (ar: string, en: string): Row => ({ ar, en, status: 'APPROVED', source: 'S8B-07 CP2-B REPLAY-DIST-01 Copy Gate (CLOSED, FINAL CORRECTION F-1 2026-12-01)' });
const reused = (ar: string, en: string): Row => ({ ar, en, status: 'APPROVED', source: 'S7-02 Product Copy Gate (CLOSED), reused verbatim' });

export const REPLAY_DISTRIBUTION_COPY_ROWS = Object.freeze({
  /** The Replay Player bar's button, shown only when the server says a video can be made. */
  createVideo: approved('إنشاء فيديو', 'Create video'),
  /** While the video is being made, with its percentage. */
  creating: approved('جارٍ إنشاء الفيديو…', 'Creating the video…'),
  title: approved('الفيديو جاهز', 'The video is ready'),
  preview: approved('معاينة الفيديو', 'Preview the video'),
  save: approved('حفظ على الهاتف', 'Save to the phone'),
  saved: approved('حُفظ الفيديو على الهاتف.', 'The video was saved to the phone.'),
  saveDenied: approved('لم يُسمح بحفظ الفيديو في الصور.', 'Saving the video to Photos was not allowed.'),
  share: approved('مشاركة', 'Share'),
  /** Android only (HANDED_TO_SHARE_SHEET): the chooser was opened, nothing more is known. */
  handed: approved('فُتحت قائمة المشاركة.', 'The share menu was opened.'),
  /** iOS only (SHARE_COMPLETED). */
  shareDone: approved('اكتملت عملية المشاركة.', 'Sharing completed.'),
  publish: approved('نشر في العالم العام', 'Publish in Public World'),
  publishConfirmText: approved(
    'سيُعرض هذا الفيديو في العالم العام وفق صلاحيات العرض. يمكنك إلغاء نشره لاحقًا.',
    'This video will be shown in Public World according to its viewing permissions. You can unpublish it later.'),
  publishConfirm: approved('تأكيد النشر', 'Confirm publishing'),
  /**
   * REPLAY-DIST-01 M-2c (0208): under the publish act while the shared Public gate is closed for every Public topic (N-1-B):
   * the act is shown, never hidden, it cannot be pressed, and nothing is prepared. APPROVED in the Product Owner's own
   * Arabic wording (FINAL CORRECTION F-1, 2026-12-01); the English is its translation.
   */
  publishNotOpen: approvedDist01('النشر في العالم العام غير متاح حاليًا.', 'Publishing in Public World is not available right now.'),
  uploading: approved('جارٍ رفع الفيديو…', 'Uploading the video…'),
  cancel: approved('إلغاء', 'Cancel'),
  cancelled: approved('أُلغي.', 'Cancelled.'),
  published: approved('منشور في العالم العام.', 'Published in Public World.'),
  withdraw: approved('إلغاء النشر', 'Unpublish'),
  withdrawn: approved('تم إلغاء نشر الفيديو في العالم العام.', 'The video has been unpublished from Public World.'),
  liveCall: approved('توقف الرفع بسبب المكالمة.', 'Uploading stopped because of the call.'),
  tooLarge: approved('الفيديو أكبر من الحد المسموح به للنشر.', 'The video is larger than the publishing limit.'),
  expired: approved(
    'انتهت مدة هذه النسخة. يمكنك إنشاء فيديو جديد إذا كانت الإعادة لا تزال متاحة.',
    'This copy has expired. You can create a new video if the replay is still available.'),
  /** Closes the sheet and deletes the working copy inside QANDEEL; a copy saved on the phone is not touched. */
  discard: approved('إغلاق وحذف النسخة من التطبيق', 'Close and delete the copy in the app'),
  unavailable: reused('هذا غير متاح الآن.', 'This is not available now.'),
  failed: reused('تعذّر ذلك الآن.', 'That could not be done now.'),
  /** iOS NSPhotoLibraryAddUsageDescription (add-only access; the app never reads Photos for this). */
  photosAddPurpose: approved('يحفظ قنديل في الصور الفيديو الذي يُطلب حفظه فقط.', 'Qandeel saves to Photos only the video you ask it to save.'),
} satisfies Record<string, Row>);

export type ReplayDistributionCopyKey = keyof typeof REPLAY_DISTRIBUTION_COPY_ROWS;

export function replayDistributionCopy(language: ChromeLanguage): Record<ReplayDistributionCopyKey, string> {
  const out = {} as Record<ReplayDistributionCopyKey, string>;
  for (const [k, row] of Object.entries(REPLAY_DISTRIBUTION_COPY_ROWS)) out[k as ReplayDistributionCopyKey] = language === 'ar' ? row.ar : row.en;
  return out;
}
