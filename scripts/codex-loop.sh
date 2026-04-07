#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-3333}"
PROFILE_DIR="${PROFILE_DIR:-.web-agent/profile}"
ARTIFACTS_ROOT="${ARTIFACTS_ROOT:-.web-agent/artifacts}"

echo "Starting codex-web-agent (headed) on port ${PORT}"
echo "profileDir: ${PROFILE_DIR}"
echo "artifactsRoot: ${ARTIFACTS_ROOT}"
echo
echo "Tip: first login is manual; keep using the same profileDir afterwards."
echo

codex-web-agent start \
  --port "${PORT}" \
  --headless false \
  --profileDir "${PROFILE_DIR}" \
  --artifactsRoot "${ARTIFACTS_ROOT}"

