# 🔑 Configuración de Autenticación para FASE 11

Para que FASE 11 pueda validar endpoints que requieren autenticación, es necesario configurar las credenciales en el archivo `.env` del backend.

## 📋 Variables Requeridas

Añadir al archivo `backend/.env`:

```env
# Credenciales para auditoría FASE 11
AUDIT_EMAIL="usuario@tudominio.com"
AUDIT_PASSWORD="contraseña"

# URL base del API (opcional, por defecto http://localhost:9998)
API_BASE_URL="http://localhost:9998"
```

## 🔧 Cómo Obtener las Credenciales

1. **Usuario existente**: Usar las credenciales de un usuario ADMIN o MANAGER existente
2. **Crear usuario de auditoría**: Crear un usuario específico para auditorías (recomendado)

## ✅ Verificación

Una vez configurado, al ejecutar FASE 11 verás:

```
🔑 Obteniendo token de autenticación...
✅ Autenticación exitosa
```

Si no está configurado:

```
⚠️ Continuando sin autenticación (endpoints pueden requerir auth)
```

## 🚨 Seguridad

- **NO** commitees el archivo `.env` al repositorio
- **NO** uses credenciales de producción en desarrollo
- Usa un usuario con permisos mínimos necesarios para auditoría

---

**Documento generado:** `docs/AUDITORIA/reportes/CONFIGURACION_AUTENTICACION_FASE11.md`  
**Fecha:** 2025-11-18

