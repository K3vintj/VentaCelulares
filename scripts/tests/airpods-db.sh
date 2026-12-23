#!/usr/bin/env bash
# Run only against a private, disposable PostgreSQL cluster. Never read DATABASE_URL.
set -euo pipefail
export PATH="$(pg_config --bindir):$PATH"
tmp=$(mktemp -d)
trap 'pg_ctl -D "$tmp/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
initdb -U postgres -D "$tmp/db" --no-locale -E UTF8 --auth-local=trust --auth-host=reject >/dev/null
pg_ctl -D "$tmp/db" -o "-k $tmp -c listen_addresses='' -F" -w start
sql=(psql -X -v ON_ERROR_STOP=1 -q -h "$tmp" -U postgres -d postgres)
"${sql[@]}" <<'SQL'
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
SQL
node platform/prepare-staging-schema.mjs
"${sql[@]}" -f platform/output/staging-schema.sql
"${sql[@]}" -f scripts/tests/airpods-batch.sql
"${sql[@]}" -f scripts/tests/airpods-management.sql
