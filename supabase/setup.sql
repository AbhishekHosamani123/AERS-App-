-- AERS database setup. Paste ALL of this into Supabase > SQL Editor and press Run, once.
-- Made from supabase/migrations/. If anything fails, nothing is changed.
begin;
-- =====================================================================
-- AERS core schema.
--
-- Security model
--   * Every table has RLS enabled and NO direct grants. The app can only go
--     through the aers_* functions below.
--   * Every function (except aers_claim_device) first calls
--     private.require_active(), which only lets through the ONE device that
--     currently holds the account.
--   * Learners can never verify their own evidence. Only reviewers/admins in
--     the learner's institution can, and every decision is audited.
-- =====================================================================

create schema if not exists private;

-- ------------------------------ tables -------------------------------

create table public.app_settings (
  key text primary key,
  value jsonb not null
);
insert into public.app_settings(key, value) values
  ('quiz_pass_percent', '60'),
  ('quiz_max_attempts', '2'),
  ('quiz_questions', '5'),
  ('evidence_min_score', '6'),
  ('consent_version', '"v2.0"'),
  ('ai_daily_limit', '40');

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions(id) on delete cascade,
  name text not null,
  join_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'learner' check (role in ('learner','reviewer','admin')),
  full_name text not null default '',
  phone text not null default '',
  programme text not null default '',
  study_year text not null default '',
  career_interest text not null default '',
  support_preference text not null default '',
  language text not null default 'en' check (language in ('en','kn')),
  institution_id uuid references public.institutions(id) on delete set null,
  cohort_id uuid references public.cohorts(id) on delete set null,
  stage text not null default 'consent'
    check (stage in ('consent','orientation','baseline','pathway_review','pathway_ack','active','hold')),
  -- Only for accounts that must work on several phones (e.g. Google Play review).
  device_exempt boolean not null default false,
  deleting_at timestamptz,
  created_at timestamptz not null default now()
);

-- One row per account = one device per account.
create table public.active_devices (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  device_id text not null,
  device_label text not null default '',
  session_id text not null,
  claimed_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  version text not null,
  decision text not null check (decision in ('agreed','clarification','withdrawn')),
  items jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.baselines (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  answers jsonb not null default '{}',
  submitted_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.pathways (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  decision text not null check (decision in ('approved','action_required','hold')),
  strength text not null default '',
  priority_gap text not null default '',
  module1_focus text not null default '',
  note text not null default '',
  decided_by uuid,
  decided_at timestamptz not null default now(),
  acknowledged_at timestamptz
);

-- Lessons 1-24 are the six modules. Lesson 25 is the Week 15 final demonstration.
create table public.lesson_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id int not null check (lesson_id between 1 and 25),
  steps text[] not null default '{}',
  drafts jsonb not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table public.quiz_keys (
  lesson_id int not null,
  question_id int not null,
  correct_index int not null,
  primary key (lesson_id, question_id)
);

create table public.quiz_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id int not null,
  answers jsonb not null,
  score int not null,
  passed boolean not null,
  created_at timestamptz not null default now()
);
create index on public.quiz_attempts(user_id, lesson_id);

create table public.quiz_grants (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id int not null,
  granted_by uuid,
  created_at timestamptz not null default now()
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id int not null check (lesson_id between 1 and 25),
  version int not null,
  response jsonb not null default '{}',
  file_path text,
  file_name text,
  ai_used boolean not null,
  ai_note text not null default '',
  status text not null default 'submitted'
    check (status in ('submitted','under_review','verified','verified_with_revision','evidence_pending','rejected','hold')),
  submitted_at timestamptz not null default now(),
  unique (user_id, lesson_id, version)
);
create index on public.submissions(status, submitted_at);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  reviewer_id uuid,
  reviewer_name text not null default '',
  scores int[] not null,
  total int not null,
  decision text not null
    check (decision in ('verified','verified_with_revision','evidence_pending','rejected','hold')),
  feedback text not null,
  due_date date,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.reviews(submission_id);

create table public.module_decisions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  module_id int not null check (module_id between 1 and 6),
  decision text not null check (decision in ('verified','conditional','intervention','hold')),
  note text not null default '',
  decided_by uuid,
  created_at timestamptz not null default now()
);

create table public.guided_sessions (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts(id) on delete cascade,
  week int not null check (week between 3 and 16),
  title text not null,
  starts_at timestamptz not null,
  mode text not null default 'online' check (mode in ('online','in_person')),
  location text not null default '',
  cancelled boolean not null default false,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table public.attendance (
  session_id uuid not null references public.guided_sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('present','absent','late','excused')),
  commitment text not null default '',
  marked_by uuid,
  updated_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

create table public.passports (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  status text not null check (status in ('issued','withheld','revoked')),
  passport_no text unique,
  note text not null default '',
  decided_by uuid,
  decided_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications(user_id, id desc);

create table public.support_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('technical','learning','privacy','assessment','wellbeing','ai_report')),
  message text not null,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now()
);

create table public.ai_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null default current_date,
  used int not null default 0,
  primary key (user_id, day)
);

-- Append-only. No foreign key: history survives account deletion, holding only ids.
create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  object_ref text not null default '',
  prior_value text,
  new_value text,
  reason text not null default '',
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['app_settings','institutions','cohorts','profiles','active_devices','consents',
    'baselines','pathways','lesson_progress','quiz_keys','quiz_attempts','quiz_grants','submissions','reviews',
    'module_decisions','guided_sessions','attendance','passports','notifications','support_requests',
    'ai_usage','audit_events']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------ helpers ------------------------------

create function private.setting_int(k text) returns int
language sql stable security definer set search_path = public, pg_temp as
$$ select (value #>> '{}')::int from app_settings where key = k $$;

create function private.is_active() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from profiles p
    left join active_devices d on d.user_id = p.id
    where p.id = auth.uid()
      and (p.device_exempt or d.session_id = auth.jwt() ->> 'session_id')
  )
$$;

create function private.require_active() returns uuid
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not private.is_active() then raise exception 'DEVICE_NOT_ACTIVE'; end if;
  update active_devices set last_seen = now()
    where user_id = v and last_seen < now() - interval '1 minute';
  return v;
end $$;

create function private.can_review(p_staff uuid, p_learner uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_staff <> p_learner and exists (
    select 1 from profiles s, profiles l
    where s.id = p_staff and l.id = p_learner
      and (s.role = 'admin'
        or (s.role = 'reviewer' and s.institution_id is not null and s.institution_id = l.institution_id))
  )
$$;

create function private.require_staff() returns uuid
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  if not exists (select 1 from profiles where id = v and role in ('reviewer','admin')) then
    raise exception 'NOT_ALLOWED';
  end if;
  return v;
end $$;

create function private.require_admin() returns uuid
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  if not exists (select 1 from profiles where id = v and role = 'admin') then raise exception 'NOT_ALLOWED'; end if;
  return v;
end $$;

create function private.require_scope(p_staff uuid, p_learner uuid) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
begin
  if private.can_review(p_staff, p_learner) is not true then raise exception 'NOT_ALLOWED'; end if;
end $$;

create function private.audit(p_actor uuid, p_action text, p_ref text, p_prior text, p_new text, p_reason text default '')
returns void language sql security definer set search_path = public, pg_temp as
$$ insert into audit_events(actor_id, action, object_ref, prior_value, new_value, reason)
   values (p_actor, p_action, p_ref, p_prior, p_new, coalesce(p_reason,'')) $$;

create function private.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public, pg_temp as
$$ insert into notifications(user_id, kind, title, body, link) values (p_user, p_kind, p_title, p_body, p_link) $$;

create function private.notify_staff(p_learner uuid, p_title text, p_body text, p_link text)
returns void language sql security definer set search_path = public, private, pg_temp as $$
  insert into notifications(user_id, kind, title, body, link)
  select s.id, 'review', p_title, p_body, p_link from profiles s
  where s.role in ('reviewer','admin') and private.can_review(s.id, p_learner)
$$;

create function private.consent_ok(p_user uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce((select decision = 'agreed' from consents where user_id = p_user order by id desc limit 1), false) $$;

create function private.module_decision(p_user uuid, p_module int) returns text
language sql stable security definer set search_path = public, pg_temp as
$$ select decision from module_decisions where user_id = p_user and module_id = p_module order by id desc limit 1 $$;

create function private.lesson_status(p_user uuid, p_lesson int) returns text
language sql stable security definer set search_path = public, pg_temp as
$$ select status from submissions where user_id = p_user and lesson_id = p_lesson order by version desc limit 1 $$;

-- A module opens only after an authorised person closed the one before it.
create function private.module_open(p_user uuid, p_module int) returns boolean
language sql stable security definer set search_path = public, private, pg_temp as $$
  select coalesce((select stage from profiles where id = p_user) = 'active', false)
     and coalesce(private.module_decision(p_user, p_module), '') <> 'hold'
     and (p_module = 1 or coalesce(private.module_decision(p_user, p_module - 1), '') in ('verified','conditional'))
$$;

create function private.lesson_open(p_user uuid, p_lesson int) returns boolean
language sql stable security definer set search_path = public, private, pg_temp as $$
  select case
    when p_lesson = 25 then
      coalesce((select stage from profiles where id = p_user) = 'active', false)
      and (select count(*) from generate_series(1,6) m where private.module_decision(p_user, m) = 'verified') = 6
    when p_lesson between 1 and 24 then
      private.module_open(p_user, (p_lesson - 1) / 4 + 1)
      and ((p_lesson - 1) % 4 = 0 or private.lesson_status(p_user, p_lesson - 1) is not null)
    else false
  end
$$;

create function private.quiz_passed(p_user uuid, p_lesson int) returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from quiz_attempts where user_id = p_user and lesson_id = p_lesson and passed) $$;

create function private.quiz_left(p_user uuid, p_lesson int) returns int
language sql stable security definer set search_path = public, private, pg_temp as $$
  select greatest(0, private.setting_int('quiz_max_attempts')
    + (select count(*)::int from quiz_grants where user_id = p_user and lesson_id = p_lesson)
    - (select count(*)::int from quiz_attempts where user_id = p_user and lesson_id = p_lesson))
$$;

create function private.module_json(p_user uuid, p_module int) returns jsonb
language sql stable security definer set search_path = public, private, pg_temp as $$
  with l as (
    select n as id, private.lesson_open(p_user, n) as open, private.lesson_status(p_user, n) as status,
           private.quiz_passed(p_user, n) as quiz_passed,
           coalesce((select steps from lesson_progress where user_id = p_user and lesson_id = n), '{}') as steps
    from generate_series((p_module - 1) * 4 + 1, p_module * 4) n
  )
  select jsonb_build_object(
    'id', p_module,
    'state', case
      when private.module_decision(p_user, p_module) is not null then private.module_decision(p_user, p_module)
      when not private.module_open(p_user, p_module) then 'locked'
      when (select bool_and(status is not null) from l) then 'review_pending'
      else 'active' end,
    'lessons', (select jsonb_agg(jsonb_build_object('id', id, 'open', open, 'status', status,
                 'quiz_passed', quiz_passed, 'steps', steps) order by id) from l))
$$;

create function private.submissions_json(p_user uuid, p_lesson int default null) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'lesson_id', s.lesson_id, 'version', s.version, 'status', s.status, 'response', s.response,
    'file_name', s.file_name, 'file_path', s.file_path, 'ai_used', s.ai_used, 'ai_note', s.ai_note,
    'submitted_at', s.submitted_at,
    'reviews', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'decision', r.decision, 'scores', r.scores,
        'total', r.total, 'feedback', r.feedback, 'due_date', r.due_date, 'reviewer_name', r.reviewer_name,
        'acknowledged_at', r.acknowledged_at, 'created_at', r.created_at) order by r.created_at desc), '[]')
      from reviews r where r.submission_id = s.id)
  ) order by s.submitted_at desc, s.version desc), '[]')
  from submissions s where s.user_id = p_user and (p_lesson is null or s.lesson_id = p_lesson)
$$;

-- The profile is created with the account. Role is never read from user input.
create function private.on_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare c_id uuid; i_id uuid;
begin
  select id, institution_id into c_id, i_id from cohorts
    where join_code = upper(trim(new.raw_user_meta_data ->> 'join_code'));
  insert into profiles(id, full_name, phone, cohort_id, institution_id)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120),
          left(coalesce(new.raw_user_meta_data ->> 'phone', ''), 20), c_id, i_id);
  return new;
end $$;
create trigger aers_on_new_user after insert on auth.users
  for each row execute function private.on_new_user();

-- ------------------------- device + account --------------------------

-- The ONLY function that works before a device is active.
create function public.aers_claim_device(p_device_id text, p_label text) returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := auth.uid(); s text := auth.jwt() ->> 'session_id'; d active_devices; ex boolean;
begin
  if v is null or s is null then raise exception 'NOT_SIGNED_IN'; end if;
  if length(coalesce(p_device_id,'')) < 8 then raise exception 'BAD_DEVICE'; end if;
  select device_exempt into ex from profiles where id = v;
  if ex is null then raise exception 'NOT_SIGNED_IN'; end if;

  -- Atomic: two phones signing in at the same moment cannot both win.
  insert into active_devices as a (user_id, device_id, device_label, session_id)
  values (v, p_device_id, left(coalesce(p_label,''), 80), s)
  on conflict (user_id) do update
    set device_id = excluded.device_id, device_label = excluded.device_label,
        session_id = excluded.session_id, claimed_at = now(), last_seen = now()
    where a.device_id = excluded.device_id or ex
  returning * into d;

  if d.user_id is null then
    select * into d from active_devices where user_id = v;
    perform private.audit(v, 'login_blocked_other_device', v::text, d.device_label, left(p_label, 80));
    return jsonb_build_object('ok', false, 'device_label', d.device_label, 'last_seen', d.last_seen);
  end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.aers_release_device() returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  delete from active_devices where user_id = v and session_id = auth.jwt() ->> 'session_id';
end $$;

create function public.aers_me() returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active(); res jsonb;
begin
  select jsonb_build_object(
    'id', p.id, 'role', p.role, 'stage', p.stage, 'full_name', p.full_name, 'phone', p.phone,
    'programme', p.programme, 'study_year', p.study_year, 'career_interest', p.career_interest,
    'support_preference', p.support_preference, 'language', p.language, 'created_at', p.created_at,
    'institution', (select name from institutions where id = p.institution_id),
    'cohort', (select name from cohorts where id = p.cohort_id),
    'consent_ok', private.consent_ok(v),
    'device', (select jsonb_build_object('label', device_label, 'since', claimed_at) from active_devices where user_id = v),
    'pathway', (select to_jsonb(w) - 'decided_by' - 'user_id' from pathways w where w.user_id = v order by id desc limit 1),
    'modules', (select jsonb_agg(private.module_json(v, m) order by m) from generate_series(1,6) m),
    'final_open', private.lesson_open(v, 25),
    'final_status', private.lesson_status(v, 25),
    'passport', (select jsonb_build_object('status', status, 'passport_no', passport_no, 'decided_at', decided_at, 'note', note)
                 from passports where user_id = v),
    'unread', (select count(*) from notifications where user_id = v and read_at is null),
    'to_acknowledge', (select count(*) from reviews r join submissions s on s.id = r.submission_id
                       where s.user_id = v and r.acknowledged_at is null),
    'next_session', (select jsonb_build_object('id', g.id, 'title', g.title, 'week', g.week, 'starts_at', g.starts_at,
                       'mode', g.mode, 'location', g.location)
                     from guided_sessions g where g.cohort_id = p.cohort_id and not g.cancelled
                       and g.starts_at > now() - interval '1 hour' order by g.starts_at limit 1),
    'rules', jsonb_build_object('quiz_pass', private.setting_int('quiz_pass_percent'),
                'quiz_questions', private.setting_int('quiz_questions'),
                'evidence_min', private.setting_int('evidence_min_score'))
  ) into res from profiles p where p.id = v;
  return res;
end $$;

create function public.aers_update_profile(p jsonb) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  if p ? 'full_name' and length(trim(p ->> 'full_name')) < 2 then raise exception 'NAME_REQUIRED'; end if;
  update profiles set
    full_name = coalesce(left(trim(p ->> 'full_name'), 120), full_name),
    phone = coalesce(left(p ->> 'phone', 20), phone),
    programme = coalesce(left(p ->> 'programme', 120), programme),
    study_year = coalesce(left(p ->> 'study_year', 40), study_year),
    career_interest = coalesce(left(p ->> 'career_interest', 300), career_interest),
    support_preference = coalesce(left(p ->> 'support_preference', 500), support_preference),
    language = case when p ->> 'language' in ('en','kn') then p ->> 'language' else language end
  where id = v;
end $$;

create function public.aers_join_cohort(p_code text) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active(); c cohorts;
begin
  select * into c from cohorts where join_code = upper(trim(p_code));
  if c.id is null then raise exception 'BAD_CODE'; end if;
  update profiles set cohort_id = c.id, institution_id = c.institution_id
    where id = v and cohort_id is null and role = 'learner';
  if not found then raise exception 'ALREADY_JOINED'; end if;
  perform private.audit(v, 'cohort_joined', v::text, null, c.id::text);
end $$;

-- Step 1 of deletion: returns the learner's files so the app can remove them from storage.
create function public.aers_begin_account_deletion() returns text[]
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  update profiles set deleting_at = now() where id = v;
  return (select coalesce(array_agg(name), '{}') from storage.objects
          where bucket_id = 'evidence' and split_part(name, '/', 1) = v::text);
end $$;

create function public.aers_delete_my_account() returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  if not exists (select 1 from profiles where id = v and deleting_at > now() - interval '15 minutes') then
    raise exception 'DELETE_NOT_STARTED';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'evidence' and split_part(name, '/', 1) = v::text) then
    raise exception 'FILES_REMAIN';
  end if;
  perform private.audit(v, 'account_deleted', v::text, null, null);
  delete from auth.users where id = v;
end $$;

-- ------------------------- weeks 1 and 2 ------------------------------

create function public.aers_record_consent(p_items jsonb, p_decision text) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active(); k text;
begin
  -- p_items: {"participation": true, ..., "recording": false}. Recording and Passport sharing
  -- are the learner's free choice, but they must be answered. The rest are needed to take part.
  if p_decision = 'agreed' then
    foreach k in array array['participation','data_use','human_review','institution_reporting','responsible_ai','support_route'] loop
      if (p_items ->> k) is distinct from 'true' then raise exception 'CONSENT_INCOMPLETE'; end if;
    end loop;
    foreach k in array array['recording','passport_sharing'] loop
      if coalesce(p_items ->> k, '') not in ('true','false') then raise exception 'CONSENT_INCOMPLETE'; end if;
    end loop;
  end if;
  insert into consents(user_id, version, decision, items)
  values (v, (select value #>> '{}' from app_settings where key = 'consent_version'), p_decision, coalesce(p_items, '{}'));
  if p_decision = 'agreed' then
    update profiles set stage = 'orientation' where id = v and stage = 'consent';
  elsif p_decision = 'withdrawn' then
    update profiles set stage = 'hold' where id = v;
    perform private.notify_staff(v, 'Consent withdrawn', 'A learner has withdrawn consent. Please follow up.', '/staff/learner/' || v);
  else
    perform private.notify_staff(v, 'Consent question', 'A learner needs clarification before consenting.', '/staff/learner/' || v);
  end if;
  perform private.audit(v, 'consent', v::text, null, p_decision);
end $$;

-- Approved answer key from the Week 1 pack: True, True, False, True, True.
create function public.aers_complete_orientation(p_answers boolean[]) returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active(); k boolean[] := array[true,true,false,true,true]; wrong int[];
begin
  select coalesce(array_agg(i order by i), '{}') into wrong from generate_series(1,5) i
    where p_answers[i] is distinct from k[i];
  if cardinality(wrong) = 0 then
    update profiles set stage = 'baseline' where id = v and stage = 'orientation';
    perform private.audit(v, 'orientation_complete', v::text, null, null);
  end if;
  return jsonb_build_object('ok', cardinality(wrong) = 0, 'wrong', to_jsonb(wrong));
end $$;

create function public.aers_get_baseline() returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  return (select jsonb_build_object('answers', answers, 'submitted_at', submitted_at) from baselines where user_id = v);
end $$;

create function public.aers_save_baseline(p_answers jsonb, p_submit boolean) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  if (select stage from profiles where id = v) <> 'baseline' then raise exception 'BASELINE_CLOSED'; end if;
  if not private.consent_ok(v) then raise exception 'CONSENT_REQUIRED'; end if;
  if length(p_answers::text) > 60000 then raise exception 'TOO_LONG'; end if;
  insert into baselines(user_id, answers, submitted_at) values (v, p_answers, case when p_submit then now() end)
  on conflict (user_id) do update set answers = excluded.answers, submitted_at = excluded.submitted_at, updated_at = now();
  if p_submit then
    if (select count(*) from jsonb_each_text(p_answers) where length(trim(value)) > 0) < 12 then
      raise exception 'BASELINE_INCOMPLETE';
    end if;
    update profiles set stage = 'pathway_review' where id = v;
    perform private.audit(v, 'baseline_submitted', v::text, null, null);
    perform private.notify_staff(v, 'Baseline ready', 'A learner finished the baseline and needs a pathway decision.', '/staff/learner/' || v);
  end if;
end $$;

create function public.aers_acknowledge_pathway() returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  update profiles set stage = 'active' where id = v and stage = 'pathway_ack';
  if not found then raise exception 'PATHWAY_NOT_READY'; end if;
  update pathways set acknowledged_at = now()
    where id = (select max(id) from pathways where user_id = v) and decision = 'approved';
  perform private.audit(v, 'pathway_acknowledged', v::text, null, null);
end $$;

-- ---------------------------- learning --------------------------------

create function public.aers_get_lesson(p_lesson int) returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  return jsonb_build_object(
    'open', private.lesson_open(v, p_lesson),
    'steps', coalesce((select to_jsonb(steps) from lesson_progress where user_id = v and lesson_id = p_lesson), '[]'),
    'drafts', coalesce((select drafts from lesson_progress where user_id = v and lesson_id = p_lesson), '{}'),
    'quiz', jsonb_build_object('left', private.quiz_left(v, p_lesson), 'passed', private.quiz_passed(v, p_lesson),
      'best', (select max(score) from quiz_attempts where user_id = v and lesson_id = p_lesson)),
    'submissions', private.submissions_json(v, p_lesson));
end $$;

create function public.aers_save_progress(p_lesson int, p_steps text[], p_drafts jsonb) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  if not private.lesson_open(v, p_lesson) then raise exception 'LESSON_LOCKED'; end if;
  if length(p_drafts::text) > 100000 then raise exception 'TOO_LONG'; end if;
  if not p_steps <@ array['objectives','notes','video','worksheet'] then raise exception 'BAD_STEP'; end if;
  insert into lesson_progress(user_id, lesson_id, steps, drafts) values (v, p_lesson, p_steps, p_drafts)
  on conflict (user_id, lesson_id) do update set steps = excluded.steps, drafts = excluded.drafts, updated_at = now();
end $$;

-- p_answers: {"<question id>": <option index>, ...}. Scored here, never in the app.
create function public.aers_submit_quiz(p_lesson int, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active(); n int; ok int; sc int; pass boolean;
  need int := private.setting_int('quiz_questions');
begin
  if not private.lesson_open(v, p_lesson) then raise exception 'LESSON_LOCKED'; end if;
  perform pg_advisory_xact_lock(hashtext(v::text || ':quiz:' || p_lesson));
  if private.quiz_left(v, p_lesson) = 0 then raise exception 'NO_ATTEMPTS_LEFT'; end if;
  select count(*), count(*) filter (where k.correct_index = a.value::int) into n, ok
    from jsonb_each_text(p_answers) a join quiz_keys k on k.lesson_id = p_lesson and k.question_id = a.key::int;
  if n <> need or (select count(*) from jsonb_object_keys(p_answers)) <> need then raise exception 'QUIZ_INCOMPLETE'; end if;
  sc := floor(ok * 100.0 / need);
  pass := sc >= private.setting_int('quiz_pass_percent');
  insert into quiz_attempts(user_id, lesson_id, answers, score, passed) values (v, p_lesson, p_answers, sc, pass);
  if private.quiz_left(v, p_lesson) = 0 and not private.quiz_passed(v, p_lesson) then
    perform private.notify_staff(v, 'Quiz attempts used', 'A learner has used every attempt and needs support.', '/staff/learner/' || v);
  end if;
  return jsonb_build_object('score', sc, 'passed', pass, 'left', private.quiz_left(v, p_lesson));
end $$;

create function public.aers_submit_evidence(p_lesson int, p_response jsonb, p_file_path text, p_file_name text,
  p_ai_used boolean, p_ai_note text, p_authentic boolean) returns uuid
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active(); st text; ver int; sid uuid;
begin
  if not private.lesson_open(v, p_lesson) then raise exception 'LESSON_LOCKED'; end if;
  if not private.consent_ok(v) then raise exception 'CONSENT_REQUIRED'; end if;
  if p_authentic is not true or p_ai_used is null then raise exception 'DECLARATION_REQUIRED'; end if;
  if p_ai_used and length(trim(coalesce(p_ai_note,''))) < 5 then raise exception 'AI_NOTE_REQUIRED'; end if;
  if length(p_response::text) > 100000 then raise exception 'TOO_LONG'; end if;
  if p_file_path is null and not exists (select 1 from jsonb_each_text(p_response) where length(trim(value)) > 0) then
    raise exception 'EVIDENCE_EMPTY';
  end if;
  if p_file_path is not null and (split_part(p_file_path, '/', 1) <> v::text or not exists
      (select 1 from storage.objects where bucket_id = 'evidence' and name = p_file_path)) then
    raise exception 'FILE_NOT_FOUND';
  end if;
  perform pg_advisory_xact_lock(hashtext(v::text || ':evidence:' || p_lesson));
  st := private.lesson_status(v, p_lesson);
  if st in ('submitted','under_review','verified','hold') then raise exception 'ALREADY_SUBMITTED'; end if;
  select coalesce(max(version), 0) + 1 into ver from submissions where user_id = v and lesson_id = p_lesson;
  insert into submissions(user_id, lesson_id, version, response, file_path, file_name, ai_used, ai_note)
  values (v, p_lesson, ver, p_response, p_file_path, left(p_file_name, 200), p_ai_used, left(coalesce(p_ai_note,''), 1000))
  returning id into sid;
  perform private.audit(v, 'evidence_submitted', sid::text, st, 'submitted');
  perform private.notify(v, 'evidence', 'Evidence received', 'Version ' || ver || ' is waiting for a reviewer.', '/evidence');
  perform private.notify_staff(v, 'Evidence to review', 'New evidence is waiting in your queue.', '/staff/review/' || sid);
  return sid;
end $$;

create function public.aers_acknowledge_review(p_review uuid) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  update reviews r set acknowledged_at = now() from submissions s
    where r.id = p_review and s.id = r.submission_id and s.user_id = v and r.acknowledged_at is null;
end $$;

create function public.aers_my_submissions() returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
begin return private.submissions_json(private.require_active()); end $$;

create function public.aers_my_sessions() returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'week', g.week, 'title', g.title, 'starts_at', g.starts_at,
      'mode', g.mode, 'location', g.location, 'cancelled', g.cancelled, 'attendance', a.status, 'commitment', a.commitment)
      order by g.starts_at), '[]')
    from guided_sessions g left join attendance a on a.session_id = g.id and a.user_id = v
    where g.cohort_id = (select cohort_id from profiles where id = v));
end $$;

create function public.aers_my_notifications() returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  return (select coalesce(jsonb_agg(to_jsonb(n) - 'user_id' order by n.id desc), '[]')
    from (select * from notifications where user_id = v order by id desc limit 60) n);
end $$;

create function public.aers_read_notifications() returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin update notifications set read_at = now() where user_id = v and read_at is null; end $$;

create function public.aers_support(p_kind text, p_message text) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  if length(trim(coalesce(p_message,''))) < 10 then raise exception 'MESSAGE_TOO_SHORT'; end if;
  if (select count(*) from support_requests where user_id = v and created_at > now() - interval '1 day') >= 20 then
    raise exception 'TOO_MANY_REQUESTS';
  end if;
  insert into support_requests(user_id, kind, message) values (v, p_kind, left(p_message, 3000));
  perform private.notify_staff(v, 'Support request', 'A learner asked for help.', '/staff');
end $$;

-- Called by the study-chat edge function with the learner's own token.
create function public.aers_ai_allow() returns boolean
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active(); n int;
begin
  insert into ai_usage as u (user_id, used) values (v, 1)
    on conflict (user_id, day) do update set used = u.used + 1 returning used into n;
  return n <= private.setting_int('ai_daily_limit');
end $$;

-- ------------------------------ staff ---------------------------------

create function public.aers_staff_overview() returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff(); is_admin boolean; inst uuid;
begin
  select role = 'admin', institution_id into is_admin, inst from profiles where id = v;
  return jsonb_build_object(
    'queue', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'learner', p.full_name, 'lesson_id', s.lesson_id,
        'version', s.version, 'status', s.status, 'submitted_at', s.submitted_at) order by s.submitted_at), '[]')
      from submissions s join profiles p on p.id = s.user_id
      where s.status in ('submitted','under_review','hold') and private.can_review(v, p.id)),
    'learners', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'stage', p.stage,
        'cohort', (select name from cohorts where id = p.cohort_id),
        'verified', (select count(*) from generate_series(1,24) n where private.lesson_status(p.id, n) = 'verified'),
        'closed', (select count(*) from generate_series(1,6) m where private.module_decision(p.id, m) in ('verified','conditional')),
        'last_seen', (select last_seen from active_devices where user_id = p.id)) order by p.full_name), '[]')
      from profiles p where p.role = 'learner' and private.can_review(v, p.id)),
    'cohorts', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'join_code', c.join_code,
        'institution', i.name) order by i.name, c.name), '[]')
      from cohorts c join institutions i on i.id = c.institution_id where is_admin or i.id = inst),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'week', g.week, 'starts_at', g.starts_at,
        'cohort', c.name, 'cancelled', g.cancelled, 'mode', g.mode, 'location', g.location) order by g.starts_at desc), '[]')
      from guided_sessions g join cohorts c on c.id = g.cohort_id where is_admin or c.institution_id = inst),
    'support', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'learner', p.full_name, 'kind', r.kind,
        'message', r.message, 'created_at', r.created_at) order by r.id desc), '[]')
      from support_requests r join profiles p on p.id = r.user_id where r.status = 'open' and private.can_review(v, p.id)));
end $$;

create function public.aers_staff_learner(p_learner uuid) returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff();
begin
  perform private.require_scope(v, p_learner);
  perform private.audit(v, 'learner_viewed', p_learner::text, null, null);
  return (select jsonb_build_object('id', p.id, 'name', p.full_name, 'phone', p.phone, 'programme', p.programme,
      'study_year', p.study_year, 'career_interest', p.career_interest, 'support_preference', p.support_preference,
      'stage', p.stage, 'cohort', (select name from cohorts where id = p.cohort_id),
      'device', (select jsonb_build_object('label', device_label, 'last_seen', last_seen) from active_devices where user_id = p.id),
      'consent', (select jsonb_build_object('decision', decision, 'items', items, 'version', version, 'at', created_at)
                  from consents where user_id = p.id order by id desc limit 1),
      'baseline', (select jsonb_build_object('answers', answers, 'submitted_at', submitted_at) from baselines where user_id = p.id),
      'pathway', (select to_jsonb(w) from pathways w where w.user_id = p.id order by w.id desc limit 1),
      'modules', (select jsonb_agg(private.module_json(p.id, m) order by m) from generate_series(1,6) m),
      'quiz_stuck', (select coalesce(jsonb_agg(n), '[]') from generate_series(1,24) n
                     where private.quiz_left(p.id, n) = 0 and not private.quiz_passed(p.id, n)),
      'final_status', private.lesson_status(p.id, 25),
      'passport', (select to_jsonb(x) from passports x where x.user_id = p.id))
    from profiles p where p.id = p_learner);
end $$;

create function public.aers_staff_submission(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff(); s submissions;
begin
  select * into s from submissions where id = p_id for update;
  if s.id is null then raise exception 'NOT_FOUND'; end if;
  perform private.require_scope(v, s.user_id);
  if s.status = 'submitted' then
    update submissions set status = 'under_review' where id = s.id;
    perform private.audit(v, 'review_started', s.id::text, 'submitted', 'under_review');
  end if;
  return jsonb_build_object('learner_id', s.user_id, 'learner', (select full_name from profiles where id = s.user_id),
    'lesson_id', s.lesson_id, 'current_id', s.id, 'versions', private.submissions_json(s.user_id, s.lesson_id));
end $$;

create function public.aers_review(p_id uuid, p_scores int[], p_decision text, p_feedback text, p_due date) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff(); s submissions; tot int;
begin
  select * into s from submissions where id = p_id for update;
  if s.id is null then raise exception 'NOT_FOUND'; end if;
  perform private.require_scope(v, s.user_id);
  if s.status not in ('submitted','under_review','hold') then raise exception 'ALREADY_DECIDED'; end if;
  if length(trim(coalesce(p_feedback,''))) < 10 then raise exception 'FEEDBACK_REQUIRED'; end if;
  if s.lesson_id = 25 then
    -- Week 15 final interview rubric: 7 weighted criteria scored 1-4, shown as a percentage.
    -- The panel decides; the documents set no pass mark for it.
    if cardinality(p_scores) is distinct from 7
       or exists (select 1 from unnest(p_scores) x where x is null or x not between 1 and 4) then
      raise exception 'BAD_SCORES';
    end if;
    select round(sum(x * (array[15,15,20,15,15,15,5])[i]) / 4.0) into tot from unnest(p_scores) with ordinality t(x, i);
  else
    if cardinality(p_scores) is distinct from 5
       or exists (select 1 from unnest(p_scores) x where x is null or x not between 0 and 2) then
      raise exception 'BAD_SCORES';
    end if;
    select sum(x) into tot from unnest(p_scores) x;
  end if;
  if s.lesson_id < 25 and p_decision in ('verified','verified_with_revision') and tot < private.setting_int('evidence_min_score') then
    raise exception 'SCORE_TOO_LOW';
  end if;
  if p_decision in ('verified_with_revision','evidence_pending') and p_due is null then raise exception 'DUE_DATE_REQUIRED'; end if;
  insert into reviews(submission_id, reviewer_id, reviewer_name, scores, total, decision, feedback, due_date)
  values (s.id, v, (select full_name from profiles where id = v), p_scores, tot, p_decision, left(p_feedback, 4000), p_due);
  update submissions set status = p_decision where id = s.id;
  perform private.audit(v, 'evidence_reviewed', s.id::text, s.status, p_decision, left(p_feedback, 300));
  perform private.notify(s.user_id, 'feedback',
    case p_decision when 'verified' then 'Evidence verified' when 'verified_with_revision' then 'Verified, with a small correction'
      when 'hold' then 'Your evidence is on hold' else 'Please revise your evidence' end,
    'Open your evidence to read the reviewer''s feedback.', '/evidence');
end $$;

create function public.aers_decide_pathway(p_learner uuid, p_decision text, p_strength text, p_gap text, p_focus text, p_note text)
returns void language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff(); st text;
begin
  perform private.require_scope(v, p_learner);
  select stage into st from profiles where id = p_learner for update;
  if st not in ('pathway_review','hold') then raise exception 'PATHWAY_NOT_READY'; end if;
  if p_decision <> 'hold' and not private.consent_ok(p_learner) then raise exception 'CONSENT_REQUIRED'; end if;
  if p_decision = 'approved' then
    if not exists (select 1 from baselines where user_id = p_learner and submitted_at is not null) then
      raise exception 'PATHWAY_NOT_READY';
    end if;
    if length(trim(coalesce(p_strength,''))) < 3 or length(trim(coalesce(p_gap,''))) < 3 then raise exception 'PATHWAY_INCOMPLETE'; end if;
  elsif length(trim(coalesce(p_note,''))) < 5 then raise exception 'REASON_REQUIRED';
  end if;
  insert into pathways(user_id, decision, strength, priority_gap, module1_focus, note, decided_by)
  values (p_learner, p_decision, coalesce(p_strength,''), coalesce(p_gap,''), coalesce(p_focus,''), coalesce(p_note,''), v);
  update profiles set stage = case p_decision when 'approved' then 'pathway_ack' when 'action_required' then 'baseline' else 'hold' end
    where id = p_learner;
  perform private.audit(v, 'pathway_decision', p_learner::text, st, p_decision, p_note);
  perform private.notify(p_learner, 'pathway', case p_decision when 'approved' then 'Your pathway is ready'
      when 'action_required' then 'Your baseline needs an update' else 'Your pathway is on hold' end,
    case p_decision when 'approved' then 'Read it and confirm to start Week 3.' else p_note end, '/home');
end $$;

create function public.aers_close_module(p_learner uuid, p_module int, p_decision text, p_note text) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff(); prior text; r record;
begin
  perform private.require_scope(v, p_learner);
  prior := private.module_decision(p_learner, p_module);
  if p_decision in ('verified','conditional') then
    if (select stage from profiles where id = p_learner) <> 'active'
       or (p_module > 1 and coalesce(private.module_decision(p_learner, p_module - 1),'') not in ('verified','conditional')) then
      raise exception 'MODULE_LOCKED';
    end if;
    for r in select n, private.lesson_status(p_learner, n) st, private.quiz_passed(p_learner, n) q
             from generate_series((p_module-1)*4+1, p_module*4) n loop
      if not r.q then raise exception 'QUIZ_NOT_PASSED'; end if;
      if r.st is null or r.st not in ('verified','verified_with_revision') then raise exception 'EVIDENCE_NOT_VERIFIED'; end if;
      if p_decision = 'verified' and r.st <> 'verified' then raise exception 'REVISION_OPEN'; end if;
    end loop;
    if exists (select 1 from reviews x join submissions s on s.id = x.submission_id where s.user_id = p_learner
               and s.lesson_id between (p_module-1)*4+1 and p_module*4 and x.acknowledged_at is null) then
      raise exception 'FEEDBACK_NOT_ACKNOWLEDGED';
    end if;
  end if;
  if p_decision <> 'verified' and length(trim(coalesce(p_note,''))) < 5 then raise exception 'REASON_REQUIRED'; end if;
  insert into module_decisions(user_id, module_id, decision, note, decided_by) values (p_learner, p_module, p_decision, coalesce(p_note,''), v);
  perform private.audit(v, 'module_decision', p_learner || ':M' || p_module, prior, p_decision, p_note);
  perform private.notify(p_learner, 'module', case p_decision when 'verified' then 'Module ' || p_module || ' verified'
      when 'conditional' then 'Module ' || p_module || ' passed with a condition' else 'Module ' || p_module || ' needs attention' end,
    coalesce(nullif(p_note,''), 'Your next step is open.'), '/journey');
end $$;

create function public.aers_release_learner_device(p_learner uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff(); l text;
begin
  perform private.require_scope(v, p_learner);
  if length(trim(coalesce(p_reason,''))) < 5 then raise exception 'REASON_REQUIRED'; end if;
  delete from active_devices where user_id = p_learner returning device_label into l;
  perform private.audit(v, 'device_released', p_learner::text, l, null, p_reason);
end $$;

create function public.aers_grant_quiz_attempt(p_learner uuid, p_lesson int) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff();
begin
  perform private.require_scope(v, p_learner);
  if private.quiz_left(p_learner, p_lesson) > 0 then raise exception 'ATTEMPTS_REMAIN'; end if;
  insert into quiz_grants(user_id, lesson_id, granted_by) values (p_learner, p_lesson, v);
  perform private.audit(v, 'quiz_attempt_granted', p_learner || ':L' || p_lesson, null, null);
  perform private.notify(p_learner, 'quiz', 'One more quiz attempt', 'Your facilitator opened another attempt.', '/lesson/' || p_lesson);
end $$;

create function public.aers_save_session(p_cohort uuid, p_week int, p_title text, p_starts timestamptz, p_mode text, p_location text)
returns uuid language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff(); g uuid;
begin
  if not exists (select 1 from cohorts c, profiles s where c.id = p_cohort and s.id = v
                 and (s.role = 'admin' or s.institution_id = c.institution_id)) then raise exception 'NOT_ALLOWED'; end if;
  if length(trim(coalesce(p_title,''))) < 3 then raise exception 'TITLE_REQUIRED'; end if;
  if p_mode = 'online' and coalesce(p_location,'') !~* '^https://' then raise exception 'LINK_REQUIRED'; end if;
  insert into guided_sessions(cohort_id, week, title, starts_at, mode, location, created_by)
  values (p_cohort, p_week, left(p_title,160), p_starts, p_mode, left(coalesce(p_location,''),500), v) returning id into g;
  insert into notifications(user_id, kind, title, body, link)
    select id, 'session', 'Guided session scheduled', p_title, '/sessions' from profiles where cohort_id = p_cohort and role = 'learner';
  perform private.audit(v, 'session_created', g::text, null, null);
  return g;
end $$;

create function public.aers_session_roster(p_session uuid) returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name, 'status', a.status, 'commitment', a.commitment)
      order by p.full_name), '[]')
    from guided_sessions g join profiles p on p.cohort_id = g.cohort_id and p.role = 'learner'
    left join attendance a on a.session_id = g.id and a.user_id = p.id
    where g.id = p_session and private.can_review(v, p.id));
end $$;

create function public.aers_mark_attendance(p_session uuid, p_learner uuid, p_status text, p_commitment text) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff();
begin
  perform private.require_scope(v, p_learner);
  if not exists (select 1 from guided_sessions g join profiles p on p.cohort_id = g.cohort_id
                 where g.id = p_session and p.id = p_learner) then raise exception 'NOT_FOUND'; end if;
  insert into attendance(session_id, user_id, status, commitment, marked_by)
  values (p_session, p_learner, p_status, left(coalesce(p_commitment,''),500), v)
  on conflict (session_id, user_id) do update set status = excluded.status, commitment = excluded.commitment,
    marked_by = excluded.marked_by, updated_at = now();
  perform private.audit(v, 'attendance', p_session || ':' || p_learner, null, p_status);
end $$;

create function public.aers_close_support(p_id bigint) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_staff(); l uuid;
begin
  select user_id into l from support_requests where id = p_id;
  perform private.require_scope(v, l);
  update support_requests set status = 'closed' where id = p_id;
  perform private.audit(v, 'support_closed', p_id::text, 'open', 'closed');
end $$;

-- ------------------------------ admin ---------------------------------

create function public.aers_create_cohort(p_institution text, p_name text) returns text
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_admin(); i uuid; code text;
begin
  if length(trim(coalesce(p_institution,''))) < 2 or length(trim(coalesce(p_name,''))) < 2 then raise exception 'NAME_REQUIRED'; end if;
  insert into institutions(name) values (trim(p_institution))
    on conflict (name) do update set name = excluded.name returning id into i;
  code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into cohorts(institution_id, name, join_code) values (i, trim(p_name), code);
  perform private.audit(v, 'cohort_created', code, null, p_name);
  return code;
end $$;

create function public.aers_set_role(p_email text, p_role text, p_cohort uuid) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_admin(); u uuid; prior text;
begin
  select id into u from auth.users where lower(email) = lower(trim(p_email));
  if u is null then raise exception 'USER_NOT_FOUND'; end if;
  if u = v then raise exception 'NOT_ALLOWED'; end if;
  select role into prior from profiles where id = u;
  update profiles set role = p_role,
    institution_id = coalesce((select institution_id from cohorts where id = p_cohort), institution_id),
    cohort_id = case when p_role = 'learner' then coalesce(p_cohort, cohort_id) else null end
  where id = u;
  perform private.audit(v, 'role_changed', u::text, prior, p_role);
end $$;

create function public.aers_decide_passport(p_learner uuid, p_status text, p_note text) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_admin(); prior text;
begin
  perform private.require_scope(v, p_learner);
  select status into prior from passports where user_id = p_learner;
  if p_status = 'issued' then
    if (select count(*) from generate_series(1,6) m where private.module_decision(p_learner, m) = 'verified') < 6
       or private.lesson_status(p_learner, 25) is distinct from 'verified' then raise exception 'NOT_ELIGIBLE'; end if;
  elsif length(trim(coalesce(p_note,''))) < 5 then raise exception 'REASON_REQUIRED';
  end if;
  insert into passports(user_id, status, passport_no, note, decided_by)
  values (p_learner, p_status, 'AERS-' || to_char(now(),'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
          coalesce(p_note,''), v)
  on conflict (user_id) do update set status = excluded.status, note = excluded.note, decided_by = excluded.decided_by, decided_at = now();
  perform private.audit(v, 'passport_decision', p_learner::text, prior, p_status, p_note);
  perform private.notify(p_learner, 'passport', case p_status when 'issued' then 'Your Employability Passport is issued'
    else 'Passport update' end, coalesce(nullif(p_note,''),'Open your Passport to see it.'), '/passport');
end $$;

-- ------------------------------ storage -------------------------------

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 26214400, array['application/pdf','image/png','image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','audio/mpeg','audio/mp4','audio/webm','video/mp4','video/webm'])
on conflict (id) do nothing;

create function private.can_read_file(p_name text) returns boolean
language sql stable security definer set search_path = public, private, pg_temp as $$
  select private.is_active() and (
    split_part(p_name, '/', 1) = auth.uid()::text
    or exists (select 1 from submissions s where s.file_path = p_name and private.can_review(auth.uid(), s.user_id)))
$$;

-- Submitted evidence is kept as it was. Files can only go when the account goes.
create function private.can_delete_file(p_name text) returns boolean
language sql stable security definer set search_path = public, private, pg_temp as $$
  select private.is_active() and split_part(p_name, '/', 1) = auth.uid()::text
    and exists (select 1 from profiles where id = auth.uid() and deleting_at > now() - interval '15 minutes')
$$;

create policy "aers evidence upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and split_part(name, '/', 1) = auth.uid()::text and private.is_active());
create policy "aers evidence read" on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and private.can_read_file(name));
create policy "aers evidence delete with account" on storage.objects for delete to authenticated
  using (bucket_id = 'evidence' and private.can_delete_file(name));

-- ----------------------------- permissions ----------------------------

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname = 'public' and p.proname like 'aers\_%') or n.nspname = 'private' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.nspname = 'public' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop;
end $$;
grant usage on schema private to authenticated;
grant execute on function private.is_active(), private.can_read_file(text), private.can_delete_file(text) to authenticated;

-- Generated by scripts/gen-quiz-keys.mjs. Do not edit by hand.
insert into public.quiz_keys(lesson_id, question_id, correct_index) values
(1,1,2),
(1,2,1),
(1,3,0),
(1,4,3),
(1,5,1),
(1,6,2),
(1,7,0),
(1,8,3),
(1,9,1),
(1,10,1),
(2,1,1),
(2,2,1),
(2,3,2),
(2,4,2),
(2,5,1),
(2,6,0),
(2,7,1),
(2,8,2),
(2,9,1),
(2,10,1),
(3,1,1),
(3,2,0),
(3,3,1),
(3,4,0),
(3,5,1),
(3,6,1),
(3,7,2),
(3,8,0),
(3,9,1),
(3,10,2),
(4,1,1),
(4,2,2),
(4,3,2),
(4,4,2),
(4,5,1),
(4,6,1),
(4,7,1),
(4,8,1),
(4,9,2),
(4,10,2),
(5,1,1),
(5,2,1),
(5,3,1),
(5,4,1),
(5,5,1),
(5,6,1),
(5,7,1),
(5,8,1),
(5,9,1),
(5,10,1),
(6,1,1),
(6,2,1),
(6,3,2),
(6,4,0),
(6,5,2),
(6,6,1),
(6,7,2),
(6,8,2),
(6,9,2),
(6,10,2),
(7,1,1),
(7,2,0),
(7,3,2),
(7,4,0),
(7,5,2),
(7,6,0),
(7,7,2),
(7,8,2),
(7,9,2),
(7,10,2),
(8,1,2),
(8,2,0),
(8,3,2),
(8,4,0),
(8,5,2),
(8,6,2),
(8,7,1),
(8,8,0),
(8,9,2),
(8,10,2),
(9,1,1),
(9,2,1),
(9,3,1),
(9,4,1),
(9,5,1),
(9,6,1),
(9,7,1),
(9,8,1),
(9,9,1),
(9,10,1),
(10,1,1),
(10,2,1),
(10,3,1),
(10,4,1),
(10,5,1),
(10,6,1),
(10,7,1),
(10,8,1),
(10,9,1),
(10,10,1),
(11,1,1),
(11,2,1),
(11,3,1),
(11,4,1),
(11,5,1),
(11,6,1),
(11,7,1),
(11,8,1),
(11,9,1),
(11,10,1),
(12,1,1),
(12,2,1),
(12,3,1),
(12,4,1),
(12,5,1),
(12,6,1),
(12,7,1),
(12,8,1),
(12,9,1),
(12,10,1),
(13,1,1),
(13,2,1),
(13,3,1),
(13,4,1),
(13,5,1),
(13,6,1),
(13,7,1),
(13,8,1),
(13,9,1),
(13,10,1),
(14,1,1),
(14,2,1),
(14,3,1),
(14,4,0),
(14,5,1),
(14,6,1),
(14,7,1),
(14,8,1),
(14,9,1),
(14,10,1),
(15,1,1),
(15,2,1),
(15,3,1),
(15,4,1),
(15,5,1),
(15,6,1),
(15,7,1),
(15,8,1),
(15,9,1),
(15,10,1),
(16,1,1),
(16,2,1),
(16,3,1),
(16,4,1),
(16,5,1),
(16,6,1),
(16,7,1),
(16,8,1),
(16,9,1),
(16,10,1),
(17,1,1),
(17,2,1),
(17,3,1),
(17,4,1),
(17,5,1),
(17,6,1),
(17,7,1),
(17,8,1),
(17,9,1),
(17,10,1),
(18,1,1),
(18,2,1),
(18,3,1),
(18,4,1),
(18,5,1),
(18,6,1),
(18,7,1),
(18,8,1),
(18,9,1),
(18,10,1),
(19,1,1),
(19,2,1),
(19,3,1),
(19,4,1),
(19,5,1),
(19,6,1),
(19,7,1),
(19,8,1),
(19,9,1),
(19,10,1),
(20,1,1),
(20,2,1),
(20,3,1),
(20,4,1),
(20,5,1),
(20,6,1),
(20,7,1),
(20,8,1),
(20,9,1),
(20,10,1),
(21,1,1),
(21,2,1),
(21,3,1),
(21,4,1),
(21,5,1),
(21,6,1),
(21,7,1),
(21,8,1),
(21,9,1),
(21,10,1),
(22,1,1),
(22,2,1),
(22,3,1),
(22,4,1),
(22,5,1),
(22,6,1),
(22,7,1),
(22,8,1),
(22,9,1),
(22,10,1),
(23,1,1),
(23,2,1),
(23,3,1),
(23,4,1),
(23,5,1),
(23,6,1),
(23,7,1),
(23,8,1),
(23,9,1),
(23,10,1),
(24,1,1),
(24,2,1),
(24,3,1),
(24,4,1),
(24,5,1),
(24,6,1),
(24,7,1),
(24,8,1),
(24,9,1),
(24,10,1)
on conflict (lesson_id, question_id) do update set correct_index = excluded.correct_index;

commit;
notify pgrst, 'reload schema';
select 'AERS is ready' as result, (select count(*) from quiz_keys) as quiz_answers;

-- Saves each student's app data (journey, lessons, quizzes, onboarding, settings) to their account.
-- Safe to run more than once. Only the one device that holds the account can read or write it.
create table if not exists public.app_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.app_state enable row level security;
revoke all on public.app_state from anon, authenticated;

create or replace function public.aers_get_state() returns jsonb
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  return coalesce((select data from app_state where user_id = v), '{}'::jsonb);
end $$;

create or replace function public.aers_save_state(p_data jsonb) returns void
language plpgsql security definer set search_path = public, private, pg_temp as $$
declare v uuid := private.require_active();
begin
  if p_data is null or jsonb_typeof(p_data) <> 'object' then raise exception 'BAD_STATE'; end if;
  if length(p_data::text) > 2000000 then raise exception 'TOO_LONG'; end if;
  insert into app_state(user_id, data) values (v, p_data)
  on conflict (user_id) do update set data = excluded.data, updated_at = now();
end $$;

revoke all on function public.aers_get_state(), public.aers_save_state(jsonb) from public, anon;
grant execute on function public.aers_get_state(), public.aers_save_state(jsonb) to authenticated;
