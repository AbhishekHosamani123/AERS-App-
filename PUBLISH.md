# Put AERS live and on Google Play

Do these in order. Nothing here is live until you do it.

## 1. Database (Supabase)

1. Create a project at supabase.com. Choose the Mumbai region.
2. Open **SQL Editor**, paste all of `supabase/setup.sql`, and press **Run** once.
   It is made from the two files in `supabase/migrations/`.
3. **Authentication > URL Configuration**: set Site URL to `https://aers-app.vercel.app` and add the redirect URL `https://aers-app.vercel.app/reset`.
4. **Authentication > Emails > SMTP Settings**: turn on custom SMTP.
   - Host `smtp.gmail.com`, port `465`, username and sender email: the AERS Gmail address, sender name `AERS`.
   - Password: a Google **app password** (not the Gmail password). Type it only here, never in a file.
   - **Templates > Confirm sign up**: subject `Your AERS verification code`, body: all of `supabase/email-code.html`.
   - **Sign In / Providers > Email**: Confirm email on, code length 6, expiry 600 seconds.
   - **Rate Limits**: Supabase starts at 30 emails an hour. Raise it before a whole class signs up. Gmail itself allows about 500 a day.
5. Study assistant (optional): deploy the function in `supabase/functions/study-chat`, then add `GROQ_API_KEY` under **Edge Functions > Secrets**. Without it, the app says the assistant is not switched on.

Never share the `service_role` key or the Groq key in chat or email, and never put them in the app.

## 2. Web app (Vercel)

1. **Settings > Environment Variables**: add the two values named in `.env.example`.
2. Deploy. Open the site and create your own account.
3. Run `supabase/seed_admin.sql` with your email. Sign out and in again. You are now the admin.
4. In **Cohorts**, create a college cohort. Give its code to students, and make your reviewers staff.

## 3. Android app

Run inside `expo-app`:

    npx eas-cli login
    npx eas-cli build -p android --profile production

This makes the `.aab` file that Google Play needs. To try it on a phone first, use `--profile preview`, which makes an `.apk`.

The Android app shows the live web app, so most updates only need a web deploy.

## 4. Google Play Console

1. Wait for identity approval, then verify your phone number.
2. Create the app. Package name: `in.aers.app`.
3. Links to enter:
   - Privacy policy: `https://aers-app.vercel.app/privacy`
   - Account deletion: `https://aers-app.vercel.app/delete-account`
4. **App access**: give Google a test account. Reviewers use several phones, so turn on `device_exempt` for that account only (see `supabase/seed_admin.sql`).
5. **Store listing**: Google requires a contact email here and shows it on the Play page. The app's privacy page sends people who cannot sign in to it.
6. New personal accounts must run a closed test with at least 12 testers who stay joined for 14 days in a row. Invite 15 to 20.
7. Then apply for production access.

## Everyday commands

    npm run dev:backend   test database on this computer (test accounts are in scripts/local-backend.mjs)
    npm run dev           the app, using the test database
    npm run dev -- --mode production   the app, using the REAL database
    npm test              database rules, including one device per account
    npm run test:e2e      the whole app in a real browser (stop dev:backend first)
