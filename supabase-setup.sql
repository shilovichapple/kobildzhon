-- ============================================================================
-- КОБИЛДЖОН 3D ГОЛДА — SQL-СХЕМА ДЛЯ SUPABASE (Вставь в SQL Editor -> Run)
-- ============================================================================

-- 1. Таблица профилей и облачных сохранений игроков
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default 'ИГРОК',
  balance bigint not null default 250,
  total_earned bigint not null default 250,
  prestige int not null default 0,
  boss_cleared_count int not null default 0,
  equipped_skin text not null default 'classic',
  owned_skins_count int not null default 1,
  clicks bigint not null default 0,
  save_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Таблица живых ставок в 15-секундном Краше
create table if not exists public.crash_bets (
  id bigint generated always as identity primary key,
  round_id bigint not null,
  user_id uuid references auth.users(id) on delete set null,
  nickname text not null,
  bet bigint not null,
  status text not null default 'playing', -- playing | cashed | busted
  cashout_mult numeric(6,2) default null,
  payout bigint not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_crash_bets_round on public.crash_bets(round_id);

-- 3. Включаем Row Level Security (защита данных игроков)
alter table public.profiles enable row level security;
alter table public.crash_bets enable row level security;

-- Все могут смотреть таблицу лидеров и публичные профили
create policy "Public read profiles" on public.profiles
  for select using (true);

-- Игрок может создавать и обновлять ТОЛЬКО свой собственный профиль
create policy "Users insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

create policy "Users update own profile" on public.profiles
  for update using (auth.uid() = id);

-- Все могут видеть ленту ставок в Краше
create policy "Public read crash bets" on public.crash_bets
  for select using (true);

-- Авторизованные игроки могут добавлять и обновлять свои ставки в Краше
create policy "Users insert own crash bet" on public.crash_bets
  for insert with check (auth.uid() = user_id);

create policy "Users update own crash bet" on public.crash_bets
  for update using (auth.uid() = user_id);
