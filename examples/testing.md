# Testing

Install dependencies with `npm ci`. Run `npm run test:unit` and `npm run test:lint` without a database. The local HTTPS tests use the `openssl` command with support for `req -addext`.

## Integration tests

**Use a disposable InfluxDB instance.** The integration suite drops and recreates its test database and changes users and privileges across the instance. Never point it at a shared or production server, even with a separate database name.

Run these commands in a shell with Docker and curl 7.71 or later available. The container has no mounted data and publishes its API only on a temporary loopback port. This example uses a local test instance without authentication. Use HTTPS and a dedicated, least-privileged account for application connections to remote servers.

```sh
(
  set -eu
  id=$(docker run --rm -d -p 127.0.0.1::8086 influxdb:1.8)
  trap 'docker stop "$id" >/dev/null' EXIT
  port=$(docker port "$id" 8086/tcp | cut -d: -f2)
  curl --fail --retry 15 --retry-connrefused --retry-all-errors --retry-delay 1 "http://127.0.0.1:$port/ping"
  export INFLUX_HOST="{\"host\":\"127.0.0.1\",\"port\":$port}"
  export INFLUX_TEST_DB=influx_test_db
  export INFLUX_TEST_DISPOSABLE=1
  npm test
)
```

The container is removed when the shell exits. To watch unit tests while editing, run `npm run test:watch`.
