#!/bin/sh
# Makes the documentation, and runs all code in it, also what needs a PostgreSQL. That is a temporary
# container in Docker, which is removed afterwards.
#
#   manual/make.sh            writes the pages into manual/_site
#   manual/make.sh <folder>   writes them there
#
# Environment variables: TERIUM is the Tetramorium executable, and CPUS the cores to use, like `11` or `0-3`.
set -e
to=$(realpath -m "${1:-$(dirname "$0")/_site}")
cd "$(dirname "$0")"
terium=$(command -v "${TERIUM:-terium}")
name=orm-manual-$$
trap 'docker rm -f -v "$name" >/dev/null 2>&1' EXIT
trap 'exit 1' INT TERM

docker run -d --name "$name" ${CPUS:+--cpuset-cpus "$CPUS"} --memory 512m -p 127.0.0.1::5432 -e POSTGRES_PASSWORD=secret \
  postgres:17-alpine -c fsync=off -c shared_buffers=32MB >/dev/null
# During initialization, the server does not listen on TCP yet.
tries=0
until docker exec "$name" pg_isready -q -h 127.0.0.1 -U postgres; do
  tries=$((tries + 1))
  if [ $tries -gt 200 ]; then docker logs "$name"; exit 1; fi
  sleep 0.3
done
port=$(docker port "$name" 5432 | head -1 | sed 's/.*://')
DATABASE_URL="postgres://postgres:secret@localhost:$port/postgres" ${CPUS:+taskset -c $CPUS} "$terium" docs . "$to"
