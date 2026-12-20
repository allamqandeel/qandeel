# ANDEEL — FULL IDENTITY MIGRATION-01: external provider actions, in order (PO instructions, v1)

**Status:** PREPARED FOR THE PO (D-7: approved for preparation only). Claude performs **none** of these steps. Nothing
here deletes a resource, buys anything, rotates a credential or adds a charge. Every existing resource is **kept**
until the new configuration is proven (Requirement E).

## 0. Status verified on 19 December 2026 (read-only)

| Provider | Verified | Not verifiable from here (the PO checks) |
|---|---|---|
| GitHub | The repository `allamqandeel/qandeel` is **public**; the name `allamqandeel/andeel` is **free** | — |
| Google Cloud | `gcloud` is signed in. Project `qandeel-replay` is ACTIVE with **billing enabled**. It holds one spike bucket (`qandeel-replay-r7d-spike-20261122`, europe-west1), one artifact repository (`r7d-spike`) and service accounts. There are also two `gen-lang-client-*` projects | Whether any other project is used by the product |
| Firebase / FCM | No `google-services.json` is configured in the local `.env` | The Firebase project, its Android app and FCM status |
| Apple Developer | No CLI or credentials here | Membership status and renewal date; the existing App ID `com.qandeel.mobile`; any APNs key or VoIP certificate |
| Supabase | The hosted project URL is in the local `.env` (host only was read) | Plan / subscription, Auth settings, Storage buckets |
| Expo / EAS | No CLI here and no `eas.json` in the repository | Whether an Expo account or EAS project exists |
| Domains | — | Availability and price of `andeel.com` and `andeel.ai` (purchase is a PO decision) |

## 1. Before the cut-over build (no effect on the current app)

1. **Apple Developer:** first confirm the membership is active. Then:
   1. Certificates, Identifiers & Profiles → Identifiers → **+** → App IDs → App.
   2. Description `ANDEEL`; Bundle ID (explicit) `com.andeel.mobile`.
   3. Enable **Push Notifications**. (VoIP uses PushKit with the `voip` background mode, set in the app, not on the
      App ID.)
   4. Keys: if an APNs authentication key (.p8) already exists, it is team-wide and is **reused** (no new key, no
      rotation). If only certificates exist, create the push certificate for the new App ID.
   5. Profiles: create development and ad-hoc profiles for `com.andeel.mobile` when the first signed device build is
      scheduled (simulator CI needs none).
   6. **Keep** `com.qandeel.mobile` registered. It cannot be renamed, and deleting it is not needed.
2. **Firebase** (the project that serves FCM today):
   1. Project settings → **Add app** → Android, package `com.andeel.mobile`, nickname `ANDEEL Android`.
   2. Download the new `google-services.json`. Keep it **outside the repository** and give its path through the
      build secret (`ANDEEL_ANDROID_GOOGLE_SERVICES_FILE`; the legacy `QANDEEL_…` name also works during the
      migration, D-6).
   3. If FCM is used on iOS, add the iOS app `com.andeel.mobile` too, and upload the APNs key (1.4) to it.
   4. **Keep** the existing `com.qandeel.mobile` app until the ANDEEL build registers push successfully.
3. **Supabase** (hosted development project) → Authentication → URL Configuration:
   1. **Add** `andeel://**` (and any `andeel://` callback the app uses) to the Redirect URLs. **Do not remove**
      `qandeel://` yet.
   2. Email templates: replace the product name in the subject and body only, if they name QANDEEL. Keep a copy of
      the old text.
   3. Change the project display name (optional; the project ref and URL do not change).
4. **Expo / EAS** (only if an Expo account or EAS project is used): the slug `andeel` in `app.json` belongs to the
   cut-over PR. If an EAS project is linked to the slug `qandeel`, create a new EAS project `andeel` at the first EAS
   build. The old `projectId` cannot be renamed and is kept.

## 2. Backup (read-only; needed before any hosted database change)

5. Provide, **for local use at run time only**:
   - a read-only (or owner) Postgres connection string for the hosted project;
   - credentials for the media store (`…_MEDIA_S3_ENDPOINT` / `…_MEDIA_S3_BUCKET`).

   They are typed into the backup command, never written to the repository or to a file Claude creates.

## 3. After the cut-over PR is merged and the window succeeds

6. **Supabase:** remove `qandeel://` from the Redirect URLs, only after the ANDEEL app signs in successfully.
7. **GitHub:** Settings → General → Repository name → `andeel` → Rename. GitHub keeps redirects for the web, git and
   the API. Then update each local clone: `git remote set-url origin https://github.com/allamqandeel/andeel.git`.
8. **Google Cloud (optional):** change the display name of `qandeel-replay` (the project ID cannot change). The spike
   resources stay as they are. Their removal is a separate decision, and is not part of this migration.

## 4. Separate PO decisions (purchases and commercial)

9. **Domains:** buy `andeel.com` and `andeel.ai` (paid). Then set up DNS and the official email (SPF, DKIM, DMARC) at
   the chosen provider.
10. **Store listings:** App Store Connect and Google Play listings are created under ANDEEL at the first submission
    (store fees apply).
