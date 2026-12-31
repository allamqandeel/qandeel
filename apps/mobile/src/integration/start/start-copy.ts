/**
 * R3 WP3 (`QAN-BL-MOB-07`, `QAN-BL-CONV-02`) — the words of starting, of not being able to, and of coming back.
 * APPROVED by the Product Owner (2026-12-31): simplified Modern Standard Arabic and English.
 */
import type { ChromeLanguage } from '../../orientation-chrome';

const COPY = {
  ar: {
    starting: 'لحظة من فضلك.',
    offline: 'تعذّر الوصول إلى أنديل. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة.',
    gone: 'هذه المحادثة لم تعد متاحة.',
    failed: 'تعذّر فتح المحادثة.',
    refused: 'تعذّر تشغيل أنديل. أعد فتح التطبيق، وإذا استمرت المشكلة، تحقّق من توفر تحديث.',
    tryAgain: 'إعادة المحاولة',
    newConversation: 'محادثة جديدة',
    previous: 'متابعة المحادثة السابقة',
    lostWrite: 'تعذّر حفظ آخر تغيير على هذا الهاتف. قد لا تجده إذا أغلقت التطبيق.',
    dismiss: 'حسنًا',
  },
  en: {
    starting: 'One moment.',
    offline: "ANDEEL can't be reached. Check your internet connection, then try again.",
    gone: 'This conversation is no longer available.',
    failed: "The conversation didn't open.",
    refused: "ANDEEL couldn't start. Reopen the app. If the problem persists, check for an update.",
    tryAgain: 'Try again',
    newConversation: 'New conversation',
    previous: 'Continue the previous conversation',
    lostWrite: "The last change couldn't be saved on this phone. It may be missing if you close the app.",
    dismiss: 'OK',
  },
} as const;

export const startCopy = (language: ChromeLanguage) => COPY[language];
