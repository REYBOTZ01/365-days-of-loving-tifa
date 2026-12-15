-- 365 Days of Loving Tifa
-- Jalankan seluruh file ini di Supabase Dashboard > SQL Editor.

create table if not exists public.love_entries (
  entry_date date primary key,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists love_entries_updated_at on public.love_entries;
create trigger love_entries_updated_at
before update on public.love_entries
for each row execute function public.set_updated_at();

alter table public.love_entries enable row level security;

-- Semua orang boleh membaca kalender dan isi catatan.
drop policy if exists "Public can read love entries" on public.love_entries;
create policy "Public can read love entries"
on public.love_entries for select
to anon, authenticated
using (true);

-- Hanya akun yang app_metadata.role = 'admin' yang boleh menambah.
drop policy if exists "Only admin can insert love entries" on public.love_entries;
create policy "Only admin can insert love entries"
on public.love_entries for insert
to authenticated
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Hanya admin yang boleh mengedit.
drop policy if exists "Only admin can update love entries" on public.love_entries;
create policy "Only admin can update love entries"
on public.love_entries for update
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Hanya admin yang boleh menghapus.
drop policy if exists "Only admin can delete love entries" on public.love_entries;
create policy "Only admin can delete love entries"
on public.love_entries for delete
to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

grant select on public.love_entries to anon, authenticated;
grant insert, update, delete on public.love_entries to authenticated;
