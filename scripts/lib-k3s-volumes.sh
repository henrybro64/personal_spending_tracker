# Shared k3s helpers for backup and restore. Source this file; do not run it.
# Callers must set kubectl_cmd, NS, and replicas before using these functions.

FILES_POD="${FILES_POD:-spending-tracker-volume-helper}"
FILES_CONTAINER="files"

k3s() {
  "${kubectl_cmd[@]}" -n "$NS" "$@"
}

backend_replicas() {
  local value
  value="$(k3s get deployment backend -o 'jsonpath={.spec.replicas}')"
  if [[ "$value" =~ ^[1-9][0-9]*$ ]]; then
    printf '%s' "$value"
  else
    printf '1'
  fi
}

# Not "kubectl wait --for=delete": it can fail when no pod is left to wait for.
wait_for_backend_to_stop() {
  local pods deadline=$((SECONDS + 120))
  while true; do
    pods="$(k3s get pods -l app.kubernetes.io/name=backend -o name)"
    if [[ -z "$pods" ]]; then
      return
    fi
    if ((SECONDS >= deadline)); then
      echo "The backend did not stop within 120 seconds; nothing was changed." >&2
      exit 1
    fi
    sleep 2
  done
}

stop_backend() {
  echo "Stopping the backend"
  k3s scale deployment/backend --replicas=0
  wait_for_backend_to_stop
}

start_backend() {
  k3s scale deployment/backend --replicas="$replicas"
}

delete_files_pod() {
  k3s delete pod "$FILES_POD" --ignore-not-found --wait=true >/dev/null || true
}

# The backend is stopped, so the ReadWriteOnce upload and batch volumes are
# mounted through a short-lived helper that uses the same image (tar, Python).
start_files_pod() {
  local image pull_policy
  image="$(k3s get deployment backend -o 'jsonpath={.spec.template.spec.containers[?(@.name=="backend")].image}')"
  pull_policy="$(k3s get deployment backend -o 'jsonpath={.spec.template.spec.containers[?(@.name=="backend")].imagePullPolicy}')"
  upload_dir="$(k3s get configmap spending-tracker-config -o 'jsonpath={.data.UPLOAD_DIR}')"
  if [[ -z "$image" ]]; then
    echo "Could not read the backend image." >&2
    exit 1
  fi
  pull_policy="${pull_policy:-IfNotPresent}"
  upload_dir="${upload_dir:-/app/uploads}"

  delete_files_pod
  echo "Mounting upload and batch volumes"
  k3s apply -f - <<EOF
apiVersion: v1
kind: Pod
metadata:
  name: ${FILES_POD}
  labels:
    app.kubernetes.io/name: ${FILES_POD}
    app.kubernetes.io/part-of: personal-spending-tracker
spec:
  restartPolicy: Never
  containers:
    - name: ${FILES_CONTAINER}
      image: "${image}"
      imagePullPolicy: ${pull_policy}
      command: ["python3", "-c", "import time; time.sleep(3600)"]
      volumeMounts:
        - name: uploads-data
          mountPath: "${upload_dir}"
        - name: batch-data
          mountPath: /app/batch
  volumes:
    - name: uploads-data
      persistentVolumeClaim:
        claimName: uploads-data
    - name: batch-data
      persistentVolumeClaim:
        claimName: batch-data
EOF
  if ! k3s wait --for=condition=Ready "pod/${FILES_POD}" --timeout=120s; then
    echo "The volume helper pod did not become ready." >&2
    exit 1
  fi
}
