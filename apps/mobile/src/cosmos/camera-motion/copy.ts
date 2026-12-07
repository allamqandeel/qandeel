/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 — the one control the guided camera adds, in both Product languages.
 *
 * The chip appears only when the person has taken the camera (or a guided move is waiting while they read); pressing it
 * hands the camera back to the guidance. One label for Live and Replay. The Task 7 Product Copy Gate's two rows (the
 * visible label and its accessibility hint) were APPROVED by the Product Owner on 2026-12-07; the gate is CLOSED.
 */
import type { ChromeLanguage } from '../../orientation-chrome';

export const GUIDED_CAMERA_COPY_GATE = Object.freeze({
  status: 'COSMOS-CAMERA-MOTION-UNIFICATION-01 PRODUCT COPY GATE — CLOSED — 2 rows APPROVED (ar + en) by the Product Owner, 2026-12-07',
  proposed: [],
  approved: ['guidedView', 'guidedViewHint'],
} as const);

export interface GuidedCameraCopy { readonly guidedView: string; readonly guidedViewHint: string }

const COPY: Readonly<Record<ChromeLanguage, GuidedCameraCopy>> = Object.freeze({
  ar: { guidedView: 'العرض الموجَّه', guidedViewHint: 'يعيد الكاميرا إلى توجيه قنديل' },
  en: { guidedView: 'Guided view', guidedViewHint: "Returns the camera to QANDEEL's guidance" },
});

export const guidedCameraCopy = (language: ChromeLanguage): GuidedCameraCopy => COPY[language];
