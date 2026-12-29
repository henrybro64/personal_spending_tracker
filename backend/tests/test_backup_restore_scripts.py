"""Round-trip the backup and restore scripts against a real Postgres.

A fake kubectl runs each `exec` locally. As in the real images, only the
postgres "container" can see the Postgres client tools.
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
import stat
import subprocess
import sys
from pathlib import Path

import psycopg
import pytest
from psycopg.conninfo import conninfo_to_dict, make_conninfo

from backend.tests.conftest import _find_postgres_command

ROOT = Path(__file__).resolve().parents[2]
BACKUP = ROOT / "scripts" / "backup-spending-tracker.sh"
RESTORE = ROOT / "scripts" / "restore-spending-tracker.sh"
DATABASE = "spending_backup_test"

FAKE_KUBECTL = r'''
import os, subprocess, sys

args = sys.argv[3:]  # drop: -n NAMESPACE
with open(os.environ["FAKE_LOG"], "a") as log:
    log.write(" ".join(args[:6]).split("\n")[0] + "\n")

def mapped(value):
    return (value.replace("/app/batch", os.environ["FAKE_BATCH"])
                 .replace("/app/uploads", os.environ["FAKE_UPLOADS"]))

if args[:2] == ["get", "deployment"]:
    spec = " ".join(args)
    if "imagePullPolicy" in spec:
        print("IfNotPresent", end="")
    elif ".image" in spec:
        print("personal-spending-tracker-backend:test", end="")
    else:
        print(os.environ.get("FAKE_REPLICAS", "1"), end="")
elif args[:2] == ["get", "configmap"]:
    print("/app/uploads", end="")
elif args[0] == "apply":
    sys.stdin.read()
elif args[0] == "exec":
    container = args[args.index("-c") + 1]
    command = [mapped(a) for a in args[args.index("--") + 1:]]
    env = dict(os.environ, PATH=os.environ["FAKE_BACKEND_PATH"], UPLOAD_DIR=os.environ["FAKE_UPLOADS"])
    if container == "postgres":
        env["PATH"] = os.environ["FAKE_POSTGRES_PATH"] + ":" + env["PATH"]
    data = None
    if "-i" in args:
        data = sys.stdin.buffer.read()
        if container == "postgres" and os.environ.get("FAKE_DROP_CONNECTION"):
            data = data[: data.rindex(b"-- PostgreSQL database dump complete")]
    out = subprocess.run(command, env=env, input=data, stdout=subprocess.PIPE)
    text = out.stdout
    if container == "postgres" and os.environ.get("FAKE_TRUNCATE_DUMP"):
        text = text[: len(text) // 2]
    sys.stdout.buffer.write(text)
    sys.exit(out.returncode)
'''


class App:
    def __init__(self, tmp_path: Path, dsn: str, pg_dump: str) -> None:
        self.dsn = dsn
        self.uploads = tmp_path / "uploads"
        self.batch = tmp_path / "batch"
        self.sqlite = self.batch / "data" / "batch_imports_user_1.sqlite3"
        self.backups = tmp_path / "backups"
        self.log = tmp_path / "kubectl.log"
        self.uploads.mkdir()
        self.sqlite.parent.mkdir(parents=True)

        fake = tmp_path / "fake_kubectl.py"
        fake.write_text(FAKE_KUBECTL)
        backend_bin = tmp_path / "backend-bin"
        backend_bin.mkdir()
        for tool in ("sh", "tar", "gzip", "find", "rm", "mkdir", "mv", "rmdir", "sleep"):
            (backend_bin / tool).symlink_to(shutil.which(tool))
        python = backend_bin / "python3"
        python.write_text(f'#!/bin/sh\nexec "{sys.executable}" "$@"\n')
        python.chmod(0o755)

        info = conninfo_to_dict(dsn)
        self.env = {
            **os.environ,
            "KUBECTL": f"{sys.executable} {fake}",
            "BACKUP_ROOT": str(self.backups),
            "FAKE_LOG": str(self.log),
            "FAKE_BATCH": str(self.batch),
            "FAKE_UPLOADS": str(self.uploads),
            "FAKE_BACKEND_PATH": str(backend_bin),
            "FAKE_POSTGRES_PATH": str(Path(pg_dump).parent),
            "POSTGRES_USER": str(info["user"]),
            "POSTGRES_DB": DATABASE,
            "PGHOST": str(info["host"]),
            "PGPORT": str(info.get("port", 5432)),
            "PGPASSWORD": str(info.get("password", "")),
        }

    def run(self, script: Path, *args: str, **env: str) -> subprocess.CompletedProcess[str]:
        self.log.write_text("")
        return subprocess.run(
            ["bash", str(script), *args],
            env={**self.env, **env},
            capture_output=True,
            text=True,
            timeout=120,
        )

    def backup(self) -> Path:
        before = set(self.backups.glob("*"))
        result = self.run(BACKUP, "--k3s")
        assert result.returncode == 0, result.stderr
        (created,) = set(self.backups.glob("*")) - before
        return created

    def restore(self, backup: Path, **env: str) -> subprocess.CompletedProcess[str]:
        return self.run(RESTORE, "--k3s", "--yes", str(backup), **env)

    def sql(self, statement: str) -> list[tuple]:
        with psycopg.connect(self.dsn) as connection:
            cursor = connection.execute(statement)
            return cursor.fetchall() if cursor.description else []

    def users(self) -> list[str]:
        return [row[0] for row in self.sql("SELECT display_name FROM users ORDER BY display_name")]

    def set_state(self, label: str) -> None:
        self.sql("DELETE FROM users")
        self.sql(
            "INSERT INTO users (email, password_hash, display_name) "
            f"VALUES ('{label}@example.test', 'x', '{label}')"
        )
        for path in self.uploads.iterdir():
            path.unlink()
        (self.uploads / f"{label}.pdf").write_text(label)
        with sqlite3.connect(self.sqlite) as connection:
            connection.execute("CREATE TABLE IF NOT EXISTS rules (merchant TEXT)")
            connection.execute("DELETE FROM rules")
            connection.execute("INSERT INTO rules VALUES (?)", (label,))
        connection.close()

    def state(self) -> tuple[list[str], list[str], list[tuple]]:
        with sqlite3.connect(self.sqlite) as connection:
            rules = connection.execute("SELECT merchant FROM rules").fetchall()
        connection.close()
        return self.users(), sorted(p.name for p in self.uploads.iterdir()), rules


@pytest.fixture
def app(database_url: str, tmp_path: Path):
    import backend.database as database
    from backend.db import close_all_pools

    pg_dump = _find_postgres_command("pg_dump")
    if pg_dump is None:
        pytest.skip("pg_dump is not installed")
    dsn = make_conninfo(database_url, dbname=DATABASE)
    with psycopg.connect(database_url, autocommit=True) as connection:
        connection.execute(f"DROP DATABASE IF EXISTS {DATABASE}")
        connection.execute(f"CREATE DATABASE {DATABASE}")
    try:
        database.init_db(dsn)
        close_all_pools()
        app = App(tmp_path, dsn, pg_dump)
        app.set_state("old")
        yield app
    finally:
        close_all_pools()
        with psycopg.connect(database_url, autocommit=True) as connection:
            connection.execute(f"DROP DATABASE IF EXISTS {DATABASE} WITH (FORCE)")


def test_backup_then_restore_over_changed_data(app: App) -> None:
    saved = app.state()
    backup = app.backup()
    app.set_state("new")
    app.sql("CREATE TABLE added_by_newer_migration (id int)")

    result = app.restore(backup)

    assert result.returncode == 0, result.stderr
    assert app.state() == saved
    assert app.sql("SELECT to_regclass('added_by_newer_migration')") == [(None,)]
    log = app.log.read_text()
    helper = "pod/spending-tracker-volume-helper"
    assert log.index("--replicas=0") < log.index("exec -i deployment/postgres")
    assert log.index("exec -i deployment/postgres") < log.index(helper)
    assert log.index(helper) < log.rindex("--replicas=1")
    assert "exec -i deployment/backend" not in log


def test_backup_of_a_restored_database_can_be_restored(app: App) -> None:
    assert app.restore(app.backup()).returncode == 0
    saved = app.state()
    second = app.run(BACKUP, "--k3s", BACKUP_ROOT=str(app.backups / "second"))
    assert second.returncode == 0, second.stderr
    (backup,) = (app.backups / "second").iterdir()
    app.set_state("new")

    result = app.restore(backup)

    assert result.returncode == 0, result.stderr
    assert app.state() == saved


def test_backup_is_private_and_complete(app: App) -> None:
    backup = app.backup()
    assert stat.S_IMODE(backup.stat().st_mode) == 0o700
    manifest = json.loads((backup / "manifest.json").read_text())
    for key in ("postgres_dump", "uploads_archive", "batch_archive"):
        assert (backup / manifest[key]).stat().st_size > 0
    log = app.log.read_text()
    helper = "pod/spending-tracker-volume-helper"
    assert log.index("--replicas=0") < log.index("exec deployment/postgres")
    assert log.index("exec deployment/postgres") < log.index(helper)
    assert log.index(helper) < log.rindex("--replicas=1")
    assert "exec deployment/backend" not in log


def test_truncated_dump_leaves_no_backup(app: App) -> None:
    result = app.run(BACKUP, "--k3s", FAKE_TRUNCATE_DUMP="1")
    assert result.returncode != 0
    assert "incomplete" in result.stderr
    assert list(app.backups.iterdir()) == []
    assert app.log.read_text().rstrip().endswith("--replicas=1")


def test_connection_lost_during_restore_keeps_current_data(app: App) -> None:
    backup = app.backup()
    app.set_state("new")
    current = app.state()

    result = app.restore(backup, FAKE_DROP_CONNECTION="1")

    assert result.returncode != 0
    assert app.state() == current


def test_failed_restore_keeps_data_and_restarts_backend(app: App) -> None:
    backup = app.backup()
    app.set_state("new")
    current = app.state()
    dump = backup / "postgres.sql"
    dump.write_text("SELECT broken;\n" + dump.read_text())

    result = app.restore(backup, FAKE_REPLICAS="2")

    assert result.returncode != 0
    assert "rolled back" in result.stderr
    assert app.state() == current
    assert app.log.read_text().rstrip().endswith("--replicas=2")


def test_damaged_backup_is_refused_before_any_change(app: App) -> None:
    backup = app.backup()
    archive = backup / "uploads.tar.gz"
    archive.write_bytes(archive.read_bytes()[:40])

    result = app.restore(backup)

    assert result.returncode != 0
    assert "nothing was changed" in result.stderr
    assert app.log.read_text() == ""


def test_older_backup_without_batch_data_keeps_batch_files(app: App) -> None:
    backup = app.backup()
    (backup / "batch.tar.gz").unlink()
    app.set_state("new")

    assert app.restore(backup).returncode == 0

    assert app.state() == (["old"], ["old.pdf"], [("new",)])


def test_local_backup_and_restore_over_existing_database(app: App) -> None:
    path = f"{app.env['FAKE_POSTGRES_PATH']}:{os.environ['PATH']}"
    env = {"DATABASE_URL": app.dsn, "UPLOAD_DIR": str(app.uploads), "PATH": path}
    assert app.run(BACKUP, **env).returncode == 0
    (backup,) = app.backups.iterdir()
    app.set_state("new")

    result = app.run(RESTORE, "--yes", str(backup), **env)

    assert result.returncode == 0, result.stderr
    assert app.users() == ["old"]
