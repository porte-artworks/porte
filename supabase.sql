-- Porte: yayınlanan partisyonlar. Supabase > SQL Editor'a yapıştırıp bir kez çalıştır.

create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  composer text not null default '' check (char_length(composer) <= 80),
  allow_copy boolean not null default false,
  data jsonb not null check (pg_column_size(data) < 204800),
  created_at timestamptz not null default now()
);

create index if not exists scores_created_idx on public.scores (created_at desc);

alter table public.scores enable row level security;

-- Herkes (girişsiz dahil) yayınları okuyabilir.
create policy "herkes okur" on public.scores
  for select using (true);

-- Yalnızca giriş yapmış kullanıcı, yalnızca kendi adına ekleyebilir.
create policy "kendi adina ekler" on public.scores
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Yalnızca sahibi değiştirebilir ve silebilir.
create policy "sahibi gunceller" on public.scores
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "sahibi siler" on public.scores
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Kullanıcı başına en fazla 50 yayın (istismara karşı basit sınır).
create or replace function public.scores_limit() returns trigger
language plpgsql as $$
begin
  if (select count(*) from public.scores where user_id = new.user_id) >= 50 then
    raise exception 'Yayın sınırına ulaştın (50).';
  end if;
  return new;
end $$;

drop trigger if exists scores_limit_t on public.scores;
create trigger scores_limit_t before insert on public.scores
  for each row execute function public.scores_limit();
