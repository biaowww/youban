create table if not exists public.steam_playtime_snapshots (
  user_id      uuid not null references auth.users(id) on delete cascade,
  captured_on  date not null,
  captured_at  timestamptz not null,
  game_count   integer not null check (game_count >= 0),
  games        jsonb not null,
  primary key (user_id, captured_on)
);

comment on table public.steam_playtime_snapshots is '每个 Steam 绑定用户每天一份公开游戏时长快照；games 键为 appid，时长单位为分钟';

alter table public.steam_playtime_snapshots enable row level security;

drop policy if exists steam_playtime_own_read on public.steam_playtime_snapshots;
create policy steam_playtime_own_read on public.steam_playtime_snapshots
  for select using (auth.uid() = user_id);
