#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$(dirname "${BASH_SOURCE[0]}")"

echo "🚀 Setting up InsForge labs mirror buckets..."

# Create buckets if they don't exist
npx @insforge/cli storage create-bucket labs-artifacts || true
npx @insforge/cli storage create-bucket labs-datasets || true
npx @insforge/cli storage create-bucket labs-reports || true

echo "✅ Buckets ready: labs-artifacts, labs-datasets, labs-reports"

# Show bucket list for verification
echo ""
echo "📋 Current storage buckets:"
npx @insforge/cli storage buckets