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

create table if not exists public.steam_link_states (
  state_hash   text primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  expires_at   timestamptz not null,
  return_to    text,
  consumed_at  timestamptz,
  created_at   timestamptz not null default now()
);

comment on table public.steam_link_states is 'Steam OpenID 一次性绑定状态；只存 SHA-256 哈希，10 分钟有效';
create index if not exists idx_steam_link_states_expiry on public.steam_link_states (expires_at);
alter table public.steam_link_states enable row level security;
