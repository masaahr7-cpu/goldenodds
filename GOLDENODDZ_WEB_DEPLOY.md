# GOLDENODDS Web + PWA Deployment Guide (`goldenoddz.com`)

The Web app and installable iOS/Android PWA live in `public/` inside the **same project** as the untouched Android app. Both share the exact same Firebase project (`com-aistudio-goldenodds-a18ed`), Authentication, Firestore database (`ai-studio-android-goldenod-2e628a51-ad69-4668-981f-184e1a5d0f38`), slips, booking codes, and One Account real-time sync.

> **Android APK/AAB safety:** Nothing inside `app/`, Gradle configs, signing configs, or `AndroidManifest.xml` was modified.

## 1. Enable Auth Domains & Sign-In Methods
In Firebase Console → **Authentication**:
1. **Settings → Authorized domains** → Add:
   - `goldenoddz.com`
   - `www.goldenoddz.com`
2. **Sign-in method** → Confirm these are enabled:
   - Email/Password (and Email link passwordless sign-in)
   - Phone (for `+255` OTP verification)
   - Google

## 2. Configure Backend Slip Service Secrets (Server-Side Only)
Never place API keys in `public/`. Set them as Cloud Functions secrets:
```bash
firebase functions:secrets:set SLIP_SERVICE_BASE_URL --project com-aistudio-goldenodds-a18ed
firebase functions:secrets:set SLIP_SERVICE_API_KEY --project com-aistudio-goldenodds-a18ed
```
Deploy Cloud Functions and Firestore rules:
```bash
firebase deploy --only functions,firestore:rules --project com-aistudio-goldenodds-a18ed
```

## 3. Deploy Web & PWA to Firebase Hosting
```bash
firebase deploy --only hosting --project com-aistudio-goldenodds-a18ed
```

## 4. Connect Custom Domain (`goldenoddz.com`)
In Firebase Console → **Hosting → Add custom domain**:
1. Enter `goldenoddz.com` (and optionally redirect `www.goldenoddz.com` → `goldenoddz.com`).
2. Add the DNS `A` and `TXT` records shown by Firebase at your domain registrar.
3. Wait for automatic HTTPS/SSL certificate provisioning (typically 10–60 minutes).

## 5. Verify After Launch
- **Clean URLs**: `/`, `/live`, `/paste-slip`, `/converter`, `/ranks`, `/tipsters`, `/my-slips`, `/compose`, `/account`, `/slip/sportybet/5YDDMK`
- **Hidden Admin status**: `/admin/system` (founder email verified only)
- **Android PWA install**: Visit `https://goldenoddz.com` in Chrome → tap **Install App** banner
- **iOS PWA install**: Visit `https://goldenoddz.com` in Safari → tap **Share (↑)** → **Add to Home Screen**
- **One Account sync**: Sign in on Android and Web with the same email or phone number → verify profile, My Slips, My Acca, favourites, followed tipsters, converted codes, and device list sync both ways.
