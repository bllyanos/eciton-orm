#!/bin/sh
# Runs all tests: those with SQLite, and those with a Postgres of its own in Docker, which is gone
# afterwards.
#
#   ./test.sh                 the usual version
#   ./test.sh postgres:18     another one
#
# SWARM is the swarm to use, CPUS the cores that all of it may take, like `11` or `0-3`, and PG a
# folder with swarm-pg, to try a version of it that is not out yet.
set -e
cd "$(dirname "$0")"
image=${1:-postgres:17-alpine}
swarm=$(command -v "${SWARM:-swarm}")
run="${CPUS:+nice -n 19 taskset -c $CPUS} $swarm"
$run test

work=$(mktemp -d)
name=sworm-$$
trap 'docker rm -f -v "$name" >/dev/null 2>&1; rm -rf "$work"' EXIT
trap 'exit 1' INT TERM

# A project that uses both packages, as sworm itself does not need the one for Postgres.
mkdir -p "$work/packages/sworm"
cp -r swarm.toml src "$work/packages/sworm"
cp -r postgres/tests "$work"
printf '[package]\nname = "both"\n' > "$work/swarm.toml"
if [ -n "$PG" ]; then
  mkdir "$work/packages/pg"
  cp -r "$PG/swarm.toml" "$PG/src" "$work/packages/pg"
else
  (cd "$work" && $run add git@github.com:bllyanos/swarm-pg.git)
fi

docker run -d --name "$name" ${CPUS:+--cpuset-cpus "$CPUS"} --memory 512m -p 127.0.0.1::5432 -e POSTGRES_PASSWORD=secret \
  "$image" -c fsync=off -c shared_buffers=32MB >/dev/null
port=$(docker port "$name" 5432 | head -1 | sed 's/.*://')
# While it sets itself up, it only listens inside.
tries=0
until docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres; do
  tries=$((tries + 1))
  if [ $tries -gt 200 ]; then docker logs "$name"; exit 1; fi
  sleep 0.3
done
cd "$work"
PG_PLACE="localhost:$port/postgres" $run test
