> **Out of date.** The app now has real accounts and loads from the live site. Follow [PUBLISH.md](PUBLISH.md) instead.

# iOS App for Students — Required Steps & Runbook

**Goal:** a real, installable AERS app for iPhone users (students/clients), the same
way the APK works for Android users.

---

## 1. The rules Apple enforces (why this needs one account)

| Android (done ✅) | iPhone (needs Apple account) |
|---|---|
| APK sideload — share file, install directly. **No account needed.** | Apple does not allow direct file installation. iPhone users install apps via one of ONLY these official channels: |
| Free | 1. **TestFlight** — invite up to 10,000 students, they install the real native app from the TestFlight app. *Needs Apple Developer Program ($99/yr).* |
| | 2. **App Store** — public listing. Same $99/yr + review. |
| | 3. **PWA home-screen install** (free, done already via the hosted web app) — icon on Home Screen opens like an app, **works offline after the first open** (all screens/lessons/quizzes cached; only lesson videos need internet), but it is a web app, not a native binary. |

**There is no Apple-side way around the $99/yr Apple Developer Program for a native
iPhone app — even building the .ipa requires signing credentials from it.** No tool
(including this machine or Expo cloud) can sign iOS apps without it.

## 2. What is already prepared in this project

- `expo-app/app.json` → iOS bundle id **`in.aers.app`**, icons, splash configured.
- `expo-app/App.tsx` → the same offline WebView wrapper used by the Android APK; it
  compiles for iOS unchanged (`react-native-webview` supports iOS).
- `expo-app/eas.json` → **`production-ios`** profile (`distribution: "store"` →
  App Store Connect → TestFlight).
- The native app runs 100% offline (bundles the same `assets/www` you already ship —
  for iOS the www bundle must be added to the iOS side the first time we build; step 5.4).

## 3. What you must do (one-time, ~30 minutes, browser only)

1. Create/verify an **Apple ID** with real name + phone.
2. Enroll in the **Apple Developer Program**: <https://developer.apple.com/programs/enroll/>
   - Select **Individual** (single person, fastest — same-day to 2-day approval).
   - Payment: US$99/year (credit/debit card).
   - After approval the account is ready for apps + TestFlight.
3. Note the **Apple ID email** you enrolled with.

> Android equivalent for reference: Google Play Console is a **$25 one-time** fee
> ($99/yr is Apple-only, recurring).

## 4. What I do the moment you have the account (commands, ~45 min)

```powershell
cd expo-app
npx eas-cli login          # your Apple-ID-linked Expo/Amogh account or the Expo account
npx eas build --platform ios --profile production-ios
#   → builds the signed .ipa in Expo's CLOUD (no Mac needed on your side)
npx eas submit --platform ios --profile production-ios
#   → sends the .ipa to App Store Connect
App Store Connect (web) → TestFlight → add build → invite students by email/link
```

Students install **TestFlight** (free App Store app) → accept the invite link → the AERS
native app installs and updates there, exactly like a normal app. Builds expire every
90 days; we just re-publish an update (free, no new review for internal testing).

## 5. If you prefer the public App Store instead of TestFlight

Same commands, then create the store listing (screenshots, description) and submit for
review. I can prepare the listing text and screenshots from the existing app.

## 6. Independent of all that (availability today)

- **Android students:** share `AERS-v1.2.0.apk` (works now) → later publish on Play
  Store ($25 once) for storefront installation & auto-updates.
- **iPhone students without the $99 account:** hosted PWA install
  (`AERS-Web-App-for-iPhone.zip` → Netlify Drop → link → Add to Home Screen).

---

**Bottom line:** the "actual app" for iPhone = Apple Developer Program ($99/yr) +
TestFlight (or App Store). Everything else is already written and configured here.
