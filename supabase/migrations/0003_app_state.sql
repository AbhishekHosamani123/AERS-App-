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
