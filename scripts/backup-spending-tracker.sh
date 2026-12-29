#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Create a timestamped backup of PostgreSQL and uploaded statement files.

Local:
  DATABASE_URL=postgresql://... UPLOAD_DIR=./storage ./scripts/backup-spending-tracker.sh

k3s (also saves the batch-import volume):
  KUBECTL='sudo k3s kubectl' ./scripts/backup-spending-tracker.sh --k3s
EOF
}

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
KUBECTL="${KUBECTL:-sudo k3s kubectl}"
NS="${NAMESPACE:-spending-tracker}"
MODE="local"
BACKUP_ROOT="${BACKUP_ROOT:-$REPO_ROOT/backups}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --k3s) MODE="k3s"; shift ;;
    -h | --help) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 1 ;;
  esac
done

timestamp="$(date -u +"%Y%m%dT%H%M%SZ")"
final_dir="$BACKUP_ROOT/$timestamp"
# Work in *.partial and rename at the end, so a directory without that suffix
# is always a complete backup. Backups hold bank data: owner access only.
umask 077
backup_dir="$final_dir.partial"
mkdir -p "$BACKUP_ROOT"
mkdir "$backup_dir"
trap 'rm -rf "$backup_dir"' EXIT

write_manifest() {
  local postgres_file="$1"
  local uploads_archive="$2"
  local batch_line=""
  if [[ -n "${3:-}" ]]; then
    batch_line=",
  \"batch_archive\": \"$(basename "$3")\""
  fi
  cat >"$backup_dir/manifest.json" <<EOF
{
  "created_at": "$(date -u +"%Y-%m-%dT%H:%M:%SZ")",
  "mode": "$MODE",
  "postgres_dump": "$(basename "$postgres_file")",
  "uploads_archive": "$(basename "$uploads_archive")"$batch_line
}
EOF
}

# A dropped connection can leave a short file, so check the content as well as
# the exit code. pg_dump writes this line last.
check_dump() {
  if ! tail -n 20 "$1" | grep -q '^-- PostgreSQL database dump complete'; then
    echo "The database dump is incomplete; no backup was written." >&2
    exit 1
  fi
}

run_local_backup() {
  if [[ -z "${DATABASE_URL:-}" ]]; then
    echo "DATABASE_URL is required for local backups." >&2
    exit 1
  fi
  if ! command -v pg_dump >/dev/null 2>&1; then
    echo "pg_dump is required for local backups." >&2
    exit 1
  fi

  postgres_file="$backup_dir/postgres.sql"
  uploads_archive="$backup_dir/uploads.tar.gz"
  upload_dir="${UPLOAD_DIR:-$REPO_ROOT/storage}"

  pg_dump "$DATABASE_URL" --format=plain --no-owner --no-privileges >"$postgres_file"
  check_dump "$postgres_file"
  if [[ -d "$upload_dir" ]]; then
    tar -czf "$uploads_archive" -C "$upload_dir" .
  else
    tar -czf "$uploads_archive" --files-from /dev/null
  fi
  write_manifest "$postgres_file" "$uploads_archive"
}

# Writes a tar.gz of the batch volume to stdout. SQLite files are copied with
# SQLite's own backup call, so a file being written to is still consistent.
BATCH_ARCHIVE_PY='
import os, sqlite3, sys, tarfile, tempfile

root = sys.argv[1]
with tempfile.TemporaryDirectory() as tmp, tarfile.open(fileobj=sys.stdout.buffer, mode="w|gz") as tar:
    for folder, dirs, files in os.walk(root):
        if folder == root and ".restore" in dirs:
            dirs.remove(".restore")
        tar.add(folder, arcname=os.path.relpath(folder, root), recursive=False)
        for name in files:
            path = os.path.join(folder, name)
            arcname = os.path.relpath(path, root)
            if name.endswith((".sqlite3-wal", ".sqlite3-shm", ".sqlite3-journal")):
                continue
            if name.endswith(".sqlite3"):
                copy = os.path.join(tmp, "copy.sqlite3")
                source, target = sqlite3.connect(path), sqlite3.connect(copy)
                source.backup(target)
                source.close()
                target.close()
                tar.add(copy, arcname=arcname)
                os.remove(copy)
            else:
                tar.add(path, arcname=arcname)
'

run_k3s_backup() {
  read -r -a kubectl_cmd <<<"$KUBECTL"
  postgres_file="$backup_dir/postgres.sql"
  uploads_archive="$backup_dir/uploads.tar.gz"

  batch_archive="$backup_dir/batch.tar.gz"

  # Use the Postgres pod: it has pg_dump in the server's own version. The
  # backend image has no Postgres client tools.
  echo "Saving the database"
  "${kubectl_cmd[@]}" -n "$NS" exec deployment/postgres -c postgres -- \
    sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=plain --no-owner --no-privileges' \
    >"$postgres_file"
  check_dump "$postgres_file"

  echo "Saving uploaded statements"
  "${kubectl_cmd[@]}" -n "$NS" exec deployment/backend -c backend -- \
    sh -c 'cd "${UPLOAD_DIR:-/app/uploads}" && tar -czf - --exclude=./.restore .' >"$uploads_archive"
  gzip -t "$uploads_archive"

  echo "Saving batch-import data"
  "${kubectl_cmd[@]}" -n "$NS" exec deployment/backend -c backend -- \
    python3 -c "$BATCH_ARCHIVE_PY" /app/batch >"$batch_archive"
  gzip -t "$batch_archive"

  write_manifest "$postgres_file" "$uploads_archive" "$batch_archive"
}

if [[ "$MODE" == "k3s" ]]; then
  run_k3s_backup
else
  run_local_backup
fi

mv "$backup_dir" "$final_dir"
echo "Backup written to $final_dir"
