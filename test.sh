#!/bin/sh
# Runs all tests: with SQLite, and with a temporary PostgreSQL container in Docker, which is removed
# afterwards.
#
#   ./test.sh                 the default version
#   ./test.sh postgres:18     another image
#
# Environment variables: TERIUM is the Tetramorium executable, CPUS the cores to use, like `11` or `0-3`, and
# PG a folder with tetramorium-pg, to test against an unreleased version of it.
set -e
cd "$(dirname "$0")"
image=${1:-postgres:17-alpine}
terium=$(command -v "${TERIUM:-terium}")
run="${CPUS:+nice -n 19 taskset -c $CPUS} $terium"
$run test </dev/null

work=$(mktemp -d)
name=orm-$$
trap 'docker rm -f -v "$name" >/dev/null 2>&1; rm -rf "$work"' EXIT
trap 'exit 1' INT TERM

# What `orm.init` writes compiles and works, and the first migration is applied once.
new="$work/new"
mkdir -p "$new/src"
printf '[package]\nname = "new"\n\n[dependencies]\norm = { path = "%s" }\n' "$PWD" > "$new/terium.toml"
printf 'pub struct Book do\n  id: Int\n  title: String\nend\n' > "$new/src/store.terium"
printf 'fn main(), do: panic("not this one")\n' > "$new/src/main.terium"
(
  cd "$new"
  $run do orm.init
  $run format --check .
  $run check
  sed -i 's/^import orm/import new.store\nimport orm/; s/# orm.schema(users.User)/orm.schema(store.Book)/' scripts/generate.terium
  $run do generate
  $run do generate --check
  [ "$($run do migrate)" = "applied 1" ]
  [ "$($run do migrate)" = "nothing to do" ]
  if $run do orm.init; then exit 1; fi
)

# A project that depends on both packages, as orm itself does not depend on tetramorium-pg.
mkdir -p "$work/packages/orm"
cp -r terium.toml src "$work/packages/orm"
cp -r postgres/tests "$work"
printf '[package]\nname = "both"\n' > "$work/terium.toml"
if [ -n "$PG" ]; then
  mkdir "$work/packages/pg"
  cp -r "$PG/terium.toml" "$PG/src" "$work/packages/pg"
else
  (cd "$work" && $run add github.com/bllyanos/tetramorium-pg)
fi

docker run -d --name "$name" ${CPUS:+--cpuset-cpus "$CPUS"} --memory 512m -p 127.0.0.1::5432 -e POSTGRES_PASSWORD=secret \
  "$image" -c fsync=off -c shared_buffers=32MB >/dev/null
port=$(docker port "$name" 5432 | head -1 | sed 's/.*://')
# During initialization, the server does not listen on TCP yet.
tries=0
until docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres; do
  tries=$((tries + 1))
  if [ $tries -gt 200 ]; then docker logs "$name"; exit 1; fi
  sleep 0.3
done
cd "$work"
PG_PLACE="localhost:$port/postgres" $run test
