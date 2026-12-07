/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 — the one control the guided camera adds, in both Product languages.
 *
 * The chip appears only when the person has taken the camera (or a guided move is waiting while they read); pressing it
 * hands the camera back to the guidance. One label for Live and Replay. PROPOSED for the Task 7 Product Copy Gate (two
 * rows: the visible label and its accessibility hint); not yet approved by the Product Owner.
 */
import type { ChromeLanguage } from '../../orientation-chrome';

export const GUIDED_CAMERA_COPY_GATE = Object.freeze({
  status: 'COSMOS-CAMERA-MOTION-UNIFICATION-01 PRODUCT COPY GATE — OPEN — 2 rows PROPOSED (ar + en), awaiting the Product Owner',
  proposed: ['guidedView', 'guidedViewHint'],
  approved: [],
} as const);

export interface GuidedCameraCopy { readonly guidedView: string; readonly guidedViewHint: string }

const COPY: Readonly<Record<ChromeLanguage, GuidedCameraCopy>> = Object.freeze({
  ar: { guidedView: 'العرض الموجَّه', guidedViewHint: 'يعيد الكاميرا إلى توجيه قنديل' },
  en: { guidedView: 'Guided view', guidedViewHint: "Returns the camera to QANDEEL's guidance" },
});

export const guidedCameraCopy = (language: ChromeLanguage): GuidedCameraCopy => COPY[language];
