#!/usr/bin/env bash
set -euo pipefail

DIR=/opt/youban/backups/daily
mkdir -p "$DIR"
chmod 700 "$DIR"
stamp=$(date +%Y%m%d-%H%M%S)
tmp="$DIR/.youban-${stamp}.sql.gz.tmp"
docker exec supabase-db pg_dump -U postgres -d postgres | gzip -9 > "$tmp"
test -s "$tmp"
gzip -t "$tmp"
mv "$tmp" "$DIR/youban-${stamp}.sql.gz"
find "$DIR" -type f -name 'youban-*.sql.gz' -mtime +14 -delete
