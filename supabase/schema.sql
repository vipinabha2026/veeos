-- VeeOS / CadenceOS Supabase Schema
-- Run this in your Supabase Dashboard -> SQL Editor

create table if not exists public.user_states (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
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

-- Enable Row-Level Security so users can only access their own data
alter table public.user_states enable row level security;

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
