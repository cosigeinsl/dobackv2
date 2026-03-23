# 📤 API de Subida de Archivos DobackSoft

**Versión:** 2.1  
**Última actualización:** 23 de marzo de 2026

---

> **⚠️ Verdad operativa V3 (2026-03)**  
> - **Subida multipart de producto:** `POST /api/upload-unified/unified` (la ruta antigua **`/api/upload/unified`** no está montada; el prefijo real es **`/api/upload-unified`**).  
> - **Router monolítico** `upload.ts` **eliminado:** no hay prefijo **`/api/upload/*`** para subida; rutas antiguas (`/multiple`, `/files`, etc.) **no aplican**.  
> - **Batch servidor / scripts (JSON):** `POST /api/admin/process-all-cmadrid`, `POST /api/admin/regenerate-all-events` — `uploadOps.ts` vía `admin.ts` (JWT + rol ADMIN/MANAGER).  
> - **Documentación módulo:** [docs/MODULOS/upload/README.md](MODULOS/upload/README.md) · **URLs frontend:** `frontend/src/config/api.ts`.

---

## 🎯 Ruta Oficial

### POST /api/upload-unified/unified

**Estado:** ✅ **ACTIVA** - Ruta principal para subida de archivos

**Endpoint completo:**
```
POST http://localhost:9998/api/upload-unified/unified
```

**Descripción:**
Endpoint unificado para subida de archivos Doback. Procesa automáticamente múltiples archivos, agrupa por vehículo y fecha, detecta sesiones múltiples y valida calidad de datos.

---

## 📋 Especificación

### Headers Requeridos

```http
Authorization: Bearer {JWT_TOKEN}
Content-Type: multipart/form-data
```

### Body (Multipart Form Data)

| Campo | Tipo | Requerido | Descripción |
|-------|------|-----------|-------------|
| `files` | File[] | ✅ | Uno o múltiples archivos .txt |

**Límites:**
- Máximo 20 archivos por request
- Máximo 100 MB por archivo
- Solo archivos .txt permitidos

### Formatos de Archivo Soportados

Los archivos deben seguir la nomenclatura oficial Doback:

#### Formato Estándar (Una sesión por día)
```
TIPO_DOBACK###_YYYYMMDD.txt
```

**Ejemplos:**
- `ESTABILIDAD_DOBACK028_20251201.txt`
- `GPS_DOBACK028_20251201.txt`
- `ROTATIVO_DOBACK028_20251201.txt`
- `CAN_DOBACK028_20251201.txt` (opcional)

#### Formato Multi-Sesión (Múltiples sesiones por día)
```
TIPO_DOBACK###_YYYYMMDD_###.txt
```

**Ejemplos:**
- `ESTABILIDAD_DOBACK028_20251201_001.txt` (sesión 1)
- `ESTABILIDAD_DOBACK028_20251201_002.txt` (sesión 2)
- `GPS_DOBACK028_20251201_001.txt`
- `GPS_DOBACK028_20251201_002.txt`

#### Formato Tiempo Real
```
TIPO_DOBACK###_RealTime.txt
```

**Ejemplo:**
- `ESTABILIDAD_DOBACK028_RealTime.txt`

### Tipos de Archivo

| Tipo | Obligatorio | Descripción |
|------|-------------|-------------|
| `ESTABILIDAD` | ✅ | Datos IMU (ax, ay, az, gx, gy, gz, roll, pitch, yaw, SI) |
| `GPS` | ✅ | Coordenadas geográficas (lat, lon, alt, speed, fix, satellites) |
| `ROTATIVO` | ✅ | Estado sirena/rotativo (clave 0-5) |
| `CAN` | ❌ | Datos CAN Bus (opcional, no procesado actualmente) |

---

## 📤 Ejemplo de Request

### cURL

```bash
curl -X POST http://localhost:9998/api/upload-unified/unified \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..." \
  -F "files=@ESTABILIDAD_DOBACK028_20251201.txt" \
  -F "files=@GPS_DOBACK028_20251201.txt" \
  -F "files=@ROTATIVO_DOBACK028_20251201.txt"
```

### JavaScript (Fetch API)

```javascript
const formData = new FormData();
formData.append('files', estabilidadFile);
formData.append('files', gpsFile);
formData.append('files', rotativoFile);

const response = await fetch('http://localhost:9998/api/upload-unified/unified', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
  },
  body: formData
});

const result = await response.json();
```

### React (usando react-dropzone)

```tsx
import { useDropzone } from 'react-dropzone';

const UploadComponent = () => {
  const onDrop = async (acceptedFiles: File[]) => {
    const formData = new FormData();
    acceptedFiles.forEach(file => {
      formData.append('files', file);
    });

    const response = await fetch('/api/upload-unified/unified', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      },
      body: formData
    });

    const result = await response.json();
    console.log(result);
  };

  const { getRootProps, getInputProps } = useDropzone({
    onDrop,
    accept: { 'text/plain': ['.txt'] },
    maxFiles: 20
  });

  return (
    <div {...getRootProps()}>
      <input {...getInputProps()} />
      <p>Arrastra archivos aquí o haz clic para seleccionar</p>
    </div>
  );
};
```

---

## 📥 Respuestas

### Éxito (200 OK)

```json
{
  "success": true,
  "message": "Procesamiento completado exitosamente",
  "data": {
    "archivosRecibidos": 3,
    "gruposProcesados": 1,
    "sesionesCreadas": 1,
    "sesionesRechazadas": 0,
    "sesionesFallidas": 0,
    "sessionIds": ["550e8400-e29b-41d4-a716-446655440000"],
    "warnings": [],
    "grupos": [
      {
        "vehiculo": "DOBACK028",
        "fecha": "20251201",
        "sesionesCreadas": 1,
        "sesionesRechazadas": 0,
        "sesionesFallidas": 0,
        "sessionIds": ["550e8400-e29b-41d4-a716-446655440000"],
        "warnings": []
      }
    ]
  },
  "metrics": {
    "totalTime": 2345,
    "validationTime": 123,
    "groupingTime": 45,
    "processingTime": 2100,
    "parseTime": 1800,
    "insertTime": 200,
    "postProcessTime": 77
  }
}
```

### Error de Validación (400 Bad Request)

```json
{
  "success": false,
  "error": "No se proporcionaron archivos"
}
```

```json
{
  "success": false,
  "error": "Formato de archivo inválido. Debe ser: TIPO_DOBACK###_YYYYMMDD[_###].txt"
}
```

### Error de Autenticación (401 Unauthorized)

```json
{
  "success": false,
  "error": "Se requiere autenticación válida"
}
```

### Error de Procesamiento (500 Internal Server Error)

```json
{
  "success": false,
  "error": "Error procesando archivos",
  "details": "Vehicle not found for identifier: DOBACK999"
}
```

---

## 🔄 Flujo de Procesamiento

```mermaid
flowchart TD
    A[Cliente] -->|POST /api/upload-unified/unified| B[API]
    B -->|Validar archivos| C{¿Válidos?}
    C -->|No| D[400 Bad Request]
    C -->|Sí| E[UnifiedFileProcessorV2]
    E -->|Validar Foreign Keys| F{¿Usuario/Org válidos?}
    F -->|No| G[400 Foreign Keys inválidas]
    F -->|Sí| H[Agrupar por vehículo + fecha]
    H --> I[Para cada grupo]
    I --> J[RobustParsers]
    J -->|ESTABILIDAD| K[ParseEstabilidad]
    J -->|GPS| L[ParseGPS]
    J -->|ROTATIVO| M[ParseRotativo]
    K --> N[Detectar Sesiones]
    L --> N
    M --> N
    N --> O[Correlacionar Temporalmente]
    O --> P[Validar Sesiones]
    P -->|Válidas| Q[Guardar en BD]
    P -->|Inválidas| R[Rechazar]
    Q --> S[Post-Procesamiento]
    S --> T[Generar Eventos]
    T --> U[200 OK + Resultados]
```

---

## 🚨 Rutas antiguas / migración

### Prefijo `/api/upload/*` (monolito)

El archivo **`backend/src/routes/upload.ts`** fue **eliminado (2026-03)**. Cualquier documentación o cliente que cite `POST /api/upload/...` para subida debe migrar.

| Ruta histórica | Estado (2026-03) | Usar en su lugar |
|----------------|------------------|------------------|
| `POST /api/upload/upload`, `POST /api/upload/multiple`, `GET /api/upload/files`, etc. | **No expuestas** | **`POST /api/upload-unified/unified`** (subida producto) o **`POST /api/mass-upload/upload-multiple`** |
| `POST /api/upload-simple/*` | Deprecado / no montado en índice principal | **`POST /api/upload-unified/unified`** |
| `POST /api/uploads/*`, `GET /api/uploads/*` | **Legacy distinto** (cola / gestión; no es el mismo contrato que unified) | Ver `frontend/src/api/uploads.ts` y rutas bajo `/api/uploads` |

### Batch CMadrid / regenerar eventos (no multipart)

| Ruta | Uso |
|------|-----|
| `POST /api/admin/process-all-cmadrid` | Escaneo carpeta CMadrid en servidor |
| `POST /api/admin/regenerate-all-events` | Regeneración global de eventos |

Ambas requieren **JWT** y rol **ADMIN** o **MANAGER** (`requireOrg`). Ver `backend/src/routes/uploadOps.ts`.

---

## 🛠️ Procesadores y Parsers

### UnifiedFileProcessorV2

**Ubicación:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

**Características:**
- ✅ Validación Foreign Keys
- ✅ Agrupación automática por vehículo y fecha
- ✅ Detección de sesiones múltiples (1-62 por archivo)
- ✅ Correlación temporal de datos
- ✅ Validación de calidad de datos
- ✅ Métricas de performance

### RobustParsers

**Parsers disponibles:**

1. **RobustStabilityParser**
   - Valida 19 campos requeridos
   - Convierte mg → m/s² (dividir por 100)
   - Valida física: az ≈ 9.81 m/s² en reposo
   - Interpola timestamps a 10 Hz exactos

2. **RobustGPSParser**
   - Valida coordenadas (España: 36-44°N, -10 a 5°E)
   - Filtra velocidades > 200 km/h
   - Detecta saltos GPS > 1km
   - Interpola gaps < 10s
   - Usa Hora Raspberry (no GPS UTC)

3. **RobustRotativoParser**
   - Detecta cambios de estado (clave 0-5)
   - Correlaciona con GPS y estabilidad
   - Calcula tiempos por clave

---

## 📊 Post-Procesamiento Automático

Después de crear sesiones, el sistema automáticamente:

1. **Genera eventos de estabilidad**
   - Usa `EventDetectorWithGPS`
   - Calcula `turn_direction` (derecha, izquierda, frontal, recto)
   - Detecta 10 tipos de eventos (VUELCO_INMINENTE, FRENADA_BRUSCA, etc.)
   - Clasifica severidad por SI (GRAVE, MODERADA, LEVE)

2. **Calcula KPIs avanzados**
   - Tiempos por estado operacional
   - Distancias recorridas
   - Eventos por severidad
   - Métricas de calidad

3. **Invalida caché**
   - KPI cache
   - Sesiones cache
   - Eventos cache

---

## 🧪 Testing

### Test Manual

```bash
# 1. Autenticarse
curl -X POST http://localhost:9998/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@doback.com","password":"admin123"}'

# 2. Extraer token de la respuesta

# 3. Subir archivos
curl -X POST http://localhost:9998/api/upload-unified/unified \
  -H "Authorization: Bearer {TOKEN}" \
  -F "files=@test-files/ESTABILIDAD_DOBACK028_20251201.txt" \
  -F "files=@test-files/GPS_DOBACK028_20251201.txt" \
  -F "files=@test-files/ROTATIVO_DOBACK028_20251201.txt"

# 4. Verificar sesión creada
curl -X GET "http://localhost:9998/api/sessions?vehicleId=DOBACK028" \
  -H "Authorization: Bearer {TOKEN}"
```

### Test Automatizado

```typescript
// backend/src/test/integration/upload-to-events.test.ts
describe('Upload to Events Flow', () => {
  it('should process files and generate events with new fields', async () => {
    // 1. Upload files
    const response = await request(app)
      .post('/api/upload-unified/unified')
      .set('Authorization', `Bearer ${token}`)
      .attach('files', estabilidadBuffer, 'ESTABILIDAD_DOBACK028_20251201.txt')
      .attach('files', gpsBuffer, 'GPS_DOBACK028_20251201.txt')
      .attach('files', rotativoBuffer, 'ROTATIVO_DOBACK028_20251201.txt');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.sesionesCreadas).toBe(1);

    const sessionId = response.body.data.sessionIds[0];

    // 2. Verify events generated
    const events = await prisma.stability_events.findMany({
      where: { session_id: sessionId }
    });

    expect(events.length).toBeGreaterThan(0);

    // 3. Verify new fields
    const event = events[0];
    expect(event.turn_direction).toBeDefined();
    expect(['derecha', 'izquierda', 'frontal', 'recto']).toContain(event.turn_direction);
    expect(event.lateral_accel).toBeDefined();
    expect(event.longitudinal_accel).toBeDefined();
  });
});
```

---

## 📞 Soporte

**Documentación adicional:**
- [Flujo Completo del Sistema](FLUJO_COMPLETO_SISTEMA.md)
- [Guía de Campos Nuevos](CAMPOS_NUEVOS_GUIA.md)
- [Testing Manual](TESTING_MANUAL.md)

**Problemas comunes:**
- Ver `docs/TROUBLESHOOTING.md`
- Logs backend: `logs/backend_*.log`
- Logs ingesta: verificar warnings de validación en respuesta

---

**Versión del documento:** 1.0  
**Mantenido por:** Equipo DobackSoft  
**Última revisión:** 13 de enero de 2026
