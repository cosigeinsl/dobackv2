#!/usr/bin/env bash
# ============================================================
# build.sh — Script de compilación LaTeX (Linux/macOS)
# DobackSoft LaTeX Project
# ============================================================
#
# REQUISITOS:
#   sudo apt install texlive-full biber   (Debian/Ubuntu)
#   sudo dnf install texlive-scheme-full  (Fedora)
#
# USO:
#   ./build.sh                    → Compila el informe (report) por defecto
#   ./build.sh article            → Compila el artículo
#   ./build.sh cv                 → Compila el CV
#   ./build.sh --clean            → Limpia archivos auxiliares
#   ./build.sh --all              → Compila todas las plantillas
#
# PLANTILLAS: article | report | presentation | thesis | book | cv
# ============================================================

set -euo pipefail

# --- Colores en terminal ---
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BLUE='\033[0;34m'
NC='\033[0m'  # No Color

info()  { echo -e "${CYAN}[INFO]${NC} $*"; }
ok()    { echo -e "${GREEN}[OK]${NC}   $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
err()   { echo -e "${RED}[ERR]${NC}  $*"; }

# --- Directorio raíz del proyecto ---
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# --- Parámetros por defecto ---
TEMPLATE="report"
ENGINE="pdflatex"
CLEAN=false
ALL=false
TEMPLATES=(article report presentation thesis book cv)

# --- Parsear argumentos ---
for arg in "$@"; do
    case "$arg" in
        --clean|-c)   CLEAN=true ;;
        --all|-a)     ALL=true ;;
        --xelatex)    ENGINE="xelatex" ;;
        --lualatex)   ENGINE="lualatex" ;;
        --help|-h)
            echo "Uso: $0 [plantilla] [opciones]"
            echo ""
            echo "Plantillas disponibles:"
            echo "  article presentation report thesis book cv"
            echo ""
            echo "Opciones:"
            echo "  --all        Compilar todas las plantillas"
            echo "  --clean      Limpiar archivos auxiliares"
            echo "  --xelatex    Usar XeLaTeX en lugar de pdflatex"
            echo "  --lualatex   Usar LuaLaTeX en lugar de pdflatex"
            exit 0
            ;;
        -*)
            err "Opción desconocida: $arg"
            exit 1
            ;;
        *)
            TEMPLATE="$arg"
            ;;
    esac
done

# ============================================================
# Verificar instalación de LaTeX
# ============================================================
check_latex() {
    if ! command -v "$ENGINE" &>/dev/null; then
        err "No se encontró '$ENGINE'."
        info "Instalar en Debian/Ubuntu:"
        info "  sudo apt update && sudo apt install -y texlive-full biber"
        info "Instalar en Fedora/RHEL:"
        info "  sudo dnf install -y texlive-scheme-full"
        exit 1
    fi
    local ver
    ver=$("$ENGINE" --version 2>&1 | head -1)
    info "Motor LaTeX: $ver"

    if ! command -v biber &>/dev/null; then
        warn "biber no encontrado — las bibliografías pueden no compilarse."
        info "  sudo apt install -y biber"
    fi
}

# ============================================================
# Limpiar archivos auxiliares
# ============================================================
clean_project() {
    info "Limpiando archivos auxiliares..."
    local exts=(aux log toc lof lot out bbl bcf blg "run.xml"
                idx ind ilg nav snm vrb "synctex.gz" fls fdb_latexmk)
    for ext in "${exts[@]}"; do
        find . -name "*.$ext" -not -path "./dist/*" -delete 2>/dev/null || true
    done
    ok "Limpieza completada."
}

# ============================================================
# Compilar una plantilla
# ============================================================
build_template() {
    local name="$1"
    local tex_file="templates/${name}.tex"
    local out_dir="dist/${name}"
    local out_pdf="${out_dir}/${name}.pdf"

    if [[ ! -f "$tex_file" ]]; then
        err "No se encontró la plantilla: $tex_file"
        return 1
    fi

    mkdir -p "$out_dir"

    info "Compilando: ${name} (${ENGINE})..."

    # Primera pasada
    "$ENGINE" \
        -interaction=nonstopmode \
        -output-directory="$out_dir" \
        "$tex_file" > "${out_dir}/${name}.build.log" 2>&1 || true

    # Ejecutar biber si hay bibliografía
    if grep -q "backend=biber\|bibdata\|bibstyle" "${out_dir}/${name}.aux" 2>/dev/null; then
        info "Ejecutando biber para bibliografía..."
        biber --input-directory="$out_dir" "$name" >> "${out_dir}/${name}.build.log" 2>&1 || \
            warn "biber falló — continuando sin bibliografía"
    fi

    # Segunda y tercera pasada (referencias cruzadas, ToC, índices)
    "$ENGINE" \
        -interaction=nonstopmode \
        -output-directory="$out_dir" \
        "$tex_file" >> "${out_dir}/${name}.build.log" 2>&1 || true

    "$ENGINE" \
        -interaction=nonstopmode \
        -output-directory="$out_dir" \
        "$tex_file" >> "${out_dir}/${name}.build.log" 2>&1 || true

    if [[ -f "$out_pdf" ]]; then
        local size
        size=$(du -sh "$out_pdf" | cut -f1)
        ok "Generado: ${out_pdf} (${size})"
        return 0
    else
        err "No se generó el PDF para: ${name}"
        err "Revisa el log: ${out_dir}/${name}.build.log"
        # Mostrar las últimas líneas del log para diagnóstico
        tail -20 "${out_dir}/${name}.build.log" 2>/dev/null || true
        return 1
    fi
}

# ============================================================
# MAIN
# ============================================================

echo ""
echo -e "${BLUE}============================================${NC}"
echo -e "${BLUE}  DobackSoft LaTeX Project — Build System  ${NC}"
echo -e "${BLUE}============================================${NC}"
echo ""

check_latex

mkdir -p dist

# Modo limpieza
if $CLEAN; then
    clean_project
    exit 0
fi

# Modo compilar todo
if $ALL; then
    info "Compilando todas las plantillas..."
    success=0
    fail=0
    for t in "${TEMPLATES[@]}"; do
        if build_template "$t"; then
            ((success++)) || true
        else
            ((fail++)) || true
        fi
    done
    echo ""
    if [[ $fail -eq 0 ]]; then
        ok "Resultado: ${success} OK, 0 errores"
    else
        warn "Resultado: ${success} OK, ${fail} errores"
    fi
    echo ""
    info "PDFs generados en dist/:"
    find dist -name "*.pdf" | sort | while read -r f; do
        echo -e "  ${CYAN}${f}${NC}"
    done
    exit $([[ $fail -gt 0 ]] && echo 1 || echo 0)
fi

# Validar plantilla seleccionada
valid=false
for t in "${TEMPLATES[@]}"; do
    [[ "$TEMPLATE" == "$t" ]] && valid=true && break
done

if ! $valid; then
    err "Plantilla desconocida: '${TEMPLATE}'"
    info "Plantillas disponibles: ${TEMPLATES[*]}"
    exit 1
fi

# Compilar plantilla seleccionada
if build_template "$TEMPLATE"; then
    echo ""
    ok "¡Compilación exitosa!"
    info "PDF disponible en: dist/${TEMPLATE}/${TEMPLATE}.pdf"
    exit 0
else
    err "La compilación falló."
    exit 1
fi
