-- Comeback Planner: video uploads, editing progress and scheduled posts.
-- Paste all of this into Supabase > SQL Editor and press Run. Safe to run twice.

-- Only ONE account may use the studio: the first one ever made in this project.
create table if not exists public.studio_owner(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.studio_owner enable row level security;
revoke all on public.studio_owner from anon, authenticated;
insert into public.studio_owner
  select id from auth.users where not exists (select 1 from public.studio_owner) order by created_at limit 1;

create or replace function public.studio_is_owner() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.studio_owner where user_id = auth.uid()) $$;
revoke all on function public.studio_is_owner() from public, anon;
grant execute on function public.studio_is_owner() to authenticated;

-- A private folder for clips and finished videos. 50 MB is the most the free plan allows for one file.
insert into storage.buckets(id, name, public, file_size_limit)
  values ('studio', 'studio', false, 52428800)
  on conflict (id) do update set public = false, file_size_limit = 52428800;
drop policy if exists "studio owner files" on storage.objects;
create policy "studio owner files" on storage.objects for all to authenticated
  using (bucket_id = 'studio' and (storage.foldername(name))[1] = auth.uid()::text and public.studio_is_owner())
  with check (bucket_id = 'studio' and (storage.foldername(name))[1] = auth.uid()::text and public.studio_is_owner());

-- One line per video: where the edit has got to, and where it is posted.
create table if not exists public.studio_jobs(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  video_id text not null,
  status text not null default 'queued' check (status in ('queued','editing','done','failed')),
  step text not null default '',
  final_path text not null default '',
  posts jsonb not null default '[]',
  post_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (user_id, video_id));
alter table public.studio_jobs enable row level security;
revoke all on public.studio_jobs from anon, authenticated;
grant select on public.studio_jobs to authenticated;
drop policy if exists "studio read own" on public.studio_jobs;
create policy "studio read own" on public.studio_jobs for select to authenticated using (user_id = auth.uid());

-- One-time passes for the editor. Nobody can read them, and only a scrambled copy is kept.
create table if not exists public.studio_passes(job_id uuid primary key references public.studio_jobs(id) on delete cascade, hash text not null, final_path text not null, until timestamptz not null);
alter table public.studio_passes enable row level security;
revoke all on public.studio_passes from anon, authenticated;

-- The editor can do exactly one thing: say how far along its own job is.
create or replace function public.studio_report(job uuid, pass text, state text, step text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p public.studio_passes;
begin
  if state not in ('editing','done','failed') then return false; end if;
  select * into p from public.studio_passes
    where job_id = job and until > now() and hash = encode(sha256(convert_to(pass, 'UTF8')), 'hex');
  if not found then return false; end if;
  update public.studio_jobs j set status = state, step = left(coalesce(studio_report.step, ''), 140), updated_at = now(),
    final_path = case when state = 'done' then p.final_path else j.final_path end where j.id = job;
  if state <> 'editing' then delete from public.studio_passes where job_id = job; end if;
  return true;
end $$;
revoke all on function public.studio_report(uuid, text, text, text) from public;
grant execute on function public.studio_report(uuid, text, text, text) to anon, authenticated;

-- What the server last read from Canvas. The app can only look.
create table if not exists public.studio_sync(user_id uuid not null references auth.users(id) on delete cascade, kind text not null, data jsonb not null default '{}', at timestamptz not null default now(), primary key (user_id, kind));
alter table public.studio_sync enable row level security;
revoke all on public.studio_sync from anon, authenticated;
grant select on public.studio_sync to authenticated;
drop policy if exists "studio sync own" on public.studio_sync;
create policy "studio sync own" on public.studio_sync for select to authenticated using (user_id = auth.uid());

-- Phone reminders: which phones may ring, and what is coming up.
create table if not exists public.studio_push(endpoint text primary key, user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, p256dh text not null, auth text not null, made timestamptz not null default now());
create table if not exists public.studio_reminders(user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, id text not null, at timestamptz not null, title text not null, body text not null default '', url text not null default '#today', sent timestamptz, primary key (user_id, id));
create index if not exists studio_reminders_due on public.studio_reminders(at) where sent is null;
alter table public.studio_push enable row level security;
alter table public.studio_reminders enable row level security;
revoke all on public.studio_push, public.studio_reminders from anon, authenticated;
grant select, insert, update, delete on public.studio_push, public.studio_reminders to authenticated;
drop policy if exists "studio push own" on public.studio_push;
create policy "studio push own" on public.studio_push for all to authenticated using (user_id = auth.uid() and public.studio_is_owner()) with check (user_id = auth.uid() and public.studio_is_owner());
drop policy if exists "studio reminders own" on public.studio_reminders;
create policy "studio reminders own" on public.studio_reminders for all to authenticated using (user_id = auth.uid() and public.studio_is_owner()) with check (user_id = auth.uid() and public.studio_is_owner());

-- Server secrets it makes for itself. Nobody can read them from the app.
create table if not exists public.studio_vault(name text primary key, value text not null);
alter table public.studio_vault enable row level security;
revoke all on public.studio_vault from anon, authenticated;
insert into public.studio_vault values ('tick', gen_random_uuid()::text || gen_random_uuid()::text) on conflict do nothing;
insert into public.studio_vault values ('next_pull', now()::text) on conflict do nothing;

-- Once a minute: wake the server, but only when a reminder is due or the grades and views are 3 hours old.
create or replace function public.studio_tick() returns boolean
language plpgsql security definer set search_path = '' as $$
declare fresh boolean; due boolean;
begin
  update public.studio_vault set value = (now() + interval '3 hours')::text where name = 'next_pull' and value::timestamptz <= now();
  fresh := found;
  select exists (select 1 from public.studio_reminders where sent is null and at <= now() and at > now() - interval '10 minutes') into due;
  if not (fresh or due) then return false; end if;
  perform net.http_post(url := 'https://akzpgweheewvcglzosbs.supabase.co/functions/v1/studio',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-tick', (select value from public.studio_vault where name = 'tick')),
    body := jsonb_build_object('do', 'tick', 'pull', fresh), timeout_milliseconds := 60000);
  return true;
end $$;
revoke all on function public.studio_tick() from public, anon, authenticated;
do $$ begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  perform cron.schedule('studio-tick', '* * * * *', 'select public.studio_tick()');
exception when others then raise notice 'Timed reminders are not on yet: %', sqlerrm; end $$;

grant all on public.studio_owner, public.studio_jobs, public.studio_passes, public.studio_sync, public.studio_push, public.studio_reminders, public.studio_vault to service_role;

-- Check: this should show your own email, and "on" for reminders.
select email as "studio belongs to", case when to_regnamespace('cron') is null then 'off' else 'on' end as "timed reminders" from auth.users where id in (select user_id from public.studio_owner);
