#!/usr/bin/env bash
# Gentleman.Dots — instalador oficial (Gentleman-Programming)
# Descarga el binario correcto para tu SO/arquitectura y ejecuta ./gentleman.dots
# (TUI interactiva: Neovim/shell/dots; tras instalar, Gentleman "responde" en tu terminal).
#
# Uso desde la raíz del repo:
#   chmod +x scripts/setup/install-gentleman-dots.sh
#   ./scripts/setup/install-gentleman-dots.sh
#
# Manual (misma lógica que este script):
#   macOS Apple Silicon:  gentleman-installer-darwin-arm64
#   macOS Intel:          gentleman-installer-darwin-amd64
#   Linux x86_64:         gentleman-installer-linux-amd64
#   Linux ARM64:          gentleman-installer-linux-arm64
#   https://github.com/Gentleman-Programming/Gentleman.Dots/releases/latest
#
set -euo pipefail

BASE="https://github.com/Gentleman-Programming/Gentleman.Dots/releases/latest/download"
ARTIFACT=""

case "$(uname -s)" in
  Darwin)
    case "$(uname -m)" in
      arm64)  ARTIFACT="gentleman-installer-darwin-arm64" ;;
      x86_64) ARTIFACT="gentleman-installer-darwin-amd64" ;;
      *)      echo "macOS: arquitectura no soportada: $(uname -m)" >&2; exit 1 ;;
    esac
    ;;
  Linux)
    case "$(uname -m)" in
      x86_64|amd64)   ARTIFACT="gentleman-installer-linux-amd64" ;;
      aarch64|arm64)  ARTIFACT="gentleman-installer-linux-arm64" ;;
      *)              echo "Linux: arquitectura no soportada: $(uname -m)" >&2; exit 1 ;;
    esac
    ;;
  *)
    echo "SO no soportado por este script: $(uname -s). Usa los curl manuales en docs/DESARROLLO/GENTLEMAN-DOTS-INSTALACION.md" >&2
    exit 1
    ;;
esac

TMP="${TMPDIR:-/tmp}/gentleman-dots-install-$$"
mkdir -p "$TMP"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT

BIN="$TMP/gentleman.dots"
echo "Descargando ${ARTIFACT}..."
curl -fsSL "${BASE}/${ARTIFACT}" -o "$BIN"
chmod +x "$BIN"
cd "$TMP"
exec "$BIN"
