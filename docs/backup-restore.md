# Backup And Restore

Use logical backups before treating the tracker as a durable long-term system.

## What is backed up

- PostgreSQL schema and data (`pg_dump`)
- Uploaded statement PDFs under `UPLOAD_DIR` (default `./storage` locally,
  `/app/uploads` in k3s)
- k3s only: the batch-import volume `/app/batch` (statements, review state and
  learned merchant rules)

A local backup does not include batch-import data; copy `BATCH_DATA_DIR`
yourself if you rely on in-review runs. No backup includes Kubernetes Secrets:
without the original `LLM_SETTINGS_ENCRYPTION_KEY`, saved AI provider keys
cannot be decrypted and must be entered again.

## Create a backup

```bash
DATABASE_URL=postgresql://... UPLOAD_DIR=./storage \
  ./scripts/backup-spending-tracker.sh
```

k3s:

```bash
KUBECTL='sudo k3s kubectl' ./scripts/backup-spending-tracker.sh --k3s
```

Backups are written to `backups/<UTC-timestamp>/` with `postgres.sql`,
`uploads.tar.gz`, `manifest.json` and, for k3s, `batch.tar.gz`. A directory
ending in `.partial` is unfinished and must not be used. Backups contain
unencrypted financial data and are readable only by the user who made them. Copy
them off the node: a backup on the same disk does not survive losing it.

## Restore

Local (stop the backend first):

```bash
DATABASE_URL=postgresql://... UPLOAD_DIR=./storage \
  ./scripts/restore-spending-tracker.sh backups/<timestamp> --yes
```

k3s (stops and restarts the backend itself, so expect a short outage):

```bash
KUBECTL='sudo k3s kubectl' \
  ./scripts/restore-spending-tracker.sh --k3s backups/<timestamp>
```

Restoring replaces everything in the target database's `public` schema, in one
transaction: if it fails, the old data stays. On k3s it then replaces the
uploaded and batch files; locally it extracts over the files in `UPLOAD_DIR`
without removing extra ones. Changes made after the backup are lost, so take a
fresh backup first.

For a local backup, use a `pg_dump` of the same major version as the server. A
newer one can write settings an older server rejects (`unrecognized
configuration parameter`). On k3s the versions always match.

## Recovery expectations

- Logical dumps are suitable for single-node k3s and local development
- For production, also snapshot Postgres and uploads PVCs at the storage layer
- Test restore on a non-production database before relying on a backup set
