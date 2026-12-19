// T-12P §2.3 — the ONE build-time boundary where environment variables become mobile config.
//
// `app.json` stays the static identity of the app and is untouched. This file only adds `extra`,
// which Expo embeds in the built bundle and `expo-constants` reads back at runtime. Runtime
// Product code never reads `process.env`: it consumes the validated `MobilePublicConfig` built
// from these values by `src/runtime-entry/config/mobile-public-config.ts`.
//
// EVERYTHING PLACED IN `extra` SHIPS INSIDE THE APP BUNDLE AND IS READABLE BY ANYONE WHO HAS THE
// BINARY. Only public facts belong here: the API origin, the Supabase project URL and the
// Supabase publishable key (which Supabase documents as safe to expose because Row Level Security,
// not the key, is the boundary). A Supabase secret key, a provider key, a database password or any
// other private credential must never appear here or anywhere else in this workspace.
//
// Missing values stay `null` on purpose. A build with no configuration produces a bundle that
// fails closed at runtime with a typed error naming the missing keys, rather than a bundle that
// silently points at the wrong backend.
//
// A3-02 — the Android Firebase client configuration (`google-services.json`), which FCM needs to hand this app a device
// token, is a BUILD input: a path the build's secret store provides through `ANDEEL_ANDROID_GOOGLE_SERVICES_FILE`. The
// file is never committed and never read here; Expo copies it into the generated project. Without it the build has no
// FCM token, so it registers no address and receives no Push — it fails closed, and every other part works. No APNs or
// FCM SERVER credential is a mobile input at all: those live only in the API's deployment secrets.
// ANDEEL FULL IDENTITY MIGRATION-01, D-6 (TEMPORARY, remove before commercial release): a build environment that still
// sets QANDEEL_* / EXPO_PUBLIC_QANDEEL_* keeps working; the ANDEEL_* name wins when both are set. Names only are logged.
for (const name of Object.keys(process.env)) {
  const m = /^(EXPO_PUBLIC_)?QANDEEL_(.+)$/u.exec(name);
  if (m === null) continue;
  const current = `${m[1] ?? ''}ANDEEL_${m[2]}`;
  if (process.env[current] === undefined) { process.env[current] = process.env[name]; console.warn(`[env] D-6 legacy fallback: ${current} taken from ${name}`); }
}

module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(process.env.ANDEEL_ANDROID_GOOGLE_SERVICES_FILE ? { googleServicesFile: process.env.ANDEEL_ANDROID_GOOGLE_SERVICES_FILE } : {}),
  },
  extra: {
    ...config.extra,
    /** Origin plus any base path of the ANDEEL API, without a trailing slash. */
    andeelApiBaseUrl: process.env.ANDEEL_API_BASE_URL ?? null,
    /** The Supabase project URL, without a trailing slash. */
    supabaseUrl: process.env.ANDEEL_SUPABASE_URL ?? null,
    /** The Supabase PUBLISHABLE key. Never the secret key. */
    supabasePublishableKey: process.env.ANDEEL_SUPABASE_PUBLIC_KEY ?? null,
    /** S8B-07 CP1-B (INFRA-07): the Replay Media Service's origin, optional; absent, original audio is not fetched. */
    andeelReplayMediaBaseUrl: process.env.ANDEEL_REPLAY_MEDIA_BASE_URL ?? null,
  },
});
