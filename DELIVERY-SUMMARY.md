> **Out of date.** The app now has real accounts and loads from the live site. Follow [PUBLISH.md](PUBLISH.md) instead.

# AERS — Production Delivery Summary (v1.3.0)

**Date:** 6 Nov 2026 · **Package:** `in.aers.app` · **versionCode 4 / versionName 1.3.0**

---

## 0-a. v1.3.0 — All journey chapters unlocked (this round)

**APK:** `AERS-v1.3.0.apk` (221.7 MB) · SHA-256 `A6AC785581DC31FB3488EB7C3A826327F32F914ADC4EC08D3E2ECF406EC05821`
Installs cleanly over v1.2.0 / v1.1.0 (same signing key, versionCode 4 > 3).

Change: every journey chapter/level is now openable so all content can be reviewed.

1. **Central switch:** `BRAND.UNLOCK_ALL_CONTENT = true` (`src/branding/brand.ts`) —
   when the sequential release plan returns, flip this single value to `false`.
2. **Journey tab:** chapter nodes no longer padlock or shake; tapping any chapter
   opens it directly (the old local `VERIFY_UNLOCK_ALL` flag now reads the brand switch).
3. **Lesson deep gate removed:** the 🔒 "complete previous level" screen in
   `LessonDetailScreen` is bypassed in this mode — Level 07, 14, 24 …all open with
   full Overview/Notes/Video/Quiz/Worksheet content.

Verified (headless, client-side routing like real taps): Journey shows 0 locked
nodes; levels 07 / 14 / 24 render their lessons; 0 console errors
(`scratch/unlock-all-check.mjs` → exit 0; screenshots `scratch/unlock_all_*.png`).
`tsc --noEmit` clean. iPhone web package re-zipped from the same build.

Not yet done: on-device smoke test (no phone connected during this build).

---

## 0. v1.2.0 — App-wide UI/UX audit & cleanup (prior round)

**APK:** `AERS-v1.2.0.apk` (221.5 MB) · SHA-256 `3C8537E0D1710462812A91EC2FA9554994471C29C14A62BE81B1F724E2FBFEF7`
Installs cleanly over v1.1.0 (same signing key, versionCode 3 > 2).

Fixes shipped:

1. **Rank-holder profile modal (Home) — the root cause of the "image not showing" report:**
   the modal `<img>` used the raw `/students/...` path (breaks under the APK `file://`
   origin) **and** the dialog was trapped inside the leaderboard card by a
   fixed-position containing-block ancestor (blur/transform), so on phones it opened
   off-screen. Now the modal renders through a **portal to `document.body`** and every
   avatar comes through `assetUrl()` with a **branded initials fallback** if a file ever
   fails — no random placeholders.
2. **Top navigation de-cluttered:** the native wrapper header no longer shows
   "Learn · Prepare · Succeed" or an empty white logo dot — just the AERS wordmark and a
   back button that appears only when there is history to go back to.
3. **Lesson screens simplified:** removed the "LEVEL 01 OF 24 · MODULE 01: …" kicker and
   the "M1: Résumé (L05)" module-chips row + duplicate 6-segment bars strip. The header is
   now back-arrow · lesson title · language badge; one selector row of the current
   module's lesson pills **by title only (no L01 codes)**; stage tabs are the single
   progress indicator. Hero card lost its kicker too ("Start Level 01" → "Start this lesson").
   Video-screen copy tightened (no more "Levels 01–04 · Masterclass + AERS Outro ·
   Watermark-Free HD" metadata line).
4. **Journey map labels:** module banners now show name + motto + "3/4" (no "MODULE 1 ·
   Levels 01–04"); "YOU ARE HERE" pin repositioned to the node's upper-left (it used to
   collide with the module banner / clip at the right edge) and un-caps into "You are here".
5. **Home continue-card:** removed the "Module 01" code line (shows the module title only).
6. **Account tab redesign:** removed the stats-trio card (78%/12/18 duplicated the Passport
   card) and the "Personal information" menu row that repeated the header; header no longer
   leaves dead space for the removed overlapping card; long menu labels no longer wrap.
   Destructive **"Clear local data" moved to Settings** (with confirmation dialog) next to
   Log out.
7. **Settings corrected for the education domain:** trip/bus copy replaced (Announcements,
   Journey alerts), version now reads the real `1.1.0` → `1.2.0` from the brand config
   (`BRAND.APP_VERSION`), and the legacy bus icon was replaced.

Verification: repeated headless sweep (17 screens, 390×844) — **0 console errors,
0 failed requests, 0 broken images**; rank modal verified open + image loading
(`scratch/audit5/`+`audit5_report.txt`); `tsc --noEmit` clean.

**iPhone note — what was actually delivered (v1.2.1 package):** an **APK cannot be
installed on an iPhone** (the client's screenshot is iOS previewing the .apk as an
unknown document: "Untitled · data · 232 MB"). Two working options are packaged:

- **iPhone / web app package** — `AERS-Web-App-for-iPhone.zip` (193 MB) contains the
  complete web build now shipped as an installable PWA: manifest, real logo icons,
  `apple-touch-icon`, standalone display meta, and `Add to Home Screen` works on iOS
  Safari. Hosting is one step: drag the `web-app` folder into
  https://app.netlify.com/drop (free, no account needed for drop), then share the link.
  Full steps for the client: `IPHONE-SETUP-GUIDE.txt`.
  **Offline after first open:** `public/sw.js` (shell v2) pre-caches the app shell plus
  all 22.6 MB of static imagery at install, then cache-first serves hashed build assets
  and network-first navigations with a cached-shell fallback (also on host-less 404s).
  Lesson videos stay stream-only — offline lessons fall back to their transcript.
  Proven by killing the test server mid-session: offline reload of `/journey` and deep
  navigation to `/account` still render from cache with **zero broken images**
  (`scratch/true-offline-check.mjs` → exit 0; screenshots `scratch/true_offline_*.png`).
- **Android APK** — `AERS-v1.2.0.apk`, fully offline, unchanged.

A native iOS `.ipa` (TestFlight / App Store, installable by unlimited students) needs
an **Apple Developer Program account ($99/yr)** — the .ipa itself can be built in
**Expo's cloud (EAS), no Mac required** (`eas build --platform ios`), but signing
demands Apple's account. The project is already configured for it: bundle id
`in.aers.app` (`expo-app/app.json`) + `production-ios` profile (`expo-app/eas.json`).
Full decision table + exact runbook: **`DISTRIBUTION-IPHONE.md`**.

## 1. The deliverable

| Item | Value |
|---|---|
| **Production APK** | `D:\ASV\AERS App\AERS-v1.2.0.apk` (221.5 MB) — supersedes v1.1.0 |
| Same file (build output) | `D:\ASV\AERS App\expo-app\android\app\build\outputs\apk\release\app-release.apk` |
| SHA-256 | `2D325686972ED36BA5C8C3880568E333063F696B2C9F5DFEF80F9C25B2612B09` |
| Compatibility | Android 7.0+ (minSdk 24, targetSdk 36), arm64-v8a (all phones ≥ 2019 + Mi A2 class) |
| Permissions requested | **INTERNET only** (+ Android's auto-generated `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, not user-visible) |
| Signing | Android debug keystore (CN=Android Debug); cert SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` — keep this for Google limited-distribution package registration (see `expo-app/DISTRIBUTION.md`) |
| Install method | Sideload (unknown-sources) — no Play account required |

**Download link:** not possible from this machine alone (the APK exists only as a local file).
Share `AERS-v1.1.0.apk` directly (WhatsApp/Drive/USB). At 221.5 MB, WhatsApp requires
document mode; Drive/USB is more reliable. If you later want a permanent link, host it on
Vercel/Drive and register that URL — no code change needed.

Older artifacts in the project root are superseded and must not be installed:
`AERS-App-production-arm64-v1.0.0.apk`, `aers.apk.OLD-dev-server-build-DO-NOT-INSTALL`.

## 2. What's inside the APK (fully offline)

- Complete web build (React/Vite) bundled at `assets/www/` — every screen, quiz, worksheet
  and progress state works with **no internet and no dev server**.
- All **7 available lesson videos** bundled inside the APK (+1 program Outro):
  M1-L1 English+Kannada, M1-L2 English+Kannada, M1-L3 English, M2-L4 English.
- 42 of 48 lesson-video paths intentionally absent: those lessons fall back to the
  built-in transcript mode. To add videos later: drop MP4s into
  `public/videos/Module{N}/Lesson{M}/English.mp4|Kannada.mp4`, then
  `npm run build` → copy `dist` → `expo-app/android/app/src/main/assets/www` →
  `gradlew.bat assembleRelease` (exact steps: `expo-app/DISTRIBUTION.md`, Part 0).
- Release builds can never point at a LAN dev URL (`EXPO_PUBLIC_WEB_URL` honoured only in `__DEV__`).

## 3. UI/UX improvements shipped this round

1. **Journey map right-edge cropping fixed** — the 430px canvas now scales down
   responsively (ResizeObserver, `transform` + height compensation) so no node
   capsule/banner is ever cut off; scroll-to-level works under scaling. Verified at
   390px: `matrix(0.907)`, 0 overflow nodes.
2. **Reduced Journey density/hierarchy** — cleaner pill layout and spacing (also includes
   the earlier pre-audit fixes shipped in the source).
3. **Quiz rules now exactly match the content masters** — bank of 10 per lesson, **5 random
   drawn (Fisher–Yates)** per attempt, **60% to pass**, **max 2 attempts**, **highest valid
   score retained**, explanations after submit, plus the documented
   "Facilitator Revision → new attempt" loop so a learner who fails twice is never stranded
   (stale-closure bug found in testing and fixed).
4. **Official Practical Worksheets for Levels 09–24** — replaced the single generic
   free-text box with **doc-verbatim per-lesson activity fields (125 fields across
   16 lessons)** labelled exactly as in each module master (L9:7, L10:7, L11:8, L12:9,
   L13:5, L14:6, L15:6, L16:10, L17–20: 8 each, L21:8, L22:7, L23:10, L24:10), with auto-save.
5. **Video integration** — dynamic duration/labels from ffprobe-verified metadata
   (`src/data/videoMeta.ts`); transcript fallback for missing files.

## 4. Content verification against the source-of-truth documents

- All **12 documents** verified (10 × docx content masters/guides + 2 × xlsx handover index);
  extracts at `scratch/doc extracts/`.
- Module frameworks, lesson titles, worksheets and locked rules verified verbatim;
  M5's shared 8-field "Practice and Evidence Activity" template confirmed and applied.
- Quiz **answer keys** verified against each doc's approved answers (M2, M3, M4, M5, M6).
- Quiz platform rules confirmed from the docs and implemented (5 random, 60%, 2 attempts,
  no negative marking, explanations after submission).
- **The only factual drift found was fixed:** Module 4 said "*5* error types" but the
  quality master's Root-Cause Log defines **7** (Concept gap, Method selection,
  Calculation/execution, Reading/instruction, Time decision, Guessing/elimination,
  Answer transfer). Aligned across: notes (EN+KN), video script (EN+KN), formula,
  key takeaways, quiz Q1/Q2/Q6 and the human-assessment rubric.

**Content counts:** 21 quiz banks × 10 questions = **210 questions** · 24 lessons / 6 modules ·
**12 documents** (10 docx + 2 xlsx) · **125 worksheet activity fields** (Levels 09–24) ·
**7 videos** bundled of 48 total lesson-video paths (transcript fallback covers the rest).

## 5. Testing results

| Test | Result |
|---|---|
| TypeScript `tsc -b` | ✅ 0 errors |
| Production web build (`npm run build`) | ✅ 136 modules, all 7 videos in `dist/videos` |
| Browser audit (Edge, 390px mobile viewport) | ✅ Journey scale 0 overflow nodes; quiz 2-attempt flow incl. facilitator reset & new draws; L9/L16/L24 worksheet labels verbatim; **0 console errors** |
| Quiz answer keys vs document approved answers | ✅ consistent (M2, M4*, M5, M6, M3 — *M4 re-aligned to 7 types first) |
| APK static verification (`aapt`, `apksigner`) | ✅ versionCode 2 / 1.1.0, minSdk 24 / targetSdk 36, INTERNET-only permissions, signed, all 7 videos + web bundle inside |
| **On-device test (Mi A2, Android 10, fresh install)** | ✅ Installs; cold-start renders offline app; ARTEMIS-driven flow **8/8 steps PASS** — home → Journey tab → Level 01 → Video tab → play → **video genuinely playing (frame transitions verified, no freeze)**; logcat clean (no crash/WebView errors) |
| Emulator test | Skipped — user chose phone test; the machine's AVD has no working system image (incomplete download; `artemis_test` points at an uninstalled android-35 image) |

## 6. Known non-blockers

- Videos still missing for 42 paths by design (client adds later) — transcript fallback engages.
- Install transfers ~221 MB (all videos bundled); users on metered data should sideload over Wi-Fi/PC.
- `android/` is a prebuild-generated bare Gradle project; if you ever run `expo prebuild`
  again, re-apply the manifest permission removals (documented in `DISTRIBUTION.md`).
- npm audit shows 15 dev-tooling advisories (harmless for this delivery; do not run
  `npm audit fix --force` — see DISTRIBUTION.md Part 6).

## 7. Files changed since last commit (key ones)

`src/screens/JourneyScreen.tsx/.css`, `src/screens/LessonDetailScreen.tsx/.css`,
`src/data/module1–6Lessons.ts` (worksheetFields + M4 taxonomy), `src/data/videoMeta.ts` (new),
`vite.config.ts`, `src/app/AppShell.tsx`, `expo-app/App.tsx`, `expo-app/app.json`,
`expo-app/DISTRIBUTION.md`, `expo-app/android/**` (assets/www bundle, version, manifest).
