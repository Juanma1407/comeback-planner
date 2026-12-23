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

grant all on public.studio_owner, public.studio_jobs, public.studio_passes to service_role;

-- Check: this should show your own email.
select email as "studio belongs to" from auth.users where id in (select user_id from public.studio_owner);
