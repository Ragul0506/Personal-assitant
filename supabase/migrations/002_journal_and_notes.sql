-- Migration 002: daily journal entries + version updated_at triggers

-- Daily journal entries (one per user per day, kept in Supabase as backup)
create table if not exists public.journal_entries (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    entry_date date not null default current_date,
    content text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, entry_date)
);

create index if not exists journal_entries_user_id_idx on public.journal_entries(user_id);
create index if not exists journal_entries_date_idx on public.journal_entries(entry_date);

alter table public.journal_entries enable row level security;

drop policy if exists "Users can manage their own journal entries" on public.journal_entries;
create policy "Users can manage their own journal entries"
on public.journal_entries
for all
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- updated_at trigger function (reusable)
create or replace function public.set_updated_at()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language plpgsql;

-- Attach trigger to journal_entries
drop trigger if exists journal_entries_updated_at on public.journal_entries;
create trigger journal_entries_updated_at
before update on public.journal_entries
for each row execute function public.set_updated_at();

-- Add updated_at to segregated_items (for version tracking)
alter table public.segregated_items
    add column if not exists updated_at timestamptz not null default now();

drop trigger if exists segregated_items_updated_at on public.segregated_items;
create trigger segregated_items_updated_at
before update on public.segregated_items
for each row execute function public.set_updated_at();
