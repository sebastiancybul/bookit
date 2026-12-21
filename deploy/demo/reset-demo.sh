#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

docker compose -f "$repo_root/compose.prod.yaml" --env-file "$repo_root/.env.prod" exec -T postgres \
  sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < "$repo_root/deploy/demo/demo-data.sql"
