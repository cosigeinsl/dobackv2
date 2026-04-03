#!/usr/bin/env bash
# =============================================================================
# DobackSoft V3: Golden Baseline Reset — Orchestrator
# =============================================================================
# Usage: ./scripts/database-reset/run-reset.sh [--skip-backup] [--dry-run]
#
# Requires: psql, pg_dump, redis-cli
# =============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

SKIP_BACKUP=false
DRY_RUN=false

for arg in "$@"; do
  case $arg in
    --skip-backup) SKIP_BACKUP=true ;;
    --dry-run) DRY_RUN=true ;;
    *) echo -e "${RED}Unknown arg: $arg${NC}"; exit 1 ;;
  esac
done

# ─────────────────────────────────────────────────────────────────────────────
# Load DATABASE_URL from config.env
# ─────────────────────────────────────────────────────────────────────────────
CONFIG_ENV="$PROJECT_ROOT/.env"
if [ -f "$CONFIG_ENV" ]; then
  # shellcheck disable=SC1090
  set -a; source "$CONFIG_ENV"; set +a
fi

if [ -z "${DATABASE_URL:-}" ]; then
  echo -e "${RED}ERROR: DATABASE_URL not set. Check backend/config.env${NC}"
  exit 1
fi

echo -e "${CYAN}========================================${NC}"
echo -e "${CYAN}  DobackSoft V3 — Golden Baseline Reset ${NC}"
echo -e "${CYAN}========================================${NC}"
echo ""
echo -e "Database: ${YELLOW}$(echo "$DATABASE_URL" | sed 's/:[^:@]*@/@/' )${NC}"
echo -e "Mode:     ${DRY_RUN && echo "${YELLOW}DRY RUN${NC}" || echo "${RED}LIVE${NC}"}"
echo ""

# ─────────────────────────────────────────────────────────────────────────────
# STEP 1: Pre-flight counts
# ─────────────────────────────────────────────────────────────────────────────
echo -e "${CYAN}[1/6] Capturing pre-flight counts...${NC}"
PRE_FLIGHT_FILE="/tmp/dobacksoft-preflight-$(date +%Y%m%d-%H%M%S).txt"
psql "$DATABASE_URL" -f "$SCRIPT_DIR/pre-flight-counts.sql" > "$PRE_FLIGHT_FILE" 2>&1
echo -e "${GREEN}  Saved to: $PRE_FLIGHT_FILE${NC}"

# ─────────────────────────────────────────────────────────────────────────────
# STEP 2: Backup
# ─────────────────────────────────────────────────────────────────────────────
if [ "$SKIP_BACKUP" = true ]; then
  echo -e "${YELLOW}[2/6] Skipping backup (--skip-backup)${NC}"
else
  BACKUP_DIR="$PROJECT_ROOT/backups"
  mkdir -p "$BACKUP_DIR"
  BACKUP_FILE="$BACKUP_DIR/backup-pre-reset-$(date +%Y%m%d-%H%M%S).dump"
  echo -e "${CYAN}[2/6] Creating backup... (this may take several minutes for 25GB)${NC}"
  if [ "$DRY_RUN" = false ]; then
    pg_dump -Fc -Z3 -f "$BACKUP_FILE" "$DATABASE_URL"
    echo -e "${GREEN}  Backup: $BACKUP_FILE ($(du -sh "$BACKUP_FILE" | cut -f1))${NC}"
  else
    echo -e "${YELLOW}  DRY RUN: would create $BACKUP_FILE${NC}"
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
# STEP 3: Confirm
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo -e "${RED}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${RED}║  WARNING: This will DELETE all operational data (sessions,  ║${NC}"
echo -e "${RED}║  GPS, stability, KPIs, events, reports, logs).             ║${NC}"
echo -e "${RED}║  Config, users, vehicles, and geofences are PRESERVED.     ║${NC}"
echo -e "${RED}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""

if [ "$DRY_RUN" = false ]; then
  read -p "Type 'RESET' to confirm: " CONFIRM
  if [ "$CONFIRM" != "RESET" ]; then
    echo -e "${YELLOW}Aborted.${NC}"
    exit 0
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
# STEP 4: Flush Redis
# ─────────────────────────────────────────────────────────────────────────────
echo -e "${CYAN}[3/6] Flushing Redis...${NC}"
if [ "$DRY_RUN" = false ]; then
  # Try docker exec first (Redis typically runs in Docker for this project)
  REDIS_CONTAINER="${REDIS_CONTAINER:-dobacksoft-redis-dev}"
  if docker exec "$REDIS_CONTAINER" redis-cli ping > /dev/null 2>&1; then
    docker exec "$REDIS_CONTAINER" redis-cli FLUSHALL
    echo -e "${GREEN}  Redis flushed (via docker: $REDIS_CONTAINER)${NC}"
  elif command -v redis-cli > /dev/null 2>&1; then
    REDIS_URL="${REDIS_URL:-redis://localhost:6379}"
    REDIS_HOST=$(echo "$REDIS_URL" | sed -E 's|redis://([^:]+).*|\1|')
    REDIS_PORT=$(echo "$REDIS_URL" | sed -E 's|redis://[^:]+:?([0-9]*).*|\1|')
    REDIS_PORT="${REDIS_PORT:-6379}"
    redis-cli -h "$REDIS_HOST" -p "$REDIS_PORT" FLUSHALL
    echo -e "${GREEN}  Redis flushed (via redis-cli)${NC}"
  else
    echo -e "${YELLOW}  Redis not reachable — flush manually: docker exec $REDIS_CONTAINER redis-cli FLUSHALL${NC}"
  fi
else
  echo -e "${YELLOW}  DRY RUN: would flush Redis${NC}"
fi

# ─────────────────────────────────────────────────────────────────────────────
# STEP 5: Execute reset SQL
# ─────────────────────────────────────────────────────────────────────────────
echo -e "${CYAN}[4/6] Executing golden baseline reset...${NC}"
if [ "$DRY_RUN" = false ]; then
  psql "$DATABASE_URL" -f "$SCRIPT_DIR/golden-baseline-reset.sql"
  echo -e "${GREEN}  Reset complete${NC}"
else
  echo -e "${YELLOW}  DRY RUN: would execute golden-baseline-reset.sql${NC}"
fi

# ─────────────────────────────────────────────────────────────────────────────
# STEP 6: Validate
# ─────────────────────────────────────────────────────────────────────────────
echo -e "${CYAN}[5/6] Running post-reset validation...${NC}"
POST_VALIDATE_FILE="/tmp/dobacksoft-postreset-$(date +%Y%m%d-%H%M%S).txt"
if [ "$DRY_RUN" = false ]; then
  psql "$DATABASE_URL" -f "$SCRIPT_DIR/post-reset-validate.sql" | tee "$POST_VALIDATE_FILE"
  echo -e "${GREEN}  Validation saved to: $POST_VALIDATE_FILE${NC}"
else
  echo -e "${YELLOW}  DRY RUN: would run post-reset-validate.sql${NC}"
fi

# ─────────────────────────────────────────────────────────────────────────────
# Summary
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}[6/6] Summary${NC}"
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Golden Baseline Reset: COMPLETE${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Next steps:"
echo "  1. Start backend:  cd backend && npm run dev"
echo "  2. Health check:   curl http://localhost:9998/api/health"
echo "  3. Re-ingest:      Upload raw files to trigger pipeline"
echo ""
echo "Pre-flight counts:   $PRE_FLIGHT_FILE"
if [ "$DRY_RUN" = false ]; then
  echo "Post-reset validate: $POST_VALIDATE_FILE"
fi
