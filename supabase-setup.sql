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

-- ============================================================================
-- 4. ГЛОБАЛЬНЫЕ ПРОМОКОДЫ С ЛИМИТОМ АКТИВАЦИЙ (например FEDYA на 2 активации)
-- ============================================================================
create table if not exists public.promo_codes (
  code text primary key,
  max_uses int not null default 1,
  uses_count int not null default 0,
  reward_gold bigint not null default 0,
  reward_xp int not null default 0,
  reward_skin text default null
);

create table if not exists public.promo_redemptions (
  code text not null references public.promo_codes(code) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  primary key (code, user_id)
);

alter table public.promo_codes enable row level security;
alter table public.promo_redemptions enable row level security;

create or replace function public.redeem_promo_code(p_code text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(trim(coalesce(p_code, '')));
  v_promo record;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'msg', 'Сначала войди в аккаунт!');
  end if;

  select * into v_promo from public.promo_codes where code = v_code for update;
  if not found then
    return jsonb_build_object('ok', false, 'msg', 'NOT_FOUND');
  end if;

  if exists (select 1 from public.promo_redemptions where code = v_code and user_id = v_uid) then
    return jsonb_build_object('ok', false, 'msg', 'Ты уже активировал этот промокод!');
  end if;

  if v_promo.uses_count >= v_promo.max_uses then
    return jsonb_build_object('ok', false, 'msg', 'Лимит активаций этого промокода исчерпан!');
  end if;

  update public.promo_codes set uses_count = uses_count + 1 where code = v_code;
  insert into public.promo_redemptions(code, user_id) values (v_code, v_uid);

  return jsonb_build_object(
    'ok', true,
    'gold', v_promo.reward_gold,
    'xp', v_promo.reward_xp,
    'skin_id', v_promo.reward_skin
  );
end;
$$;

grant execute on function public.redeem_promo_code(text) to authenticated;

-- Добавляем секретный промокод FEDYA ровно на 2 активации!
insert into public.promo_codes(code, max_uses, uses_count, reward_gold, reward_xp, reward_skin)
values ('FEDYA', 2, 0, 5000, 500, 'secret_fedya')
on conflict (code) do update
set max_uses = excluded.max_uses, reward_gold = excluded.reward_gold, reward_xp = excluded.reward_xp, reward_skin = excluded.reward_skin;
