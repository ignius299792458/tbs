#!/usr/bin/env bash
set -euo pipefail

# Resolve project root even if invoked from another directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# ------------------------------------------------------------------------------
# 0. Prerequisite checks (exit immediately if anything required is missing)
# ------------------------------------------------------------------------------
check_installed() {
  local cmd="$1"
  local label="${2:-$1}"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: $label is not installed. Terminating." >&2
    exit 1
  fi
}

check_installed node "Node.js"
check_installed npm "npm"
check_installed npx "npx"
check_installed docker "Docker"

if ! docker compose version >/dev/null 2>&1; then
  echo "ERROR: Docker Compose is not installed. Terminating." >&2
  exit 1
fi

if ! docker info >/dev/null 2>&1; then
  echo "ERROR: Docker is installed, but the Docker daemon is not running. Start Docker and try again." >&2
  exit 1
fi

if [[ ! -d "$ROOT_DIR/tbs-api" ]]; then
  echo "ERROR: Directory tbs-api/ not found at $ROOT_DIR. Terminating." >&2
  exit 1
fi

if [[ ! -d "$ROOT_DIR/tbs-client" ]]; then
  echo "ERROR: Directory tbs-client/ not found at $ROOT_DIR. Terminating." >&2
  exit 1
fi

# Locate docker-compose.yml (checks project root and tbs-api/)
COMPOSE_DIR=""
for dir in "$ROOT_DIR" "$ROOT_DIR/tbs-api"; do
  for file in docker-compose.yml docker-compose.yaml compose.yml compose.yaml; do
    if [[ -f "$dir/$file" ]]; then
      COMPOSE_DIR="$dir"
      break 2
    fi
  done
done

if [[ -z "$COMPOSE_DIR" ]]; then
  echo "ERROR: docker-compose.yml not found in project root or tbs-api/. Terminating." >&2
  exit 1
fi

# ------------------------------------------------------------------------------
# 1. Install dependencies in both projects
# ------------------------------------------------------------------------------
echo "==> Installing dependencies in tbs-api..."
(cd "$ROOT_DIR/tbs-api" && npm install)

echo "==> Installing dependencies in tbs-client..."
(cd "$ROOT_DIR/tbs-client" && npm install)

# ------------------------------------------------------------------------------
# 2. Start PostgreSQL via Docker Compose
# ------------------------------------------------------------------------------
echo "==> Starting PostgreSQL in $COMPOSE_DIR..."
(cd "$COMPOSE_DIR" && docker compose up -d)

# ------------------------------------------------------------------------------
# 3. Create .env and .env.local from example files (if not already present)
# ------------------------------------------------------------------------------
if [[ ! -f "$ROOT_DIR/tbs-api/.env" ]]; then
  if [[ ! -f "$ROOT_DIR/tbs-api/.env.example" ]]; then
    echo "ERROR: tbs-api/.env.example not found. Terminating." >&2
    exit 1
  fi
  cp "$ROOT_DIR/tbs-api/.env.example" "$ROOT_DIR/tbs-api/.env"
  echo "==> Created tbs-api/.env from .env.example"
else
  echo "==> tbs-api/.env already exists (skipping copy)."
fi

if [[ ! -f "$ROOT_DIR/tbs-client/.env.local" ]]; then
  if [[ ! -f "$ROOT_DIR/tbs-client/.env.local.example" ]]; then
    echo "ERROR: tbs-client/.env.local.example not found. Terminating." >&2
    exit 1
  fi
  cp "$ROOT_DIR/tbs-client/.env.local.example" "$ROOT_DIR/tbs-client/.env.local"
  echo "==> Created tbs-client/.env.local from .env.local.example"
else
  echo "==> tbs-client/.env.local already exists (skipping copy)."
fi

# ------------------------------------------------------------------------------
# 4. Wait for PostgreSQL to accept connections, then run Prisma setup
# ------------------------------------------------------------------------------
echo "==> Waiting for PostgreSQL to be ready..."
DB_READY=0
for _ in $(seq 1 30); do
  if node -e '
    const fs = require("fs");
    const net = require("net");
    let host = "127.0.0.1";
    let port = 5432;
    try {
      const env = fs.readFileSync(process.argv[1], "utf8");
      const line = env.split(/\r?\n/).find((l) => /^\s*DATABASE_URL\s*=/.test(l));
      if (line) {
        const raw = line.replace(/^\s*DATABASE_URL\s*=\s*/, "").trim().replace(/^["\x27]|["\x27]$/g, "");
        const u = new URL(raw);
        if (u.hostname) host = u.hostname;
        if (u.port) port = Number(u.port);
      }
    } catch {}
    const socket = net.createConnection({ host, port });
    socket.setTimeout(1000);
    socket.on("connect", () => { socket.destroy(); process.exit(0); });
    socket.on("error", () => { socket.destroy(); process.exit(1); });
    socket.on("timeout", () => { socket.destroy(); process.exit(1); });
  ' "$ROOT_DIR/tbs-api/.env"; then
    DB_READY=1
    break
  fi
  sleep 1
done

if [[ "$DB_READY" -ne 1 ]]; then
  echo "ERROR: PostgreSQL did not become reachable within 30s. Terminating." >&2
  exit 1
fi

echo "==> Running Prisma generate, migrate, and seed..."
(
  cd "$ROOT_DIR/tbs-api"
  npx prisma generate
  npx prisma migrate deploy
  npm run db:seed
)

# ------------------------------------------------------------------------------
# 5. Start API (:3333) and Client (:3000) with clean Ctrl+C shutdown
# ------------------------------------------------------------------------------
API_PID=""
CLIENT_PID=""

cleanup() {
  trap - EXIT INT TERM
  echo ""
  echo "==> Shutting down tbs-api and tbs-client..."
  if [[ -n "$API_PID" ]]; then
    pkill -TERM -P "$API_PID" 2>/dev/null || true
    kill -TERM "$API_PID" 2>/dev/null || true
  fi
  if [[ -n "$CLIENT_PID" ]]; then
    pkill -TERM -P "$CLIENT_PID" 2>/dev/null || true
    kill -TERM "$CLIENT_PID" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "==> Starting tbs-api (http://localhost:3333)..."
(cd "$ROOT_DIR/tbs-api" && exec npm run dev) &
API_PID=$!

echo "==> Starting tbs-client (http://localhost:3000)..."
(cd "$ROOT_DIR/tbs-client" && exec npm run dev) &
CLIENT_PID=$!

echo ""
echo "=================================================================="
echo "System booting!"
echo "Open http://localhost:3000 in your browser."
echo "A green '🟢 API Online' dot at the top-right confirms the API is OK"
echo "and PostgreSQL is connected successfully."
echo "Press Ctrl+C to stop both services."
echo "=================================================================="
echo ""

wait "$API_PID" "$CLIENT_PID"