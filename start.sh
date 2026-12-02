#!/usr/bin/env bash
# Start TestLab on Linux or macOS: checks Node 24+, installs dependencies, builds and starts.
#   ./start.sh          build and run at http://localhost:3000 (PORT in .env or the environment changes it)
#   ./start.sh --dev    run with auto-reload (tsx watch) instead
#   ./start.sh --seed   wipe and reseed the database, then start
set -euo pipefail
cd "$(dirname "$0")"

dev=0
seed=0
for arg in "$@"; do
  case "$arg" in
    --dev) dev=1 ;;
    --seed) seed=1 ;;
    -h | --help)
      sed -n '2,5p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unknown option: $arg (try --help)" >&2
      exit 1
      ;;
  esac
done

# Node installed with nvm is not on the PATH of a non-interactive shell.
if ! command -v node >/dev/null 2>&1 && [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 24 or newer is required: https://nodejs.org (or use Docker: docker compose up)" >&2
  exit 1
fi
major="$(node -p 'parseInt(process.versions.node)')"
if [ "$major" -lt 24 ]; then
  echo "Node.js 24 or newer is required; found $(node -v)." >&2
  exit 1
fi

if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo "Installing dependencies..."
  npm ci
fi

if [ "$seed" -eq 1 ]; then
  npm run seed
fi

if [ "$dev" -eq 1 ]; then
  exec npm run dev
fi

echo "Building..."
npm run build
exec npm start
