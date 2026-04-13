#!/bin/bash

# ONE-COMMAND SETUP: Pull and apply my gentle-ai profiles to your repo
# Usage: curl -fsSL https://github.com/your-company/dobackv2/raw/main/setup-gentle-ai.sh | bash

set -euo pipefail

echo "🚀 Setting up gentle-ai team profiles..."

# Detect OS
if [[ "$OSTYPE" == "darwin"* ]]; then
    OS="macOS"
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    OS="Linux"
else
    echo "❌ Unsupported OS: $OSTYPE"
    exit 1
fi

echo "📱 Detected OS: $OS"

# Check prerequisites
if ! command -v git >/dev/null 2>&1; then
    echo "❌ Git is required. Install it first:"
    if [[ "$OS" == "macOS" ]]; then
        echo "  brew install git"
    else
        echo "  apt install git || sudo apt install git"
    fi
    exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
    echo "❌ curl is required. Install it first:"
    if [[ "$OS" == "macOS" ]]; then
        echo "  brew install curl"
    else
        echo "  apt install curl || sudo apt install curl"
    fi
    exit 1
fi

# Install gentle-ai if not present
if ! command -v gentle-ai >/dev/null 2>&1; then
    echo "📦 Installing gentle-ai..."
    if command -v brew >/dev/null 2>&1; then
        brew tap Gentleman-Programming/homebrew-tap
        brew install gentle-ai
    else
        echo "❌ Homebrew not found. Please install Homebrew first:"
        echo "  /bin/bash -c \"\$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\""
        exit 1
    fi
fi

echo "✅ gentle-ai found or installed"

# Clone the config repo into temp directory
CONFIG_URL="https://github.com/your-company/dobackv2"
TEMP_DIR=$(mktemp -d)

echo "📥 Pulling configs from $CONFIG_URL..."

git clone --depth 1 "$CONFIG_URL" "$TEMP_DIR" >/dev/null 2>&1 || {
    echo "❌ Failed to clone repo. Check URL and network."
    rm -rf "$TEMP_DIR"
    exit 1
}

cd "$TEMP_DIR"

# Apply the cheap profile and phase overrides
echo "⚙️  Applying team profiles..."
gentle-ai sync --profile cheap:openrouter/qwen/qwen3-30b-a3b:free
gentle-ai sync --profile-phase cheap:sdd-design:anthropic/claude-sonnet-4-20250514

echo "✅ Profiles applied successfully!"

# Cleanup
cd ..
rm -rf "$TEMP_DIR"

echo "🎉 Done! Your agent is now configured with the team's profiles."
echo "💡 In OpenCode, press Tab to switch between orchestrators."
echo "💡 Use 'engram tui' to browse shared project memories."