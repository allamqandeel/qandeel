/**
 * COSMOS-CAMERA-MOTION-UNIFICATION-01 (Task 7) — the CAM01 validation build's entry point. VALIDATION ONLY.
 *
 * Not referenced by `package.json`, `app.config.js`, the router or any production module. It becomes an entry point only
 * when `apps/mobile/scripts/select-cam01-proof-entry.mjs --apply` (CAM01_PROOF=1) points `main` at it for one emulator
 * build, which restores the Product entry afterwards.
 */
import { registerRootComponent } from 'expo';

import { Cam01ProofRoot } from './Cam01ProofRoot';

registerRootComponent(Cam01ProofRoot);
