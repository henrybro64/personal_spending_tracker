#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Restore PostgreSQL and uploaded statement files from a backup directory.

Local:
  DATABASE_URL=postgresql://... UPLOAD_DIR=./storage \
    ./scripts/restore-spending-tracker.sh backups/20260101T120000Z

k3s (stops the backend until the database and files are restored):
  KUBECTL='sudo k3s kubectl' ./scripts/restore-spending-tracker.sh --k3s backups/20260101T120000Z
EOF
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
# shellcheck source=lib-k3s-volumes.sh
source "$SCRIPT_DIR/lib-k3s-volumes.sh"
KUBECTL="${KUBECTL:-sudo k3s kubectl}"
NS="${NAMESPACE:-spending-tracker}"
MODE="local"
ASSUME_YES=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --k3s) MODE="k3s"; shift ;;
    -y | --yes) ASSUME_YES=1; shift ;;
    -h | --help) usage; exit 0 ;;
    *)
      if [[ -z "${BACKUP_DIR:-}" ]]; then
        BACKUP_DIR="$1"
        shift
      else
        echo "Unknown option: $1" >&2
        usage >&2
        exit 1
      fi
      ;;
  esac
done

if [[ -z "${BACKUP_DIR:-}" ]]; then
  echo "Backup directory is required." >&2
  usage >&2
  exit 1
fi

if [[ ! -d "$BACKUP_DIR" ]]; then
  echo "Backup directory not found: $BACKUP_DIR" >&2
  exit 1
fi

postgres_dump="$BACKUP_DIR/postgres.sql"
uploads_archive="$BACKUP_DIR/uploads.tar.gz"
if [[ ! -f "$postgres_dump" || ! -f "$uploads_archive" ]]; then
  echo "Backup must contain postgres.sql and uploads.tar.gz" >&2
  exit 1
fi

# Check everything before changing anything.
if ! tail -n 20 "$postgres_dump" | grep -q '^-- PostgreSQL database dump complete'; then
  echo "postgres.sql is incomplete; nothing was changed." >&2
  exit 1
fi
batch_archive="$BACKUP_DIR/batch.tar.gz"
for archive in "$uploads_archive" "$batch_archive"; do
  if [[ -f "$archive" ]] && ! gzip -t "$archive"; then
    echo "$archive is damaged; nothing was changed." >&2
    exit 1
  fi
done

confirm() {
  echo "This will overwrite the current database and upload files."
  if [[ "$MODE" == "k3s" ]]; then
    echo "The backend stays stopped until the database and files are restored."
    if [[ -f "$batch_archive" ]]; then
      echo "Batch-import files will be overwritten too."
    else
      echo "This backup has no batch.tar.gz; batch-import files stay as they are."
    fi
  fi
  echo "Backup source: $BACKUP_DIR"
  if [[ "$ASSUME_YES" -eq 1 ]]; then
    return 0
  fi
  read -r -p "Continue? [y/N] " reply
  case "$reply" in
    y | Y | yes | YES) ;;
    *) echo "Aborted."; exit 0 ;;
  esac
}

# Empty the public schema, then load the dump, in one transaction. BEGIN and
# COMMIT are part of the stream on purpose: if the connection drops halfway,
# COMMIT never arrives and Postgres keeps the old data. (psql
# --single-transaction would commit whatever had arrived.)
restore_sql() {
  cat <<'EOF'
BEGIN;
SET LOCAL client_min_messages = warning;
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT USAGE ON SCHEMA public TO PUBLIC;
COMMENT ON SCHEMA public IS 'standard public schema';
-- Postgres 14+ default owner. Otherwise the next pg_dump would contain its own
-- CREATE SCHEMA public and could not be restored.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pg_database_owner') THEN
    ALTER SCHEMA public OWNER TO pg_database_owner;
  END IF;
END
$$;
EOF
  cat "$postgres_dump"
  printf '\nCOMMIT;\n\\echo restore-committed\n'
}

# psql also exits 0 when its input just stops, so success needs the marker that
# follows COMMIT. "$@" is the command that runs psql.
load_database() {
  local output
  if output="$(restore_sql | "$@")" && [[ "$output" == *restore-committed* ]]; then
    return
  fi
  echo "Database restore failed and was rolled back; files were not changed." >&2
  exit 1
}

restore_local() {
  if [[ -z "${DATABASE_URL:-}" ]]; then
    echo "DATABASE_URL is required." >&2
    exit 1
  fi
  upload_dir="${UPLOAD_DIR:-$REPO_ROOT/storage}"
  load_database psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -o /dev/null
  mkdir -p "$upload_dir"
  tar -xzf "$uploads_archive" -C "$upload_dir"
}

# Replace the contents of a volume directory with an archive. Extracts fully
# before deleting anything, so a failed copy leaves the current files alone.
restore_volume_dir() {
  local archive="$1" dir="$2"
  "${kubectl_cmd[@]}" -n "$NS" exec -i "pod/${FILES_POD}" -c "$FILES_CONTAINER" -- sh -c '
    set -e
    cd "$1"
    rm -rf .restore
    mkdir .restore
    tar -xzf - -C .restore
    find . -mindepth 1 -maxdepth 1 ! -name .restore -exec rm -rf {} +
    find .restore -mindepth 1 -maxdepth 1 -exec mv {} . \;
    rmdir .restore' sh "$dir" <"$archive"
}

cleanup_k3s_restore() {
  trap - EXIT
  delete_files_pod
  start_backend
}

restore_k3s() {
  read -r -a kubectl_cmd <<<"$KUBECTL"
  replicas="$(backend_replicas)"

  trap cleanup_k3s_restore EXIT
  stop_backend

  echo "Restoring the database"
  # The Postgres pod has psql; the backend image does not.
  load_database "${kubectl_cmd[@]}" -n "$NS" exec -i deployment/postgres -c postgres -- \
    sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -q -v ON_ERROR_STOP=1 -o /dev/null'

  # Keep the backend down until the files match the restored database.
  # Starting it earlier would let a request write rows or PDFs that the
  # later volume replace would then delete.
  start_files_pod

  echo "Restoring uploaded statements"
  restore_volume_dir "$uploads_archive" "$upload_dir"
  if [[ -f "$batch_archive" ]]; then
    echo "Restoring batch-import data"
    restore_volume_dir "$batch_archive" /app/batch
  fi

  delete_files_pod
  echo "Starting the backend (applies any newer migrations)"
  start_backend
  "${kubectl_cmd[@]}" -n "$NS" rollout status deployment/backend --timeout=180s
  trap - EXIT
}

confirm
if [[ "$MODE" == "k3s" ]]; then
  restore_k3s
else
  restore_local
fi

echo "Restore completed from $BACKUP_DIR"
