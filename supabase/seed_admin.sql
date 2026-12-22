-- Run ONCE in the Supabase SQL editor, after you create your own account in the app.
-- Replace the email with the one you signed up with.
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'YOUR-EMAIL-HERE');

-- For the test account you give to Google Play review (reviewers use several phones):
-- update public.profiles set device_exempt = true
-- where id = (select id from auth.users where email = 'REVIEW-ACCOUNT-EMAIL');
