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
