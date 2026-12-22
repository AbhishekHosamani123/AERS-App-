-- TESTING ONLY. Opens Lesson 1 for one account, without the baseline or a staff decision.
-- Finish the welcome steps, consent and the quick check in the app first. Never use this for a real student.
with me as (
  update public.profiles set stage = 'active'
  where id = (select id from auth.users where lower(email) = 'you@example.com')
    and stage in ('baseline', 'pathway_review', 'pathway_ack')
  returning id, full_name, stage
), log as (
  insert into public.audit_events(actor_id, action, object_ref, new_value, reason)
  select null, 'test_open_lessons', id::text, 'active', 'Owner testing' from me
)
select full_name, stage from me;
