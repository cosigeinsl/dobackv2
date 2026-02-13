#!/usr/bin/env bash
# Configurar HTTPS con Nginx y Let's Encrypt en el VPS (Opción B).
# Ejecutar EN EL VPS desde la raíz del proyecto: ./scripts/deploy/setup-https-nginx-vps.sh
# Requisitos: Docker con backend y frontend ya corriendo (docker compose ps).

set -e

DOMAIN="${1:-srv844849.hstgr.cloud}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
NGINX_CONF="$SCRIPT_DIR/nginx-dobacksoft-https.conf"

echo "=========================================="
echo "  HTTPS – Nginx + Let's Encrypt (VPS)"
echo "  Dominio: $DOMAIN"
echo "  Proyecto: $PROJECT_ROOT"
echo "=========================================="
echo ""

# 1. Instalar Nginx y Certbot si no están
if ! command -v nginx &>/dev/null; then
    echo "Instalando Nginx y Certbot..."
    sudo apt-get update
    sudo apt-get install -y nginx certbot python3-certbot-nginx
else
    echo "Nginx ya instalado."
fi
if ! command -v certbot &>/dev/null; then
    sudo apt-get install -y certbot python3-certbot-nginx
fi
echo ""

# 2. Copiar config (sustituir dominio si se pasó como argumento)
echo "Copiando configuración de Nginx..."
sudo cp "$NGINX_CONF" /etc/nginx/sites-available/dobacksoft
if [ "$DOMAIN" != "srv844849.hstgr.cloud" ]; then
    sudo sed -i "s/srv844849.hstgr.cloud/$DOMAIN/g" /etc/nginx/sites-available/dobacksoft
fi

# 3. Activar sitio y quitar default
sudo ln -sf /etc/nginx/sites-available/dobacksoft /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default

# 4. Comprobar y recargar Nginx
echo "Comprobando configuración Nginx..."
sudo nginx -t
sudo systemctl reload nginx
echo "Nginx recargado. Prueba http://$DOMAIN antes de continuar."
echo ""

# 5. Certbot (interactivo: pedirá email y aceptar términos)
echo "Ejecutando Certbot para $DOMAIN (se pedirá email y aceptación de términos)..."
sudo certbot --nginx -d "$DOMAIN"

# 6. Dry-run renovación
echo ""
echo "Comprobando renovación automática..."
sudo certbot renew --dry-run

echo ""
echo "=========================================="
echo "  Certificado SSL instalado."
echo "  Actualiza en el VPS el .env del proyecto:"
echo "    CORS_ORIGIN=https://$DOMAIN"
echo "    FRONTEND_URL=https://$DOMAIN"
echo "  Luego: cd $PROJECT_ROOT && docker compose up -d backend"
echo "  Prueba: https://$DOMAIN"
echo "=========================================="
