#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

MODE="${1:-}"
KUBECTL="${KUBECTL:-}"
NAMESPACE="${NAMESPACE:-spending-tracker}"
APP_HOST="${APP_HOST:-}"
APP_ENV="${APP_ENV:-production}"
DATABASE_HOST="${DATABASE_HOST:-postgres}"
DATABASE_NAME="${DATABASE_NAME:-personal_spending_tracker}"
DATABASE_PORT="${DATABASE_PORT:-5432}"
DATABASE_USER="${DATABASE_USER:-spending_tracker}"
UPLOAD_DIR="${UPLOAD_DIR:-/app/uploads}"
BATCH_DATA_DIR="${BATCH_DATA_DIR:-/app/batch/data}"
BATCH_PDF_SOURCE_DIR="${BATCH_PDF_SOURCE_DIR:-/app/batch/pdf}"
BATCH_TEXT_SOURCE_DIR="${BATCH_TEXT_SOURCE_DIR:-/app/batch/text}"
# Settings a redeploy must not reset, as NAME=default: the exchange rate,
# retention and parse limits, Microsoft Entra sign-in (#100) and the sign-in
# security settings. These are not secret and go in the ConfigMap. A variable
# that is not set keeps the value already in the live ConfigMap (see
# resolve_kept_settings), so a redeploy without them cannot change the exchange
# rate, reopen registration, drop Secure cookies or turn Microsoft sign-in off.
# Set one to change it; a sign-in setting may also be set to an empty value.
# The client secret lives only in the
# separate Secret spending-tracker-entra (key ENTRA_CLIENT_SECRET), which this
# script checks but never creates, changes, or prints.
NUMERIC_SETTINGS=(
  USD_TWD_EXCHANGE_RATE
  AUDIT_LOG_RETENTION_DAYS
  STATEMENT_RETENTION_DAYS
  PDF_PARSE_TIMEOUT_SECONDS
)
KEPT_SETTING_DEFAULTS=(
  USD_TWD_EXCHANGE_RATE=32
  AUDIT_LOG_RETENTION_DAYS=365
  STATEMENT_RETENTION_DAYS=0
  PDF_PARSE_TIMEOUT_SECONDS=120
  ENTRA_ENABLED=false
  ENTRA_TENANT_ID=
  ENTRA_CLIENT_ID=
  ENTRA_AUTHORITY=
  ENTRA_REDIRECT_URI=
  ENTRA_POST_LOGOUT_REDIRECT_URI=
  ENTRA_ALLOWED_OBJECT_IDS=
  LOCAL_REGISTRATION_ENABLED=true
  SESSION_COOKIE_SECURE=false
)
BATCH_STORAGE_SIZE="${BATCH_STORAGE_SIZE:-5Gi}"
POSTGRES_IMAGE="${POSTGRES_IMAGE:-postgres:16-alpine}"
POSTGRES_UID="${POSTGRES_UID:-70}"
POSTGRES_STORAGE_CLASS="${POSTGRES_STORAGE_CLASS:-local-path}"
POSTGRES_STORAGE_SIZE="${POSTGRES_STORAGE_SIZE:-8Gi}"
UPLOADS_STORAGE_SIZE="${UPLOADS_STORAGE_SIZE:-5Gi}"
IMAGE_PULL_POLICY="${IMAGE_PULL_POLICY:-IfNotPresent}"
APP_IMAGE_PULL_POLICY="${APP_IMAGE_PULL_POLICY:-$IMAGE_PULL_POLICY}"
ROLLOUT_TIMEOUT="${ROLLOUT_TIMEOUT:-180s}"
# Longer than the Postgres startupProbe window (5 minutes) so a slow start
# (e.g. crash recovery) does not fail the deploy while Postgres is healthy.
POSTGRES_ROLLOUT_TIMEOUT="${POSTGRES_ROLLOUT_TIMEOUT:-330s}"
BUILD_IMAGES="${BUILD_IMAGES:-0}"
LOCAL_DEPLOY="${LOCAL_DEPLOY:-0}"
LOCAL_BACKEND_IMAGE="${LOCAL_BACKEND_IMAGE:-personal-spending-tracker-backend:latest}"
LOCAL_FRONTEND_IMAGE="${LOCAL_FRONTEND_IMAGE:-personal-spending-tracker-frontend:latest}"
K3S_CTR="${K3S_CTR:-sudo k3s ctr}"
BACKEND_IMAGE="${BACKEND_IMAGE:-}"
FRONTEND_IMAGE="${FRONTEND_IMAGE:-}"
IMAGE_PULL_SECRET="${IMAGE_PULL_SECRET:-}"
FRONTEND_NODE_PORT="${FRONTEND_NODE_PORT:-}"
INGRESS_ENABLED="${INGRESS_ENABLED:-}"
ENABLE_K3S_ON_BOOT="${ENABLE_K3S_ON_BOOT:-1}"
KUBECTL_CMD=()
CTR_CMD=()

usage() {
  cat <<'EOF'
Deploy Personal Spending Tracker to a single-node k3s cluster.

Usage:
  ./scripts/deploy-k3s.sh k3s   Build on this node, import into k3s, deploy.
                                First install and every redeploy.
  ./scripts/deploy-k3s.sh       Deploy as set by the variables below.

"k3s" mode uses "sudo k3s kubectl" unless KUBECTL is set. Set both
BACKEND_IMAGE and FRONTEND_IMAGE to skip the build and deploy those images.

On a redeploy, passwords, keys, ingress, node port and the settings marked
(kept) stay as they are in the cluster unless you set them.

Required environment variables without "k3s" or LOCAL_DEPLOY=1:
  BACKEND_IMAGE    Full backend container image reference to deploy
  FRONTEND_IMAGE   Full frontend container image reference to deploy

Optional environment variables:
  DB_PASSWORD=...   (kept) Random on a first install. Changing it here does
                    not change the password inside an existing database.
  LLM_SETTINGS_ENCRYPTION_KEY=...   (kept) Random on a first install
  KUBECTL=kubectl
  NAMESPACE=spending-tracker
  APP_HOST=spending.local   (kept)
  APP_ENV=production
  DATABASE_HOST=postgres
  DATABASE_NAME=personal_spending_tracker
  DATABASE_PORT=5432
  DATABASE_USER=spending_tracker
  UPLOAD_DIR=/app/uploads
  USD_TWD_EXCHANGE_RATE=32   (kept)
  AUDIT_LOG_RETENTION_DAYS=365   (kept)
  STATEMENT_RETENTION_DAYS=0   (kept)
  PDF_PARSE_TIMEOUT_SECONDS=120   (kept)
  Sign-in settings below keep their live ConfigMap value when not set;
  the defaults shown apply only on a first deploy. See docs/entra-auth.md.
  ENTRA_ENABLED=false   Microsoft sign-in
  ENTRA_TENANT_ID= ENTRA_CLIENT_ID= ENTRA_AUTHORITY= ENTRA_REDIRECT_URI=
  ENTRA_POST_LOGOUT_REDIRECT_URI= ENTRA_ALLOWED_OBJECT_IDS=   comma-separated Entra object ids
  LOCAL_REGISTRATION_ENABLED=true   false stops new username/password accounts
  SESSION_COOKIE_SECURE=false   true when the app is served over https
  POSTGRES_IMAGE=postgres:16-alpine
  POSTGRES_UID=70   postgres user in -alpine images; Debian-based postgres:16 uses 999 (must not be 0)
  POSTGRES_STORAGE_CLASS=local-path
  POSTGRES_STORAGE_SIZE=8Gi
  UPLOADS_STORAGE_SIZE=5Gi
  IMAGE_PULL_POLICY=IfNotPresent
  APP_IMAGE_PULL_POLICY=IfNotPresent  Backend/frontend only (LOCAL_DEPLOY sets Never)
  ROLLOUT_TIMEOUT=180s
  POSTGRES_ROLLOUT_TIMEOUT=330s   Longer than the Postgres 5-minute startup probe window
  IMAGE_PULL_SECRET=
  FRONTEND_NODE_PORT=30081   (kept)
  INGRESS_ENABLED=0   (kept) 1 also creates Traefik ingress on port 80; 0 removes it
  ENABLE_K3S_ON_BOOT=1   Run systemctl enable k3s so the cluster starts on reboot
  BUILD_IMAGES=0   Set to 1 to build and push BACKEND_IMAGE/FRONTEND_IMAGE first
  LOCAL_DEPLOY=0   Set to 1 for single-node k3s: build, import into k3s, deploy
  LOCAL_BACKEND_IMAGE=personal-spending-tracker-backend:latest
  LOCAL_FRONTEND_IMAGE=personal-spending-tracker-frontend:latest
  K3S_CTR='sudo k3s ctr'

Examples:
  ./scripts/deploy-k3s.sh k3s

  BACKEND_IMAGE='ghcr.io/acme/personal-spending-tracker-backend:2026-05-17' \
  FRONTEND_IMAGE='ghcr.io/acme/personal-spending-tracker-frontend:2026-05-17' \
  APP_HOST='spending.example.internal' \
  bash scripts/deploy-k3s.sh

  BUILD_IMAGES=1 \
  BACKEND_IMAGE='ghcr.io/acme/personal-spending-tracker-backend:2026-05-17' \
  FRONTEND_IMAGE='ghcr.io/acme/personal-spending-tracker-frontend:2026-05-17' \
  bash scripts/deploy-k3s.sh
EOF
}

case "$MODE" in
  "" | k3s) ;;
  -h | --help) usage; exit 0 ;;
  *)
    echo "Unknown mode: $MODE" >&2
    usage >&2
    exit 1
    ;;
esac

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Missing required command: $1" >&2
    exit 1
  fi
}

require_env() {
  local name="$1"
  if [[ -z "${!name:-}" ]]; then
    echo "Missing required environment variable: $name" >&2
    exit 1
  fi
}

# "k3s" mode: pick the defaults that used to be typed on every deploy.
apply_mode_defaults() {
  if [[ "$MODE" == "k3s" ]]; then
    if [[ -z "$KUBECTL" ]] && command -v k3s >/dev/null 2>&1; then
      # /etc/rancher/k3s/k3s.yaml is readable by root only.
      KUBECTL="sudo k3s kubectl"
      if [[ "$(id -u)" -eq 0 ]]; then
        KUBECTL="k3s kubectl"
      fi
    fi
    if [[ -z "$BACKEND_IMAGE" && -z "$FRONTEND_IMAGE" ]]; then
      LOCAL_DEPLOY=1
    fi
  fi
  KUBECTL="${KUBECTL:-kubectl}"
}

init_kubectl_cmd() {
  read -r -a KUBECTL_CMD <<<"$KUBECTL"
  if [[ "${#KUBECTL_CMD[@]}" -eq 0 ]]; then
    echo "KUBECTL cannot be empty" >&2
    exit 1
  fi

  require_cmd "${KUBECTL_CMD[0]}"
}

decode_base64() {
  if base64 --help 2>&1 | grep -q -- '--decode'; then
    base64 --decode
  else
    base64 -D
  fi
}

# Print one field of a live object, or nothing if the object does not exist.
# Any other failure (no access, API server down) stops the deploy: "cannot
# read" must never be treated as "first install".
live_value() {
  local kind="$1" name="$2" jsonpath="$3"
  if ! "${KUBECTL_CMD[@]}" -n "$NAMESPACE" get "$kind" "$name" --ignore-not-found \
    -o "jsonpath=$jsonpath"; then
    echo "Could not read $kind/$name from the cluster; nothing was changed." >&2
    return 1
  fi
}

random_secret() {
  # Hex only: DB_PASSWORD is placed unescaped in DATABASE_URL.
  od -An -N32 -tx1 /dev/urandom | tr -d ' \n'
}

# Order for both: the variable, then the live Secret, then a random value on a
# first install. Values are never printed.
resolve_secrets() {
  local live_db_password live_llm_key postgres_pvc
  live_db_password="$(live_value secret spending-tracker-secrets '{.data.DATABASE_PASSWORD}')"
  live_db_password="$(printf '%s' "$live_db_password" | decode_base64)"
  live_llm_key="$(live_value secret spending-tracker-secrets '{.data.LLM_SETTINGS_ENCRYPTION_KEY}')"
  live_llm_key="$(printf '%s' "$live_llm_key" | decode_base64)"
  postgres_pvc="$(live_value pvc postgres-data '{.metadata.name}')"

  if [[ -n "${DB_PASSWORD:-}" ]]; then
    if [[ -n "$live_db_password" && "$DB_PASSWORD" != "$live_db_password" ]]; then
      echo "Warning: DB_PASSWORD differs from the live Secret. The existing database keeps its" \
        "old password until you run ALTER USER, so the backend may fail to connect." >&2
    fi
  elif [[ -n "$live_db_password" ]]; then
    DB_PASSWORD="$live_db_password"
    echo "Keeping the live DB_PASSWORD."
  elif [[ -n "$postgres_pvc" ]]; then
    # Postgres reads POSTGRES_PASSWORD only when it creates the database.
    echo "Volume postgres-data exists but its password is not in Secret spending-tracker-secrets." >&2
    echo "Set DB_PASSWORD to the password the database was created with" \
      "(older deploys defaulted to spending-tracker-dev). Nothing was changed." >&2
    exit 1
  else
    DB_PASSWORD="$(random_secret)"
    echo "First install: generated DB_PASSWORD (stored in Secret spending-tracker-secrets)."
  fi

  if [[ -n "${LLM_SETTINGS_ENCRYPTION_KEY:-}" ]]; then
    return
  fi
  if [[ -n "$live_llm_key" ]]; then
    LLM_SETTINGS_ENCRYPTION_KEY="$live_llm_key"
    echo "Keeping the live LLM_SETTINGS_ENCRYPTION_KEY."
    return
  fi
  LLM_SETTINGS_ENCRYPTION_KEY="$(random_secret)"
  echo "Generated LLM_SETTINGS_ENCRYPTION_KEY (stored in Secret spending-tracker-secrets)."
  if [[ -n "$postgres_pvc" ]]; then
    echo "Warning: AI provider keys saved under an earlier encryption key must be entered again." >&2
  fi
}

# Keep how the app is reached. Without this, a redeploy that forgets
# INGRESS_ENABLED=1 deletes the ingress.
resolve_access_settings() {
  local live_ingress live_host live_node_port
  live_ingress="$(live_value ingress spending-tracker '{.metadata.name}')"
  live_host="$(live_value ingress spending-tracker '{.spec.rules[0].host}')"
  live_node_port="$(live_value service frontend '{.spec.ports[0].nodePort}')"

  if [[ -z "$INGRESS_ENABLED" ]]; then
    INGRESS_ENABLED=0
    if [[ -n "$live_ingress" ]]; then
      INGRESS_ENABLED=1
    fi
  fi
  APP_HOST="${APP_HOST:-${live_host:-spending.local}}"
  FRONTEND_NODE_PORT="${FRONTEND_NODE_PORT:-${live_node_port:-30081}}"
  echo "Access: INGRESS_ENABLED=$INGRESS_ENABLED APP_HOST=$APP_HOST FRONTEND_NODE_PORT=$FRONTEND_NODE_PORT"
}

# Fill each unset kept setting from the live ConfigMap, else its default.
# Stops the deploy if the ConfigMap exists but cannot be read, rather than
# falling back to defaults that are less safe than what is running.
resolve_kept_settings() {
  local live_found=0 read_error="" entry name value
  local kept=()
  # An empty number is never valid, so treat it as not set.
  for name in "${NUMERIC_SETTINGS[@]}"; do
    if [[ -z "${!name:-}" ]]; then
      unset "$name"
    fi
  done
  if read_error="$("${KUBECTL_CMD[@]}" -n "$NAMESPACE" get configmap spending-tracker-config \
    -o name 2>&1 >/dev/null)"; then
    live_found=1
  elif [[ "$read_error" != *NotFound* ]]; then
    echo "Could not read ConfigMap spending-tracker-config to keep its settings:" >&2
    echo "$read_error" >&2
    exit 1
  fi

  for entry in "${KEPT_SETTING_DEFAULTS[@]}"; do
    name="${entry%%=*}"
    if [[ -n "${!name+set}" ]]; then
      continue
    fi
    value=""
    if [[ "$live_found" == "1" ]]; then
      value="$("${KUBECTL_CMD[@]}" -n "$NAMESPACE" get configmap spending-tracker-config \
        -o "jsonpath={.data.$name}")"
    fi
    if [[ -n "$value" ]]; then
      kept+=("$name")
    else
      value="${entry#*=}"
    fi
    printf -v "$name" '%s' "$value"
  done

  if [[ "${#kept[@]}" -gt 0 ]]; then
    echo "Keeping live ConfigMap values for: ${kept[*]}"
  fi
  echo "Sign-in settings: ENTRA_ENABLED=$ENTRA_ENABLED" \
    "LOCAL_REGISTRATION_ENABLED=$LOCAL_REGISTRATION_ENABLED" \
    "SESSION_COOKIE_SECURE=$SESSION_COOKIE_SECURE"
}

# Warn (never fail, never print the value) when Microsoft sign-in is turned on
# but cannot work. The backend then logs why it kept Microsoft sign-in off;
# password sign-in is unaffected.
check_entra_secret() {
  if [[ "$ENTRA_ENABLED" != "true" ]]; then
    return
  fi
  local encoded=""
  encoded="$("${KUBECTL_CMD[@]}" -n "$NAMESPACE" get secret spending-tracker-entra \
    -o jsonpath='{.data.ENTRA_CLIENT_SECRET}' 2>/dev/null || true)"
  if [[ -z "$encoded" ]]; then
    echo "Warning: ENTRA_ENABLED=true but Secret spending-tracker-entra has no ENTRA_CLIENT_SECRET;" \
      "Microsoft sign-in stays off. See docs/entra-auth.md." >&2
  fi
  if [[ "$SESSION_COOKIE_SECURE" != "true" ]]; then
    echo "Warning: ENTRA_ENABLED=true without SESSION_COOKIE_SECURE=true; serve the app over https." >&2
  fi
}

init_ctr_cmd() {
  read -r -a CTR_CMD <<<"$K3S_CTR"
  if [[ "${#CTR_CMD[@]}" -eq 0 ]]; then
    echo "K3S_CTR cannot be empty" >&2
    exit 1
  fi

  require_cmd "${CTR_CMD[0]}"
}

K8S_ENVSUBST_VARS='$NAMESPACE $APP_HOST $POSTGRES_IMAGE $POSTGRES_UID $POSTGRES_STORAGE_CLASS $POSTGRES_STORAGE_SIZE $UPLOADS_STORAGE_SIZE $BATCH_STORAGE_SIZE $IMAGE_PULL_POLICY $BACKEND_IMAGE $FRONTEND_IMAGE $APP_IMAGE_PULL_POLICY $FRONTEND_NODE_PORT $UPLOAD_DIR'

apply_k8s_manifest() {
  local manifest_path="$1"
  if [[ ! -f "$manifest_path" ]]; then
    echo "Missing manifest: $manifest_path" >&2
    exit 1
  fi
  envsubst "$K8S_ENVSUBST_VARS" <"$manifest_path" | "${KUBECTL_CMD[@]}" apply -f -
}

systemctl_cmd() {
  if [[ "$(id -u)" -eq 0 ]]; then
    systemctl "$@"
  elif command -v sudo >/dev/null 2>&1; then
    sudo systemctl "$@"
  else
    systemctl "$@"
  fi
}

ensure_k3s_starts_on_boot() {
  if [[ "$ENABLE_K3S_ON_BOOT" != "1" ]]; then
    return
  fi

  if ! command -v systemctl >/dev/null 2>&1; then
    echo "Note: systemctl not found; ensure k3s is configured to start on boot."
    return
  fi

  if ! systemctl_cmd list-unit-files k3s.service >/dev/null 2>&1; then
    echo "Note: k3s.service not found; skip boot enable (is k3s installed?)"
    return
  fi

  if systemctl_cmd is-enabled --quiet k3s 2>/dev/null; then
    echo "k3s is enabled to start on boot."
    return
  fi

  echo "Enabling k3s to start on boot..."
  if systemctl_cmd enable k3s >/dev/null 2>&1; then
    echo "k3s will start automatically when the node reboots."
  else
    echo "Warning: could not enable k3s on boot. Run: sudo systemctl enable k3s" >&2
  fi
}

# Patch right after each manifest is applied, before its rollout is waited on
# or restarted, so the secret never triggers an extra rollout later in the
# deploy. A no-op (no new rollout) once the secret is already set.
apply_image_pull_secret() {
  local deployment="$1"
  if [[ -z "$IMAGE_PULL_SECRET" ]]; then
    return
  fi

  "${KUBECTL_CMD[@]}" -n "$NAMESPACE" patch deployment "$deployment" --type merge -p "$(cat <<EOF
{
  "spec": {
    "template": {
      "spec": {
        "imagePullSecrets": [
          { "name": "$IMAGE_PULL_SECRET" }
        ]
      }
    }
  }
}
EOF
)"
}

library_image_ref() {
  local image_ref="$1"
  if [[ "$image_ref" == */* ]]; then
    printf '%s\n' "$image_ref"
    return
  fi

  printf 'docker.io/library/%s\n' "$image_ref"
}

import_image_to_k3s() {
  local image_ref="$1"
  local library_ref
  library_ref="$(library_image_ref "$image_ref")"

  echo "Importing $library_ref into k3s"
  docker tag "$image_ref" "$library_ref"
  docker save "$library_ref" | "${CTR_CMD[@]}" images import -
}

build_and_import_local_images() {
  require_cmd docker
  init_ctr_cmd

  BACKEND_IMAGE="$LOCAL_BACKEND_IMAGE"
  FRONTEND_IMAGE="$LOCAL_FRONTEND_IMAGE"
  APP_IMAGE_PULL_POLICY="Never"

  local docker_build_args=()
  if [[ "${BUILD_NO_CACHE:-0}" == "1" ]]; then
    docker_build_args+=(--no-cache)
  fi

  echo "Building backend image: $BACKEND_IMAGE"
  docker build "${docker_build_args[@]}" -f "$ROOT_DIR/backend/Dockerfile" -t "$BACKEND_IMAGE" "$ROOT_DIR"

  echo "Building frontend image: $FRONTEND_IMAGE"
  docker build \
    "${docker_build_args[@]}" \
    -f "$ROOT_DIR/frontend/Dockerfile" \
    --build-arg API_PROXY_TARGET=http://backend:8000 \
    -t "$FRONTEND_IMAGE" \
    "$ROOT_DIR"

  import_image_to_k3s "$BACKEND_IMAGE"
  import_image_to_k3s "$FRONTEND_IMAGE"

  list_imported_images
}

list_imported_images() {
  # Use k3s-bundled crictl; standalone crictl often lacks CRI_CONFIG_FILE and prints:
  # FATA load config file: stat .../crictl.yaml: no such file or directory
  if command -v k3s >/dev/null 2>&1; then
    local crictl_cmd=(k3s crictl)
    if [[ "$(id -u)" -ne 0 ]]; then
      crictl_cmd=(sudo k3s crictl)
    fi
    if "${crictl_cmd[@]}" images >/dev/null 2>&1; then
      echo "Imported images:"
      "${crictl_cmd[@]}" images | grep personal-spending-tracker || true
    fi
  fi
}

wait_for_rollout() {
  local deployment="$1" timeout="$2"
  if "${KUBECTL_CMD[@]}" -n "$NAMESPACE" rollout status "deployment/$deployment" --timeout="$timeout"; then
    return
  fi
  echo "Rollout of $deployment failed. Current state:" >&2
  KUBECTL="$KUBECTL" NAMESPACE="$NAMESPACE" bash "$ROOT_DIR/scripts/triage-k3s-pods.sh" >&2 || true
  echo "Your data volumes were not touched. Do not delete PVCs or the namespace to fix this." >&2
  exit 1
}

# 0 (root) would bring back the gosu startup path that hung in issue #101.
if [[ ! "$POSTGRES_UID" =~ ^[1-9][0-9]*$ ]]; then
  echo "POSTGRES_UID must be a positive integer (70 for -alpine images, 999 for Debian), got: '$POSTGRES_UID'" >&2
  exit 1
fi

apply_mode_defaults
init_kubectl_cmd
require_cmd envsubst

# Read the live cluster before the slow image build and before any change.
resolve_secrets
resolve_kept_settings
resolve_access_settings
ensure_k3s_starts_on_boot

if [[ "$LOCAL_DEPLOY" == "1" ]]; then
  build_and_import_local_images
elif [[ "$BUILD_IMAGES" == "1" ]]; then
  require_env BACKEND_IMAGE
  require_env FRONTEND_IMAGE
  require_cmd docker

  echo "Building backend image: $BACKEND_IMAGE"
  docker build -f "$ROOT_DIR/backend/Dockerfile" -t "$BACKEND_IMAGE" "$ROOT_DIR"
  docker push "$BACKEND_IMAGE"

  echo "Building frontend image: $FRONTEND_IMAGE"
  docker build \
    -f "$ROOT_DIR/frontend/Dockerfile" \
    --build-arg API_PROXY_TARGET=http://backend:8000 \
    -t "$FRONTEND_IMAGE" \
    "$ROOT_DIR"
  docker push "$FRONTEND_IMAGE"
else
  require_env BACKEND_IMAGE
  require_env FRONTEND_IMAGE
fi

export NAMESPACE APP_HOST POSTGRES_IMAGE POSTGRES_UID POSTGRES_STORAGE_CLASS POSTGRES_STORAGE_SIZE
export UPLOADS_STORAGE_SIZE BATCH_STORAGE_SIZE IMAGE_PULL_POLICY UPLOAD_DIR
export BACKEND_IMAGE FRONTEND_IMAGE APP_IMAGE_PULL_POLICY FRONTEND_NODE_PORT

echo "Applying namespace: $NAMESPACE"
apply_k8s_manifest "$ROOT_DIR/k8s/00-namespace.yaml"

echo "Applying config map"
"${KUBECTL_CMD[@]}" -n "$NAMESPACE" create configmap spending-tracker-config \
  --from-literal=APP_ENV="$APP_ENV" \
  --from-literal=DATABASE_HOST="$DATABASE_HOST" \
  --from-literal=DATABASE_NAME="$DATABASE_NAME" \
  --from-literal=DATABASE_PORT="$DATABASE_PORT" \
  --from-literal=DATABASE_USER="$DATABASE_USER" \
  --from-literal=UPLOAD_DIR="$UPLOAD_DIR" \
  --from-literal=BATCH_DATA_DIR="$BATCH_DATA_DIR" \
  --from-literal=BATCH_PDF_SOURCE_DIR="$BATCH_PDF_SOURCE_DIR" \
  --from-literal=BATCH_TEXT_SOURCE_DIR="$BATCH_TEXT_SOURCE_DIR" \
  --from-literal=USD_TWD_EXCHANGE_RATE="$USD_TWD_EXCHANGE_RATE" \
  --from-literal=AUDIT_LOG_RETENTION_DAYS="$AUDIT_LOG_RETENTION_DAYS" \
  --from-literal=STATEMENT_RETENTION_DAYS="$STATEMENT_RETENTION_DAYS" \
  --from-literal=PDF_PARSE_TIMEOUT_SECONDS="$PDF_PARSE_TIMEOUT_SECONDS" \
  --from-literal=ENTRA_ENABLED="$ENTRA_ENABLED" \
  --from-literal=ENTRA_TENANT_ID="$ENTRA_TENANT_ID" \
  --from-literal=ENTRA_CLIENT_ID="$ENTRA_CLIENT_ID" \
  --from-literal=ENTRA_AUTHORITY="$ENTRA_AUTHORITY" \
  --from-literal=ENTRA_REDIRECT_URI="$ENTRA_REDIRECT_URI" \
  --from-literal=ENTRA_POST_LOGOUT_REDIRECT_URI="$ENTRA_POST_LOGOUT_REDIRECT_URI" \
  --from-literal=ENTRA_ALLOWED_OBJECT_IDS="$ENTRA_ALLOWED_OBJECT_IDS" \
  --from-literal=LOCAL_REGISTRATION_ENABLED="$LOCAL_REGISTRATION_ENABLED" \
  --from-literal=SESSION_COOKIE_SECURE="$SESSION_COOKIE_SECURE" \
  --dry-run=client -o yaml | "${KUBECTL_CMD[@]}" apply -f -

check_entra_secret

echo "Applying secrets"
"${KUBECTL_CMD[@]}" -n "$NAMESPACE" create secret generic spending-tracker-secrets \
  --from-literal=DATABASE_PASSWORD="$DB_PASSWORD" \
  --from-literal=LLM_SETTINGS_ENCRYPTION_KEY="$LLM_SETTINGS_ENCRYPTION_KEY" \
  --dry-run=client -o yaml | "${KUBECTL_CMD[@]}" apply -f -

echo "Applying uploads PVC"
apply_k8s_manifest "$ROOT_DIR/k8s/60-uploads-pvc.yaml"

echo "Applying batch-import PVC"
apply_k8s_manifest "$ROOT_DIR/k8s/61-batch-pvc.yaml"

echo "Applying PostgreSQL resources"
apply_k8s_manifest "$ROOT_DIR/k8s/20-postgres.yaml"
apply_image_pull_secret postgres
echo "Waiting for Postgres before starting backend (avoids DB connection crash)"
wait_for_rollout postgres "$POSTGRES_ROLLOUT_TIMEOUT"

echo "Applying backend resources"
apply_k8s_manifest "$ROOT_DIR/k8s/30-backend.yaml"
apply_image_pull_secret backend
echo "Restarting backend to pick up image and probe changes"
"${KUBECTL_CMD[@]}" -n "$NAMESPACE" rollout restart deployment/backend

echo "Applying frontend resources"
apply_k8s_manifest "$ROOT_DIR/k8s/40-frontend.yaml"
apply_image_pull_secret frontend
# A rebuilt image keeps the same :latest tag, so apply alone sees no change and
# would leave the old frontend running.
echo "Restarting frontend to pick up image changes"
"${KUBECTL_CMD[@]}" -n "$NAMESPACE" rollout restart deployment/frontend

if [[ "$INGRESS_ENABLED" == "1" ]]; then
  echo "Applying ingress"
  apply_k8s_manifest "$ROOT_DIR/k8s/50-ingress.yaml"
else
  echo "Skipping ingress (NodePort access only)"
  "${KUBECTL_CMD[@]}" -n "$NAMESPACE" delete ingress spending-tracker --ignore-not-found
  "${KUBECTL_CMD[@]}" -n "$NAMESPACE" delete middleware strip-api-prefix --ignore-not-found
fi

echo "Waiting for rollouts"
wait_for_rollout postgres "$POSTGRES_ROLLOUT_TIMEOUT"
wait_for_rollout backend "$ROLLOUT_TIMEOUT"
wait_for_rollout frontend "$ROLLOUT_TIMEOUT"

echo
echo "Deployment complete."
echo "Data: Postgres/uploads/batch PVCs are preserved across redeploys (kubectl apply only)."
echo "      Do not delete namespace or PVCs unless you intend to wipe data."
echo "Boot: With k3s enabled on boot, postgres/backend/frontend pods restart automatically after a node reboot."
echo "Namespace: $NAMESPACE"
if [[ "$INGRESS_ENABLED" == "1" ]]; then
  echo "Ingress: http://$APP_HOST"
fi
NODE_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
if [[ -n "$NODE_IP" ]]; then
  echo "NodePort: http://$NODE_IP:$FRONTEND_NODE_PORT"
  echo "Health: curl http://$NODE_IP:$FRONTEND_NODE_PORT/api/health"
else
  echo "NodePort: http://<node-ip>:$FRONTEND_NODE_PORT"
fi
echo
echo "Useful checks:"
echo "  $KUBECTL -n $NAMESPACE get deployments,pods,services,ingress,pvc"
echo "  $KUBECTL -n $NAMESPACE logs deployment/backend"
echo "  $KUBECTL -n $NAMESPACE logs deployment/frontend"
echo "  curl http://$APP_HOST/api/health"
