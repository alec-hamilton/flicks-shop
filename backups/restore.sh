#!/usr/bin/env bash
# Loads a decrypted Backup into a database already on the Backup's migrations, in one transaction,
# so a restore either works whole or changes nothing (ADR-0013):
#
#   backups/restore.sh [--replace] <decrypted Backup> <database URL>
#
# It loads the data of public and shop, their sequences with it, but not supabase_migrations, which
# the database's own migrations wrote. It refuses a database where any table in public or shop
# holds a row, unless given --replace, which empties every table in public and shop in the same
# transaction as the load. The constraint triggers check the data as it commits.
#
# Exits 0 once restored, 3 when it refuses, 2 for a usage error and 1 when anything else fails,
# having changed nothing. It needs psql and pg_restore at Postgres 17.6 or later: the nightly
# check runs it in Supabase's Postgres image. Decrypting the Backup, bringing the database onto its
# migrations, the role passwords and Hyperdrive stay by hand, as AGENTS.md says.
#
# What it prints names no Member, since the nightly check's output stays in the Actions log. psql
# reports each error by its SQLSTATE alone, as an error's message can quote the value it's about,
# such as invalid input syntax for type integer: "<value>".
set -euo pipefail

usage() {
	echo "Usage: $0 [--replace] <decrypted Backup> <database URL>" >&2
	exit 2
}

replace=false
if [[ ${1:-} == --replace ]]; then
	replace=true
	shift
fi
[[ $# -eq 2 ]] || usage
backup=$1
database_url=$2
if [[ ! -f $backup ]]; then
	echo "Not restoring: there's no Backup at $backup" >&2
	exit 2
fi

# The SQLSTATE the guard below refuses with: one of the script's own, which nothing else raises.
refusal_state=RS001

# The tables the shop's data is in, as SQL that lists them.
tables="select format('%I.%I', schemaname, tablename) as name
          from pg_tables
         where schemaname in ('public', 'shop')"

if [[ $replace == true ]]; then
	make_room="do \$empty\$
begin
  execute (select 'truncate ' || string_agg(name, ', ') from ($tables) shop_tables);
end
\$empty\$;"
else
	make_room="do \$guard\$
declare
  shop_table text;
  holds_rows boolean;
begin
  for shop_table in select name from ($tables) shop_tables order by name loop
    execute format('select exists (select from %s)', shop_table) into holds_rows;
    if holds_rows then
      raise exception '% holds rows', shop_table using errcode = '$refusal_state';
    end if;
  end loop;
end
\$guard\$;"
fi

# The whole restore as one script for psql. It commits only once pg_restore has given every row: if
# pg_restore fails, psql reaches the end with the transaction open, and the server rolls it back.
restore() {
	cat <<SQL
\\set ON_ERROR_STOP on
\\set VERBOSITY sqlstate
\\set SHOW_CONTEXT never
begin;
$make_room
SQL
	pg_restore --data-only --schema=public --schema=shop --file=- -- "$backup" &&
		echo "commit;"
}

errors=$(mktemp)
trap 'rm -f "$errors"' EXIT
set +e
restore | psql --no-psqlrc --quiet --output=/dev/null --dbname="$database_url" 2>"$errors"
statuses=("${PIPESTATUS[@]}")
set -e
cat "$errors" >&2

# pg_restore failing on its own, rather than cut off by psql stopping (SIGPIPE, 141).
if [[ ${statuses[0]} -ne 0 && ${statuses[0]} -ne 141 ]]; then
	echo "Not restored: pg_restore couldn't read the Backup, so nothing changed" >&2
	exit 1
fi
if [[ ${statuses[1]} -ne 0 ]]; then
	if grep -q "ERROR: *$refusal_state\$" "$errors"; then
		echo "Not restoring: the database already holds the shop's data. Run again with --replace to replace it." >&2
		exit 3
	fi
	echo "Not restored: the database refused it, so nothing changed. Is it on the Backup's migrations?" >&2
	exit 1
fi
echo "Restored $backup"
