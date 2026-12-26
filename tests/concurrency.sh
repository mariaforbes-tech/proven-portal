#!/usr/bin/env bash
# Isolated local PostgreSQL test. Loopback only with ephemeral SCRAM credentials.
set -euo pipefail
cd "$(dirname "$0")/.."
unset PGHOSTADDR PGSERVICE PGPASSWORD PGDATABASE PGUSER PGPORT
scratch=$(mktemp -d)
export PGHOST=127.0.0.1
export PGPORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
export PGPASSWORD=$(python3 -c 'import secrets;print(secrets.token_urlsafe(32))')
umask 077
printf "%s" "$PGPASSWORD" > "$scratch/testpass" 
export PGDATA="$scratch/db"
trap 'pg_ctl -D "$PGDATA" -m immediate stop >/dev/null || true; rm -rf -- "$scratch"' EXIT
initdb -U testlocal -A scram-sha-256 --pwfile="$scratch/testpass" --no-locale -E UTF8 -D "$PGDATA" >/dev/null
pg_ctl -D "$PGDATA" -o "-p $PGPORT -c unix_socket_directories='' -c listen_addresses=127.0.0.1 -c fsync=off -c dynamic_shared_memory_type=mmap -c shared_buffers=4MB -c max_connections=10" -l "$scratch/postgres.log" -w start || { cat "$scratch/postgres.log"; exit 1; }
db(){ psql -X -v ON_ERROR_STOP=1 -h "$PGHOST" -U testlocal -d postgres -Atq "$@"; }
db <<'SQL'
select version();
create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;
create function is_finance() returns boolean language sql as $$select true$$;
create table projects(id uuid primary key);create table expenses(id uuid primary key);create table fixed_costs(id uuid primary key);
grant usage on schema auth to authenticated;
SQL
db -1 -f finance-core.sql
db -c "insert into ps_fin_accounts(id,provider,external_id,institution,entity,holder,product)
values(auth.uid(),'mock','test-replay','test','Proven','test','test')"
sql="insert into ps_fin_bank(account,transaction_id,version,status,occurred,amount,currency,batch)
values(auth.uid(),'same-id',1,'pending',current_date,123,'USD',gen_random_uuid()) on conflict do nothing returning transaction_id"
db -c "begin; $sql; select pg_sleep(3); commit" >"$scratch/one" & a=$!
for i in {1..60}; do
 if [ "$(db -c "select count(*) from pg_stat_activity where wait_event='PgSleep'")" = 1 ]; then break; fi
 sleep .03
done
db -c "begin; $sql; commit" >"$scratch/two" & b=$!
locked=0
for i in {1..60}; do
 if [ "$(db -c "select count(*) from pg_stat_activity where wait_event_type='Lock' and query like '%same-id%'")" = 1 ]; then locked=1; break; fi
 sleep .03
done
wait "$a"; wait "$b"
echo "waited_for_lock=$locked"
test "$locked" = 1
test "$(cat "$scratch/one")" = same-id
test -z "$(cat "$scratch/two")"
test "$(db -c 'select count(*) from ps_fin_bank')" = 1
test "$(db -c 'select count(*) from ps_fin_latest')" = 1
echo 'PASS two overlapping transactions, one insert, one conflict, one current row'
