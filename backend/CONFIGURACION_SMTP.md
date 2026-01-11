# 📧 CONFIGURACIÓN SMTP - REPORTES AUTOMATIZADOS

## 🚀 Estado del Sistema
✅ **Sistema de reportes automatizados completamente implementado**
✅ **Variables de entorno SMTP configuradas**
✅ **Servicios de email listos para funcionar**

## 📋 Variables de Entorno SMTP

El archivo `backend/config.env` contiene la configuración SMTP necesaria:

```bash
# EMAIL - SMTP Configuration
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=587
SMTP_USER="tu-email@gmail.com"
SMTP_PASS="tu-app-password"
SMTP_FROM="tu-email@gmail.com"
```

## 🔧 INSTRUCCIONES PARA CONFIGURAR GMAIL

### Paso 1: Habilitar Autenticación de 2 Factores
1. Ve a: https://myaccount.google.com/security
2. Activa "Verificación en 2 pasos"

### Paso 2: Generar App Password
1. Ve a: https://myaccount.google.com/apppasswords
2. Selecciona "Aplicación: Otras (nombre personalizado)"
3. Nombre: "DobackSoft Reportes"
4. **Copia la contraseña de 16 caracteres generada**

### Paso 3: Configurar Variables
Edita `backend/config.env` y reemplaza:

```bash
SMTP_USER="tu-email@gmail.com"          # Tu email real
SMTP_PASS="tu-app-password"             # La app password generada (NO tu contraseña normal)
SMTP_FROM="tu-email@gmail.com"         # Mismo que SMTP_USER
```

## 🔄 PROVEEDORES DE EMAIL ALTERNATIVOS

### Outlook/Hotmail/Live:
```bash
SMTP_HOST="smtp-mail.outlook.com"
SMTP_PORT=587
SMTP_USER="tu-email@outlook.com"
SMTP_PASS="tu-app-password"
SMTP_FROM="tu-email@outlook.com"
```

### Yahoo:
```bash
SMTP_HOST="smtp.mail.yahoo.com"
SMTP_PORT=587
SMTP_USER="tu-email@yahoo.com"
SMTP_PASS="tu-app-password"
SMTP_FROM="tu-email@yahoo.com"
```

### SMTP Personalizado:
Configura según las especificaciones de tu proveedor de email.

## ✅ VERIFICACIÓN DE FUNCIONAMIENTO

### 1. Probar Conexión SMTP
```bash
cd backend
npm run dev
```
Verifica en los logs que aparezca: "EmailService inicializado"

### 2. Probar Envío de Reporte
1. Ve a `/admin` → "Reportes Automatizados"
2. Haz clic en "Probar" para enviar un reporte de prueba
3. Verifica que llegue el email con PDF adjunto

### 3. Verificar Reportes Automáticos
- **Semanales**: Se ejecutan los lunes a las 9:00 AM
- **Mensuales**: Se ejecutan el día 1 de cada mes a las 9:00 AM
- Los logs mostrarán el progreso en `backend/logs/`

## 🚨 NOTAS IMPORTANTES

### Seguridad
- **NUNCA uses tu contraseña normal** de Gmail
- **SIEMPRE usa App Passwords** generadas específicamente
- Las App Passwords se pueden revocar individualmente sin afectar tu cuenta principal

### Producción
- Configura un email dedicado para reportes (`reportes@tuempresa.com`)
- Considera usar servicios SMTP dedicados (SendGrid, Mailgun, etc.) para mayor volumen
- Implementa monitoreo de entregabilidad de emails

### Troubleshooting
- **Error de autenticación**: Verifica que la App Password sea correcta y no haya expirado
- **Emails en spam**: Agrega el email remitente a contactos seguros
- **Bloqueo de Gmail**: Puede pasar con muchos envíos; usa intervalos o servicio SMTP dedicado

## 🎯 FUNCIONALIDADES SMTP IMPLEMENTADAS

- ✅ **Envío de emails HTML** con diseño profesional
- ✅ **Adjuntos PDF** automáticos
- ✅ **Múltiples destinatarios** por organización
- ✅ **Templates personalizados** para reportes
- ✅ **Validación de emails** automática
- ✅ **Logs detallados** para debugging
- ✅ **Reintentos automáticos** en caso de fallos

## 📞 SOPORTE

Si tienes problemas con la configuración SMTP:

1. Verifica las credenciales
2. Revisa los logs del backend
3. Prueba con diferentes proveedores de email
4. Contacta al equipo de desarrollo

---

**¡El sistema de reportes automatizados está listo para funcionar!** 🚀📧📊