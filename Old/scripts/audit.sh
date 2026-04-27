#!/bin/bash
# Audit wrapper - ejecuta la auditoría DobackSoft desde la raíz del repo

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AUDIT_SCRIPT="$SCRIPT_DIR/scripts/audit-dobacksoft/scripts/audit.sh"

if [ ! -f "$AUDIT_SCRIPT" ]; then
    echo "Error: No se encuentra el script de auditoría en $AUDIT_SCRIPT"
    echo "Asegúrate de que la carpeta scripts/audit-dobacksoft existe"
    exit 1
fi

# Ejecutar el script de auditoría con todos los argumentos
exec "$AUDIT_SCRIPT" "$@"