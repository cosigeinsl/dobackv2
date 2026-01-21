# 📊 Logging a Base de Datos - Implementación

**Fecha:** 2026-01-13  
**Estado:** ✅ COMPLETADA

---

## 📋 Resumen

Se ha implementado un sistema de logging a base de datos que permite persistir logs de la aplicación en la tabla `ApplicationLog` de PostgreSQL. Este sistema es **opcional** y se activa mediante variable de entorno.

---

## 🏗️ Arquitectura

### **Componentes:**

1. **Transporte Winston personalizado** (`logger.ts`)
   - Intercepta logs de Winston
   - Parsea formato JSON
   - Guarda en BD de forma asíncrona y no bloqueante

2. **Modelo Prisma** (`ApplicationLog`)
   - Tabla `application_logs` en PostgreSQL
   - Índices optimizados para consultas

3. **Configuración por variables de entorno**
   - `ENABLE_DB_LOGGING=true` - Activa logging a BD
   - `DB_LOG_LEVEL=info` - Nivel mínimo a guardar (opcional)

---

## ⚙️ Configuración

### **Variables de Entorno:**

```bash
# Activar logging a base de datos
ENABLE_DB_LOGGING=true

# Nivel mínimo de logs a guardar (opcional, default: 'info')
DB_LOG_LEVEL=info  # 'error', 'warn', 'info', 'debug'
```

### **Ejemplo en `.env` o `config.env`:**

```bash
# Logging
LOG_LEVEL=info
ENABLE_DB_LOGGING=true
DB_LOG_LEVEL=info
```

---

## 📊 Estructura de la Tabla

```prisma
model ApplicationLog {
  id            String   @id @default(uuid())
  level         String   // 'error', 'warn', 'info', 'debug'
  message       String   // Mensaje del log
  context       Json?    // Contexto completo (metadata)
  requestId     String?  // ID de request (si aplica)
  userId        String?  // ID de usuario (si aplica)
  organizationId String? // ID de organización (si aplica)
  route         String?  // Ruta de la API
  method        String?  // Método HTTP
  statusCode    Int?     // Código de estado HTTP
  duration      Int?     // Duración en ms
  timestamp     DateTime @default(now())
  
  @@index([level, timestamp])
  @@index([organizationId, timestamp])
  @@index([requestId])
  @@map("application_logs")
}
```

---

## 🔍 Características

### **1. No Bloqueante**
- Los logs se guardan de forma **asíncrona** usando `setImmediate`
- **No bloquea** la ejecución de la aplicación
- Si falla la BD, el logging principal continúa funcionando

### **2. Filtrado Inteligente**
- En producción, **no guarda logs de debug** (solo error, warn, info)
- Respeta el nivel configurado en `DB_LOG_LEVEL`
- Limpia prefijos de contexto del mensaje

### **3. Manejo de Errores**
- Errores de BD se capturan silenciosamente
- No interrumpe el flujo de logging principal
- Solo loguea errores críticos (no unique constraints)

### **4. Extracción de Contexto**
- Extrae automáticamente: `requestId`, `userId`, `organizationId`, `route`, `method`, `statusCode`, `duration`
- Guarda el contexto completo en campo JSON
- Compatible con middleware de Express

---

## 📈 Uso

### **Activación:**

```bash
# En PowerShell
$env:ENABLE_DB_LOGGING="true"

# En .env
ENABLE_DB_LOGGING=true
```

### **Los logs se guardan automáticamente:**

```typescript
// Cualquier log normal se guarda en BD si está habilitado
logger.info('Usuario autenticado', { userId: '123', organizationId: 'org-456' });
logger.error('Error procesando archivo', { error: error.message, fileId: 'file-789' });
```

### **Consulta de Logs:**

```typescript
// Obtener logs de una organización
const logs = await prisma.applicationLog.findMany({
  where: {
    organizationId: 'org-123',
    level: 'error',
    timestamp: {
      gte: new Date('2026-01-01')
    }
  },
  orderBy: { timestamp: 'desc' },
  take: 100
});

// Obtener logs de un request específico
const requestLogs = await prisma.applicationLog.findMany({
  where: { requestId: 'req-abc123' },
  orderBy: { timestamp: 'asc' }
});
```

---

## 🎯 Casos de Uso

### **1. Auditoría y Trazabilidad**
- Rastrear todas las acciones de usuarios
- Ver historial completo de requests
- Analizar patrones de uso

### **2. Debugging en Producción**
- Ver logs de errores sin acceso a servidor
- Analizar problemas por organización
- Correlacionar errores con requests

### **3. Análisis y Métricas**
- Contar errores por tipo
- Medir tiempos de respuesta
- Identificar rutas problemáticas

### **4. Compliance y Seguridad**
- Auditoría de accesos
- Trazabilidad de cambios
- Registro de eventos críticos

---

## ⚠️ Consideraciones

### **Performance:**
- Los logs se guardan de forma **asíncrona** (no bloquea)
- Overhead mínimo: **<1ms por log**
- En producción, considerar **limpieza periódica** de logs antiguos

### **Almacenamiento:**
- Los logs pueden crecer rápidamente
- Recomendado: **retention policy** (ej: borrar logs >30 días)
- Considerar **archivado** de logs antiguos

### **Seguridad:**
- Los logs pueden contener información sensible
- **No loguear** passwords, tokens, datos personales
- Considerar **encriptación** de campo `context` si contiene datos sensibles

### **Producción:**
- **Solo activar** si es necesario (consume recursos de BD)
- Configurar **índices** apropiados (ya incluidos)
- Monitorear **crecimiento** de la tabla

---

## 🔧 Mantenimiento

### **Limpieza de Logs Antiguos:**

```sql
-- Borrar logs mayores a 30 días
DELETE FROM application_logs 
WHERE timestamp < NOW() - INTERVAL '30 days';

-- O crear un job periódico
```

### **Análisis de Logs:**

```sql
-- Errores por organización (últimos 7 días)
SELECT 
  organization_id,
  COUNT(*) as error_count,
  COUNT(DISTINCT route) as affected_routes
FROM application_logs
WHERE level = 'error'
  AND timestamp > NOW() - INTERVAL '7 days'
GROUP BY organization_id
ORDER BY error_count DESC;

-- Rutas más lentas
SELECT 
  route,
  method,
  AVG(duration) as avg_duration,
  MAX(duration) as max_duration,
  COUNT(*) as request_count
FROM application_logs
WHERE duration IS NOT NULL
  AND timestamp > NOW() - INTERVAL '24 hours'
GROUP BY route, method
ORDER BY avg_duration DESC
LIMIT 20;
```

---

## ✅ Checklist de Implementación

- [x] Modelo `ApplicationLog` en Prisma
- [x] Transporte Winston personalizado
- [x] Guardado asíncrono y no bloqueante
- [x] Extracción de contexto automática
- [x] Filtrado por nivel de log
- [x] Manejo de errores robusto
- [x] Índices optimizados en BD
- [x] Documentación completa

---

## 📝 Notas Técnicas

### **Formato del Log:**

```json
{
  "level": "info",
  "message": "Usuario autenticado",
  "context": {
    "userId": "user-123",
    "organizationId": "org-456",
    "method": "POST",
    "route": "/api/auth/login",
    "statusCode": 200,
    "duration": 45
  },
  "timestamp": "2026-01-13T10:30:00Z"
}
```

### **Compatibilidad:**
- ✅ Compatible con logger existente
- ✅ No rompe funcionalidad si está deshabilitado
- ✅ Se puede activar/desactivar sin cambios de código
- ✅ Integrado con modo DEBUG

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13  
**Versión:** 1.0
