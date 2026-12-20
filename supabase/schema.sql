-- VeeOS Supabase Schema
-- Run this in your Supabase Dashboard -> SQL Editor

create table if not exists public.user_states (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Cross-device cloud storage for Note images, Voice Memos, and Vault documents
create table if not exists public.user_files (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null,
  file_name text not null,
  file_type text not null default 'application/octet-stream',
  size_bytes integer not null default 0,
  data_url text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Automatically update updated_at on every write
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_states_updated_at on public.user_states;
create trigger trg_user_states_updated_at
before update on public.user_states
for each row
execute function public.set_updated_at();

drop trigger if exists trg_user_files_updated_at on public.user_files;
create trigger trg_user_files_updated_at
before update on public.user_files
for each row
execute function public.set_updated_at();

-- Enable Row-Level Security so users can only access their own data & files
alter table public.user_states enable row level security;
alter table public.user_files enable row level security;

drop policy if exists "Users can view their own state" on public.user_states;
create policy "Users can view their own state"
  on public.user_states
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own state" on public.user_states;
create policy "Users can insert their own state"
  on public.user_states
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own state" on public.user_states;
create policy "Users can update their own state"
  on public.user_states
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own state" on public.user_states;
create policy "Users can delete their own state"
  on public.user_states
  for delete
  using (auth.uid() = user_id);

drop policy if exists "Users can view their own files" on public.user_files;
create policy "Users can view their own files"
  on public.user_files
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own files" on public.user_files;
create policy "Users can insert their own files"
  on public.user_files
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own files" on public.user_files;
create policy "Users can update their own files"
  on public.user_files
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own files" on public.user_files;
create policy "Users can delete their own files"
  on public.user_files
  for delete
  using (auth.uid() = user_id);

-- Optional private Supabase Storage bucket for larger multi-MB files
insert into storage.buckets (id, name, public)
values ('veeos-files', 'veeos-files', false)
on conflict (id) do nothing;

drop policy if exists "Users can manage own veeos-files objects" on storage.objects;
create policy "Users can manage own veeos-files objects"
  on storage.objects
  for all
  using (bucket_id = 'veeos-files' and auth.uid()::text = (storage.foldername(name))[1])
  with check (bucket_id = 'veeos-files' and auth.uid()::text = (storage.foldername(name))[1]);

-- Enable Supabase Realtime on user_states so notes & workspace sync live across all devices
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'user_states'
  ) then
    alter publication supabase_realtime add table public.user_states;
  end if;
end $$;

-- Permanent 4-Step Weekly Review History & Snapshots (per user & zone)
create table if not exists public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  zone text not null check (zone in ('work', 'projects', 'personal')),
  week_start date not null,
  week_end date not null,
  status text not null default 'draft' check (status in ('draft', 'completed')),

  -- Step 1 & 2 Frozen Metrics Snapshot
  notes_sorted_count integer not null default 0,
  tasks_completed_count integer not null default 0,
  tasks_completed_delta integer not null default 0,
  focus_minutes_logged integer not null default 0,
  stale_tasks_triaged_count integer not null default 0,
  pulse_snapshot jsonb not null default '[]'::jsonb,

  -- Step 3 Plan Snapshot
  top_outcomes jsonb not null default '[]'::jsonb,
  focus_blocks_snapshot jsonb not null default '[]'::jsonb,

  -- Step 4 Reflection Snapshot
  biggest_win text default '',
  what_slowed_down text default '',
  next_week_tweak text default '',
  week_energy text check (week_energy in ('Low', 'Steady', 'Strong', 'Peak')),

  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (user_id, zone, week_start)
);

drop trigger if exists trg_weekly_reviews_updated_at on public.weekly_reviews;
create trigger trg_weekly_reviews_updated_at
before update on public.weekly_reviews
for each row
execute function public.set_updated_at();

alter table public.weekly_reviews enable row level security;

drop policy if exists "Users manage their own weekly reviews" on public.weekly_reviews;
create policy "Users manage their own weekly reviews"
  on public.weekly_reviews
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
