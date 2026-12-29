#!/usr/bin/env bash
set -euo pipefail

DIR=/opt/youban/backups/daily
archive=${1:-$(find "$DIR" -maxdepth 1 -type f -name 'youban-*.sql.gz' -printf '%T@ %p\n' | sort -n | tail -1 | cut -d' ' -f2-)}
test -f "$archive"
test "$(stat -c '%a' "$archive")" = 600
gzip -t "$archive"

db="youban_restorecheck_$(date +%s)_$$"
[[ "$db" =~ ^youban_restorecheck_[0-9]+_[0-9]+$ ]]
cleanup() {
  docker exec supabase-db psql -U supabase_admin -d postgres -c "DROP DATABASE IF EXISTS \"$db\" WITH (FORCE);" >/dev/null
}
trap cleanup EXIT

docker exec supabase-db psql -U supabase_admin -d postgres -c "CREATE DATABASE \"$db\";" >/dev/null
gzip -dc "$archive" | docker exec -i supabase-db psql -U supabase_admin -d "$db" --set=ON_ERROR_STOP=1 --quiet --output=/dev/null
tables=$(docker exec supabase-db psql -U supabase_admin -d "$db" -At -c "SELECT count(*) FROM (VALUES (to_regclass('auth.users')), (to_regclass('public.games')), (to_regclass('public.profiles')), (to_regclass('public.user_platform_links')), (to_regclass('public.user_game_progress')), (to_regclass('public.progress_events')), (to_regclass('public.companion_sessions')), (to_regclass('public.companion_messages')), (to_regclass('public.companion_profiles')), (to_regclass('public.steam_playtime_snapshots')), (to_regclass('public.steam_link_states'))) AS required(oid) WHERE oid IS NOT NULL;")
games=$(docker exec supabase-db psql -U supabase_admin -d "$db" -At -c 'SELECT count(*) FROM public.games;')
test "$tables" = 11
test "$games" -gt 0
printf 'PASS backup restore: %s; required tables: %s; public games: %s\n' "$(basename "$archive")" "$tables" "$games"
