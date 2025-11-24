#!/bin/bash
# Script para configurar Apache2 como reverse proxy para DobackSoft

echo "🔧 Configurando Apache2 para DobackSoft"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Por favor ejecuta como root (sudo su)"
    exit 1
fi

# 1. Habilitar módulos necesarios
echo "1. Habilitando módulos de Apache2..."
a2enmod proxy
a2enmod proxy_http
a2enmod rewrite
a2enmod headers
a2enmod expires
echo "✅ Módulos habilitados"
echo ""

# 2. Crear configuración de DobackSoft
echo "2. Creando configuración de Apache2..."
cat > /etc/apache2/sites-available/dobacksoft.conf << 'EOF'
<VirtualHost *:80>
    ServerName 31.97.54.148
    ServerAlias srv844849.hstgr.cloud
    
    # Directorio del frontend
    DocumentRoot /var/www/html
    
    # Configuración del frontend
    <Directory /var/www/html>
        Options -Indexes +FollowSymLinks
        AllowOverride All
        Require all granted
        
        # Configuración para SPA (Single Page Application)
        RewriteEngine On
        RewriteBase /
        RewriteRule ^index\.html$ - [L]
        RewriteCond %{REQUEST_FILENAME} !-f
        RewriteCond %{REQUEST_FILENAME} !-d
        RewriteRule . /index.html [L]
    </Directory>
    
    # Headers de seguridad
    Header always set X-Frame-Options "DENY"
    Header always set X-Content-Type-Options "nosniff"
    Header always set X-XSS-Protection "1; mode=block"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
    
    # Cache para archivos estáticos
    <LocationMatch "\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$">
        ExpiresActive On
        ExpiresDefault "access plus 1 year"
        Header set Cache-Control "public, immutable"
    </LocationMatch>
    
    # Proxy para API del backend
    ProxyPreserveHost On
    ProxyRequests Off
    
    # Health check
    <Location /health>
        ProxyPass http://localhost:9998/api/health
        ProxyPassReverse http://localhost:9998/api/health
    </Location>
    
    # API del backend
    <Location /api>
        ProxyPass http://localhost:9998/api
        ProxyPassReverse http://localhost:9998/api
        
        # Headers para proxy
        ProxySet Connection keep-alive
        RequestHeader set X-Forwarded-Proto "http"
        RequestHeader set X-Forwarded-For "%{REMOTE_ADDR}s"
        
        # Timeouts
        ProxyTimeout 60
    </Location>
    
    # Logs
    ErrorLog ${APACHE_LOG_DIR}/dobacksoft_error.log
    CustomLog ${APACHE_LOG_DIR}/dobacksoft_access.log combined
</VirtualHost>
EOF

echo "✅ Configuración creada"
echo ""

# 3. Deshabilitar sitio por defecto
echo "3. Deshabilitando sitio por defecto..."
a2dissite 000-default.conf 2>/dev/null || true
echo "✅ Sitio por defecto deshabilitado"
echo ""

# 4. Habilitar sitio de DobackSoft
echo "4. Habilitando sitio de DobackSoft..."
a2ensite dobacksoft.conf
echo "✅ Sitio de DobackSoft habilitado"
echo ""

# 5. Verificar configuración
echo "5. Verificando configuración..."
apache2ctl configtest
if [ $? -ne 0 ]; then
    echo "❌ Error en la configuración de Apache2"
    exit 1
fi
echo "✅ Configuración válida"
echo ""

# 6. Reiniciar Apache2
echo "6. Reiniciando Apache2..."
systemctl restart apache2
if [ $? -ne 0 ]; then
    echo "❌ Error al reiniciar Apache2"
    systemctl status apache2
    exit 1
fi
echo "✅ Apache2 reiniciado"
echo ""

# 7. Verificar estado
echo "7. Verificando estado de Apache2..."
systemctl status apache2 --no-pager | head -10
echo ""

# 8. Verificar que el frontend está en /var/www/html
echo "8. Verificando frontend..."
if [ -f "/var/www/html/index.html" ]; then
    echo "✅ Frontend encontrado en /var/www/html"
    echo "   Archivos:"
    ls -lh /var/www/html/ | head -10
else
    echo "⚠️ Frontend NO encontrado en /var/www/html"
    echo "   Necesitas copiar el frontend construido:"
    echo "   sudo cp -r /root/dobacksoft/frontend/dist/* /var/www/html/"
fi
echo ""

# 9. Verificar backend
echo "9. Verificando backend..."
curl -s http://localhost:9998/api/health > /dev/null
if [ $? -eq 0 ]; then
    echo "✅ Backend responde en localhost:9998"
else
    echo "⚠️ Backend NO responde en localhost:9998"
    echo "   Verifica que PM2 esté corriendo: pm2 list"
fi
echo ""

echo "✅ Configuración completada!"
echo ""
echo "📋 Próximos pasos:"
echo "   1. Copiar frontend a /var/www/html si no está:"
echo "      sudo cp -r /root/dobacksoft/frontend/dist/* /var/www/html/"
echo ""
echo "   2. Verificar que funciona:"
echo "      curl http://localhost/"
echo "      curl http://localhost/api/health"
echo ""
echo "   3. Acceder desde el navegador:"
echo "      http://31.97.54.148"
echo ""
