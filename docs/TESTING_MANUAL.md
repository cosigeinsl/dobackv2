# 🧪 Guía de Testing Manual - Sistema Completo

**Versión:** 1.0  
**Última actualización:** 13 de enero de 2026

---

## 📋 Objetivo

Esta guía proporciona un checklist completo para validar manualmente el flujo end-to-end del sistema DobackSoft, desde la subida de archivos hasta la visualización de eventos con todos los nuevos campos.

---

## ✅ Pre-requisitos

Antes de comenzar el testing, verificar:

- [ ] Backend corriendo en `http://localhost:9998`
- [ ] Frontend corriendo en `http://localhost:5174`
- [ ] PostgreSQL activo y accesible
- [ ] Usuario de prueba creado (ADMIN o MANAGER)
- [ ] Al menos un vehículo configurado en BD
- [ ] Archivos de prueba disponibles (ESTABILIDAD, GPS, ROTATIVO)

### Verificar Servicios

```bash
# Backend
curl http://localhost:9998/health

# Frontend
curl http://localhost:5174

# PostgreSQL
psql -U postgres -d dobacksoft -c "SELECT version();"
```

---

## 🧪 Test 1: Autenticación

### Objetivo
Verificar que el sistema de autenticación funciona correctamente.

### Pasos

1. **Abrir navegador**
   - Ir a `http://localhost:5174`

2. **Login**
   - Email: `admin@doback.com` (o tu usuario de prueba)
   - Password: `admin123` (o tu contraseña)
   - Click en "Iniciar Sesión"

3. **Verificar**
   - [ ] Redirección a `/dashboard`
   - [ ] Nombre de usuario visible en header
   - [ ] Token JWT almacenado en localStorage
   - [ ] No hay errores en consola del navegador

### Verificación Backend

```bash
# Test login via API
curl -X POST http://localhost:9998/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@doback.com",
    "password": "admin123"
  }'

# Respuesta esperada:
# {
#   "success": true,
#   "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
#   "user": { "id": "...", "email": "...", "role": "ADMIN" }
# }
```

### Criterios de Aceptación

- ✅ Login exitoso devuelve token JWT
- ✅ Token válido por al menos 1 hora
- ✅ Usuario puede acceder a rutas protegidas
- ✅ Logout limpia token correctamente

---

## 🧪 Test 2: Subida Manual de Archivos

### Objetivo
Verificar que la subida manual de archivos funciona end-to-end.

### Preparar Archivos de Prueba

**ESTABILIDAD_DOBACK999_20251201.txt:**
```
ESTABILIDAD;01/12/2025 10:00:00;DOBACK999;Sesión:1;
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3
10:00:00
250;-50;980;5;10;2;2.5;-0.5;0.0;0;100;100;100;100;100;0.85;1002;500;0.1
250;-50;980;5;10;2;2.5;-0.5;0.0;0;100;100;100;100;100;0.85;1002;500;0.1
10:00:01
300;-100;970;8;15;3;3.0;-1.0;0.1;0;100;100;100;100;100;0.75;1005;520;0.12
```

**GPS_DOBACK999_20251201.txt:**
```
GPS;01/12/2025 10:00:00;DOBACK999;
horaRaspberry;horaGPS;latitud;longitud;altitud;hdop;fix;satelites;velocidad
01/12/2025 10:00:00;01/12/2025 09:00:00;40.4168;-3.7038;650.5;1.2;1;8;25.5
01/12/2025 10:00:01;01/12/2025 09:00:01;40.4169;-3.7039;650.6;1.2;1;8;26.0
```

**ROTATIVO_DOBACK999_20251201.txt:**
```
ROTATIVO;01/12/2025 10:00:00;DOBACK999;
hora;estado
01/12/2025 10:00:00;0
01/12/2025 10:00:01;2
```

### Pasos

1. **Ir a página de subida**
   - Navegar a "Subir Datos" en menú
   - URL: `http://localhost:5174/upload`

2. **Seleccionar archivos**
   - Drag & drop los 3 archivos a la zona de subida
   - O click y seleccionar desde explorador

3. **Verificar preview**
   - [ ] 3 archivos listados
   - [ ] Nombres correctos mostrados
   - [ ] Tamaños razonables (< 100 MB)
   - [ ] Iconos de tipo correcto (📊 ESTABILIDAD, 🗺️ GPS, 🚨 ROTATIVO)

4. **Subir archivos**
   - Click en "Subir Archivos"
   - Esperar progreso (puede tomar 2-10 segundos)

5. **Verificar respuesta**
   - [ ] Mensaje de éxito mostrado
   - [ ] "1 sesión creada" o similar
   - [ ] Session ID visible
   - [ ] No hay errores en consola

### Verificación en Red (DevTools)

**Network Tab:**
```
POST /api/upload/unified
Status: 200 OK
Response:
{
  "success": true,
  "message": "Procesamiento completado exitosamente",
  "data": {
    "archivosRecibidos": 3,
    "sesionesCreadas": 1,
    "sessionIds": ["550e8400-e29b-41d4-a716-446655440000"],
    "warnings": []
  }
}
```

### Verificación en Base de Datos

```sql
-- Verificar sesión creada
SELECT 
  id, 
  "vehicleId", 
  "startTime", 
  "endTime", 
  status,
  source
FROM "Session" 
WHERE "vehicleId" = (SELECT id FROM "Vehicle" WHERE identifier = 'DOBACK999')
ORDER BY "createdAt" DESC 
LIMIT 1;

-- Verificar mediciones
SELECT 
  (SELECT COUNT(*) FROM "StabilityMeasurement" WHERE "sessionId" = s.id) as stability_count,
  (SELECT COUNT(*) FROM "GpsMeasurement" WHERE "sessionId" = s.id) as gps_count,
  (SELECT COUNT(*) FROM "RotativoMeasurement" WHERE "sessionId" = s.id) as rotativo_count
FROM "Session" s
WHERE s.id = '550e8400-e29b-41d4-a716-446655440000';
```

### Criterios de Aceptación

- ✅ Subida exitosa de 3 archivos
- ✅ Sesión creada en BD
- ✅ Mediciones insertadas (Stability > 0, GPS > 0, Rotativo > 0)
- ✅ Session status = 'COMPLETED'
- ✅ Tiempos start/end correctos

---

## 🧪 Test 3: Generación de Eventos

### Objetivo
Verificar que los eventos se generan automáticamente o manualmente con todos los campos nuevos.

### Opción A: Generación Automática (Post-Procesamiento)

**Verificar en logs backend:**
```bash
# Buscar en logs/backend_*.log
grep "post-procesamiento" logs/backend_$(date +%Y%m%d)*.log
```

**Output esperado:**
```
[INFO] 🔄 Iniciando post-procesamiento automático...
[INFO] ✅ Eventos generados: 12 eventos en sesión 550e8400...
```

### Opción B: Generación Manual

**Via API:**
```bash
curl -X POST http://localhost:9998/api/generate-events \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"force": false}'
```

**Via Frontend:**
- Navegar a "Administración" → "Generar Eventos"
- Click en "Generar Eventos para Sesiones Sin Eventos"

### Verificación

```sql
-- Contar eventos generados
SELECT COUNT(*) as event_count
FROM stability_events 
WHERE session_id = '550e8400-e29b-41d4-a716-446655440000';

-- Verificar campos nuevos
SELECT 
  id,
  type,
  severity,
  turn_direction,
  lateral_accel,
  longitudinal_accel,
  vertical_accel,
  angular_velocity
FROM stability_events 
WHERE session_id = '550e8400-e29b-41d4-a716-446655440000'
  AND turn_direction IS NOT NULL
LIMIT 5;
```

### Criterios de Aceptación

- ✅ Eventos creados (cantidad > 0)
- ✅ `turn_direction` poblado con 'derecha', 'izquierda', 'frontal' o 'recto'
- ✅ `lateral_accel` poblado (valor razonable: -40 a 40 m/s²)
- ✅ `longitudinal_accel` poblado
- ✅ `vertical_accel` poblado (cerca de 9.81 m/s²)
- ✅ `angular_velocity` poblado (≥ 0 °/s)
- ✅ `severity` clasificado correctamente (GRAVE, MODERADA, LEVE)

---

## 🧪 Test 4: Visualización de Eventos

### Objetivo
Verificar que todos los campos nuevos se muestran correctamente en el frontend.

### Pasos

1. **Navegar a Estabilidad**
   - Menú → "Estabilidad"
   - URL: `http://localhost:5174/estabilidad`

2. **Seleccionar sesión**
   - Selector de vehículo: "DOBACK999"
   - Rango de fechas: Incluir 01/12/2025
   - Click en "Buscar" o auto-load

3. **Verificar mapa**
   - [ ] Mapa se carga con eventos
   - [ ] Marcadores en coordenadas GPS
   - [ ] Colores según severidad (rojo=GRAVE, naranja=MODERADA, amarillo=LEVE)
   - [ ] Click en marcador abre popup

4. **Abrir EventDetailsModal**
   - Click en un marcador de evento
   - Verificar que se abre modal con detalles

5. **Verificar campos nuevos en modal**

   **turn_direction:**
   - [ ] Se muestra "🔄 Giro: ⬅️ Izquierda" o similar
   - [ ] Solo si turn_direction !== 'recto'
   - [ ] Texto correcto según valor ('derecha', 'izquierda', 'frontal')

   **lateral_accel:**
   - [ ] Se muestra "↔️ Acel. Lateral: X.XX m/s²"
   - [ ] Solo si |lateral_accel| > 0.1
   - [ ] Valor con 2 decimales

   **longitudinal_accel:**
   - [ ] Se muestra "⬆️ Acel. Longitud.: X.XX m/s²"
   - [ ] Solo si |longitudinal_accel| > 0.1
   - [ ] Valor con 2 decimales

   **vertical_accel:**
   - [ ] Se muestra "⬇️ Acel. Vertical: X.XX m/s²"
   - [ ] Solo si |vertical_accel - 9.81| > 1
   - [ ] Valor con 2 decimales

   **angular_velocity:**
   - [ ] Se muestra "🔄 Vel. Angular: XX.X °/s"
   - [ ] Solo si angular_velocity > 5
   - [ ] Valor con 1 decimal

6. **Verificar consistencia de datos**
   - [ ] turn_direction coherente con lateral_accel
     - 'derecha' → lateral_accel > 0
     - 'izquierda' → lateral_accel < 0
   - [ ] Valores dentro de rangos físicos
   - [ ] No hay "undefined" o "NaN" mostrados

### Verificación en Console

```javascript
// En DevTools Console
// Verificar que los datos llegan correctamente
const events = await fetch('/api/stability-events?sessionId=550e8400...&includeGPS=true', {
  headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
}).then(r => r.json());

console.log(events.data[0]);
// Debe incluir: turn_direction, lateral_accel, longitudinal_accel, vertical_accel, angular_velocity
```

### Criterios de Aceptación

- ✅ Todos los campos nuevos visibles en EventDetailsModal
- ✅ Formato correcto (decimales, unidades)
- ✅ Iconos apropiados (🔄, ↔️, ⬆️, ⬇️)
- ✅ Filtrado correcto (no muestra valores insignificantes)
- ✅ Coherencia entre campos
- ✅ No hay errores de rendering en consola

---

## 🧪 Test 5: Filtros y Búsquedas

### Objetivo
Verificar que los filtros funcionan con los nuevos campos.

### Test 5.1: Filtro por Dirección de Giro

**Componente:** BlackSpotsTab

1. **Navegar a Puntos Negros**
   - Estabilidad → Pestaña "Puntos Negros"

2. **Aplicar filtro turn_direction**
   - Selector "Dirección": Cambiar de "Todos" a "Derecha"
   - Esperar actualización de mapa

3. **Verificar**
   - [ ] Solo eventos con turn_direction = 'derecha' mostrados
   - [ ] Contador de eventos actualizado
   - [ ] Clusters re-calculados

4. **Probar otros filtros**
   - Cambiar a "Izquierda"
   - Cambiar a "Frontal"
   - Verificar resultados cambian correctamente

### Test 5.2: Búsqueda por Rango de Aceleración

**Via API:**
```bash
curl "http://localhost:9998/api/stability-events?minLateralAccel=2.0&maxLateralAccel=5.0" \
  -H "Authorization: Bearer ${TOKEN}"
```

### Criterios de Aceptación

- ✅ Filtro turn_direction funciona
- ✅ Resultados coherentes con filtro aplicado
- ✅ Performance aceptable (< 2s)

---

## 🧪 Test 6: Ingesta Automática

### Objetivo
Verificar que la ingesta automática detecta y procesa archivos correctamente.

### Pasos

1. **Copiar archivos a carpeta de ingesta**
   ```bash
   # Estructura esperada:
   # datosDoback/CMadrid/DOBACK999/
   cp test-files/* /path/to/datosDoback/CMadrid/DOBACK999/
   ```

2. **Escanear carpeta**
   ```bash
   curl -X POST http://localhost:9998/api/ingestion/scan \
     -H "Authorization: Bearer ${TOKEN}" \
     -H "Content-Type: application/json" \
     -d '{
       "folderPath": "/path/to/datosDoback",
       "startDate": "2025-11-27"
     }'
   ```

3. **Verificar jobs creados**
   ```bash
   curl http://localhost:9998/api/ingestion/jobs \
     -H "Authorization: Bearer ${TOKEN}"
   ```

4. **Procesar archivos**
   ```bash
   curl -X POST http://localhost:9998/api/ingestion/process \
     -H "Authorization: Bearer ${TOKEN}"
   ```

5. **Verificar resultados**
   ```bash
   curl http://localhost:9998/api/ingestion/summary \
     -H "Authorization: Bearer ${TOKEN}"
   ```

### Criterios de Aceptación

- ✅ Archivos detectados correctamente
- ✅ Jobs creados con status PENDING
- ✅ Procesamiento exitoso → status COMPLETED
- ✅ Sesiones creadas en BD
- ✅ Eventos generados automáticamente

---

## 🧪 Test 7: Performance y Estabilidad

### Objetivo
Verificar que el sistema maneja carga y casos edge correctamente.

### Test 7.1: Subida Múltiple

1. Subir 20 archivos simultáneamente (límite)
2. Verificar que todos se procesan
3. Tiempo total < 30 segundos

### Test 7.2: Archivos Grandes

1. Subir archivo ESTABILIDAD de 10 MB (~200k líneas)
2. Verificar procesamiento exitoso
3. Tiempo < 10 segundos

### Test 7.3: Sesiones Múltiples

1. Subir archivos con 10+ sesiones por día
2. Verificar que se detectan todas
3. Cada sesión con measurements correctas

### Test 7.4: Casos Edge

- [ ] Archivo vacío → error claro, no crash
- [ ] Archivo corrupto → error claro, no crash
- [ ] GPS sin señal → interpola correctamente
- [ ] SI negativo → normaliza a 0
- [ ] SI > 100 (porcentaje) → divide por 100

### Criterios de Aceptación

- ✅ Sistema no crash en ningún caso
- ✅ Errores claros y loguea dos
- ✅ Performance aceptable
- ✅ Memoria no crece sin límite

---

## 🧪 Test 8: Seguridad

### Objetivo
Verificar que el sistema es seguro.

### Tests

1. **Sin autenticación**
   ```bash
   curl http://localhost:9998/api/stability-events
   # Esperado: 401 Unauthorized
   ```

2. **Token inválido**
   ```bash
   curl http://localhost:9998/api/stability-events \
     -H "Authorization: Bearer invalid-token"
   # Esperado: 401 Unauthorized
   ```

3. **Cross-org access**
   - Usuario de Org A intenta acceder a datos de Org B
   - Esperado: 403 Forbidden o datos vacíos

4. **SQL Injection**
   ```bash
   curl "http://localhost:9998/api/stability-events?vehicleId='; DROP TABLE sessions; --" \
     -H "Authorization: Bearer ${TOKEN}"
   # Esperado: 400 Bad Request o datos vacíos, NO SQL error
   ```

### Criterios de Aceptación

- ✅ Autenticación requerida en todas las rutas protegidas
- ✅ Tokens validados correctamente
- ✅ Cross-org access bloqueado
- ✅ Inyecciones SQL prevenidas

---

## 📊 Checklist Final

### ✅ Funcionalidad Core

- [ ] Login/Logout funciona
- [ ] Subida manual funciona
- [ ] Ingesta automática funciona
- [ ] Parsing robusto (GPS, ESTABILIDAD, ROTATIVO)
- [ ] Sesiones múltiples detectadas
- [ ] Eventos generados automáticamente
- [ ] Eventos manuales regenerables

### ✅ Campos Nuevos

- [ ] `turn_direction` calculado correctamente
- [ ] `turn_direction` expuesto en API
- [ ] `turn_direction` visible en EventDetailsModal
- [ ] `lateral_accel` poblado y visible
- [ ] `longitudinal_accel` poblado y visible
- [ ] `vertical_accel` poblado y visible
- [ ] `angular_velocity` poblado y visible

### ✅ Visualización

- [ ] EventDetailsModal muestra todos los campos
- [ ] Formato correcto (decimales, unidades)
- [ ] Iconos apropiados
- [ ] Filtrado por insignificancia funciona
- [ ] EventNarrative usa turn_direction
- [ ] BlackSpotsTab filtra por turn_direction
- [ ] OperationalTimeline muestra turn_direction

### ✅ Performance

- [ ] Subida < 10s para sesión típica
- [ ] Visualización carga < 2s
- [ ] Filtros responden < 1s
- [ ] No memory leaks
- [ ] Logs limpios (no excesivos warnings)

### ✅ Seguridad

- [ ] Autenticación requerida
- [ ] Tokens validados
- [ ] Cross-org bloqueado
- [ ] SQL injection prevenido
- [ ] CORS configurado correctamente

---

## 📝 Reportar Bugs

Si encuentras un bug durante el testing manual:

1. **Capturar información:**
   - Screenshot del error
   - Network tab (request/response)
   - Console errors
   - Backend logs relevantes

2. **Documentar:**
   - Pasos para reproducir
   - Resultado esperado vs actual
   - Severidad (Crítico, Alto, Medio, Bajo)

3. **Crear issue:**
   - Título descriptivo
   - Etiquetas apropiadas (bug, performance, ui, etc.)
   - Asignar prioridad

---

## 📚 Referencias

- [Flujo Completo del Sistema](FLUJO_COMPLETO_SISTEMA.md)
- [API de Upload](API_UPLOAD.md)
- [Guía de Campos Nuevos](CAMPOS_NUEVOS_GUIA.md)

---

**Versión:** 1.0  
**Última actualización:** 13 de enero de 2026  
**Mantenido por:** Equipo DobackSoft
