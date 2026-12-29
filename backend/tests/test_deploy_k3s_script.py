"""Run scripts/deploy-k3s.sh against a fake cluster (no Docker, no k3s).

The fake kubectl remembers applied objects between runs, so a test can deploy
twice and check what the second deploy did to the first one's settings.
"""

from __future__ import annotations

import base64
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "deploy-k3s.sh"

pytestmark = pytest.mark.skipif(
    shutil.which("envsubst") is None, reason="envsubst (gettext) is not installed"
)

FAKE_KUBECTL = r'''
import base64, json, os, re, sys
from pathlib import Path

state_path = Path(os.environ["FAKE_STATE"])
state = json.loads(state_path.read_text()) if state_path.exists() else {}
args = sys.argv[1:]
if args[:1] == ["-n"]:
    args = args[2:]
with open(os.environ["FAKE_LOG"], "a") as log:
    log.write("kubectl " + " ".join(args) + "\n")

def store(kind, name, obj):
    state[f"{kind.lower()}/{name}"] = obj
    state_path.write_text(json.dumps(state))

if args[0] == "get":
    if os.environ.get("FAKE_GET_FAILS"):
        sys.exit("Unable to connect to the server: connection refused")
    kind = {"pvc": "persistentvolumeclaim"}.get(args[1], args[1])
    if len(args) < 3 or args[2].startswith("-"):
        sys.exit(0)
    obj = state.get(f"{kind}/{args[2]}")
    if obj is None:
        if "--ignore-not-found" in args:
            sys.exit(0)
        sys.exit(f'Error from server (NotFound): {kind} "{args[2]}" not found')
    path = next((a.split("=", 1)[1] for a in args if a.startswith("jsonpath=")), None)
    if path:
        value = obj
        for part in re.findall(r"\w+", path):
            value = value[int(part)] if part.isdigit() else value.get(part, "")
        sys.stdout.write(str(value))
elif args[0] == "create":
    generic = args[1] == "secret"
    kind, name = ("Secret", args[3]) if generic else ("ConfigMap", args[2])
    data = dict(a.split("=", 1)[1].split("=", 1) for a in args if a.startswith("--from-literal="))
    if generic:
        data = {k: base64.b64encode(v.encode()).decode() for k, v in data.items()}
    print(json.dumps({"kind": kind, "metadata": {"name": name}, "data": data}))
elif args[0] == "apply":
    text = sys.stdin.read()
    if text.startswith("{"):
        obj = json.loads(text)
        store(obj["kind"], obj["metadata"]["name"], obj)
    else:
        assert "${" not in text, "unrendered variable"
        for doc in text.split("\n---\n"):
            kind = re.search(r"^kind: (\w+)", doc, re.M).group(1)
            name = re.search(r"^  name: (\S+)", doc, re.M).group(1)
            host = re.search(r"- host: (\S+)", doc)
            port = re.search(r"nodePort: (\d+)", doc)
            store(kind, name, {
                "metadata": {"name": name},
                "spec": {
                    "rules": [{"host": host.group(1) if host else ""}],
                    "ports": [{"nodePort": port.group(1) if port else ""}],
                },
            })
elif args[0] == "delete":
    state.pop(f"{args[1]}/{args[2]}", None)
    state_path.write_text(json.dumps(state))
elif args[:2] == ["rollout", "status"]:
    if args[2] == "deployment/" + os.environ.get("FAKE_ROLLOUT_FAILS", ""):
        sys.exit("error: timed out waiting for the condition")
'''


class Cluster:
    def __init__(self, tmp_path: Path) -> None:
        self.state_path = tmp_path / "state.json"
        self.log_path = tmp_path / "commands.log"
        self.bin = tmp_path / "bin"
        self.bin.mkdir()
        fake = tmp_path / "fake_kubectl.py"
        fake.write_text(FAKE_KUBECTL)
        kubectl = f'exec "{sys.executable}" "{fake}" "$@"'
        self._command("kubectl", kubectl)
        self._command(
            "k3s", f'if [ "$1" = kubectl ]; then shift; {kubectl}; fi; cat >/dev/null'
        )
        self._command("sudo", 'exec "$@"')
        self._command("systemctl", "exit 0")
        self._command("hostname", "echo 192.0.2.10")
        self._command("docker", 'echo "docker $*" >>"$FAKE_LOG"')

    def _command(self, name: str, body: str) -> None:
        path = self.bin / name
        path.write_text(f"#!/bin/sh\n{body}\n")
        path.chmod(0o755)

    def deploy(self, *args: str, **env: str) -> subprocess.CompletedProcess[str]:
        self.log_path.write_text("")
        return subprocess.run(
            ["bash", str(SCRIPT), *args],
            env={
                "PATH": f"{self.bin}:{os.environ['PATH']}",
                "HOME": str(self.bin),
                "FAKE_STATE": str(self.state_path),
                "FAKE_LOG": str(self.log_path),
                **env,
            },
            capture_output=True,
            text=True,
            timeout=60,
        )

    @property
    def log(self) -> str:
        return self.log_path.read_text()

    @property
    def state(self) -> dict:
        return json.loads(self.state_path.read_text()) if self.state_path.exists() else {}

    def secret(self, key: str) -> str:
        return base64.b64decode(self.state["secret/spending-tracker-secrets"]["data"][key]).decode()

    def config(self, key: str) -> str:
        return self.state["configmap/spending-tracker-config"]["data"][key]


@pytest.fixture
def cluster(tmp_path: Path) -> Cluster:
    return Cluster(tmp_path)


def ok(result: subprocess.CompletedProcess[str]) -> str:
    output = result.stdout + result.stderr
    assert result.returncode == 0, output
    return output


def test_first_install_needs_no_variables_and_hides_generated_secrets(cluster):
    output = ok(cluster.deploy("k3s"))

    assert "docker build" in cluster.log
    for key in ("DATABASE_PASSWORD", "LLM_SETTINGS_ENCRYPTION_KEY"):
        assert len(cluster.secret(key)) == 64
        assert cluster.secret(key) not in output


def test_plain_redeploy_keeps_everything(cluster):
    ok(
        cluster.deploy(
            "k3s",
            DB_PASSWORD="original",
            LLM_SETTINGS_ENCRYPTION_KEY="original-key",
            USD_TWD_EXCHANGE_RATE="31.5",
            LOCAL_REGISTRATION_ENABLED="false",
            INGRESS_ENABLED="1",
            APP_HOST="spending.example.test",
            FRONTEND_NODE_PORT="30099",
        )
    )
    before = cluster.state

    ok(cluster.deploy("k3s"))

    assert cluster.state == before
    assert cluster.secret("DATABASE_PASSWORD") == "original"
    assert cluster.config("USD_TWD_EXCHANGE_RATE") == "31.5"
    assert before["ingress/spending-tracker"]["spec"]["rules"][0]["host"] == "spending.example.test"


def test_redeploy_can_still_change_settings(cluster):
    ok(cluster.deploy("k3s", INGRESS_ENABLED="1", USD_TWD_EXCHANGE_RATE="31.5"))
    ok(cluster.deploy("k3s", INGRESS_ENABLED="0", USD_TWD_EXCHANGE_RATE="33"))

    assert "ingress/spending-tracker" not in cluster.state
    assert cluster.config("USD_TWD_EXCHANGE_RATE") == "33"


def test_redeploy_restarts_both_apps(cluster):
    ok(cluster.deploy("k3s"))
    ok(cluster.deploy("k3s"))

    assert "rollout restart deployment/backend" in cluster.log
    assert "rollout restart deployment/frontend" in cluster.log


def test_existing_volume_without_secret_stops_before_any_change(cluster):
    state = {"persistentvolumeclaim/postgres-data": {"metadata": {"name": "postgres-data"}}}
    cluster.state_path.write_text(json.dumps(state))

    result = cluster.deploy("k3s")

    assert result.returncode != 0
    assert "Set DB_PASSWORD" in result.stderr
    assert cluster.state == state
    assert "docker build" not in cluster.log


def test_unreadable_cluster_is_not_treated_as_a_first_install(cluster):
    result = cluster.deploy("k3s", FAKE_GET_FAILS="1")

    assert result.returncode != 0
    assert "nothing was changed" in result.stderr
    assert "apply" not in cluster.log
    assert "docker build" not in cluster.log


def test_registry_images_skip_the_build(cluster):
    ok(cluster.deploy("k3s", BACKEND_IMAGE="r.test/b:1", FRONTEND_IMAGE="r.test/f:1"))
    assert "docker" not in cluster.log


def test_failed_rollout_shows_triage_and_fails(cluster):
    result = cluster.deploy("k3s", FAKE_ROLLOUT_FAILS="backend")

    assert result.returncode != 0
    assert "Rollout of backend failed" in result.stderr
    assert "=== Pods ===" in result.stderr


def test_previous_command_still_works(cluster):
    ok(cluster.deploy(LOCAL_DEPLOY="1", KUBECTL="kubectl"))
    assert "docker build" in cluster.log


def test_unknown_mode_is_rejected(cluster):
    result = cluster.deploy("k3d")
    assert result.returncode != 0
    assert "Unknown mode" in result.stderr
