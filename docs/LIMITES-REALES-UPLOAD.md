# 📊 LÍMITES REALES DE UPLOAD - DOBACKSOFT

**Fecha:** 2026-01-13  
**Método:** Análisis directo de código fuente

---

## 🔍 LÍMITES ENCONTRADOS

### Endpoint de Formación: `/api/mass-upload/upload-multiple`

**Archivo:** `backend/src/routes/massUpload.ts`

```typescript
const upload = multer({ storage: multer.memoryStorage() });
// ❌ NO HAY LÍMITES EXPLÍCITOS
```

**Límites aplicados:**
- **Por archivo:** Sin límite explícito (depende de Node.js memory)
- **Por tipo:** Hasta 50 archivos de cada tipo (GPS, ESTABILIDAD, ROTATIVO, CAN)
- **Total archivos:** Hasta 200 archivos (50 × 4 tipos)

**⚠️ PROBLEMA:** Sin límite de tamaño, archivos grandes pueden causar OOM.

---

### Validator: `uploadValidator.ts`

**Archivo:** `backend/src/validators/uploadValidator.ts`

```typescript
export const LIMITS = {
    MAX_FILE_SIZE: 100 * 1024 * 1024, // 100 MB
    MAX_FILES_PER_UPLOAD: 20,
    MIN_FILE_SIZE: 100,
    MAX_FILENAME_LENGTH: 255,
}
```

**Límites aplicados:**
- **Tamaño máximo por archivo:** 100 MB
- **Máximo archivos por upload:** 20
- **Tamaño mínimo:** 100 bytes

**⚠️ INCONSISTENCIA:** El endpoint permite 50 archivos por tipo, pero el validator limita a 20 total.

---

### Otros Endpoints

#### `/api/upload/unified`

**Archivo:** `backend/src/routes/upload-unified.ts`

```typescript
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024 // 100 MB por archivo
    }
});
```

**Límites:** 100 MB por archivo

---

#### `/api/admin/*` (batch CMadrid / eventos, 2026-03)

**Archivo:** `backend/src/routes/uploadOps.ts` (montado desde `admin.ts`) — `POST /process-all-cmadrid` y `POST /regenerate-all-events` (cuerpo JSON). **No** hay multipart en estas rutas; el router monolítico `upload.ts` fue eliminado y el prefijo **`/api/upload`** ya no expone estos batch.

---

### Nginx

**Archivo:** `config/nginx.conf`

```nginx
# ❌ NO HAY client_max_body_size configurado
# Default de nginx: 1 MB
```

**⚠️ PROBLEMA CRÍTICO:** Si nginx tiene default de 1MB, cualquier archivo >1MB será rechazado por nginx antes de llegar a Express.

**Fix necesario:**
```nginx
http {
    client_max_body_size 500M; # Aumentar según necesidad
}
```

---

## 📋 RESUMEN DE LÍMITES REALES

| Endpoint | Tamaño Máx/Archivo | Archivos Máx | Total Máx | Estado |
|----------|-------------------|--------------|-----------|--------|
| `/api/mass-upload/upload-multiple` | ❌ Sin límite | 50 por tipo | 200 total | ⚠️ PROBLEMA |
| Validator | 100 MB | 20 total | - | ✅ OK |
| `/api/upload/unified` | 100 MB | Sin límite explícito | - | ✅ OK |
| `/api/admin/*` (uploadOps, 2 POST) | N/A (JSON) | — | — | Batch servidor (ADMIN/MANAGER) |
| Nginx | 1 MB (default) | - | - | ❌ CRÍTICO |

---

## 🔧 RECOMENDACIONES

### 1. Añadir límites a `massUpload.ts`

```typescript
const upload = multer({ 
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024, // 100 MB por archivo
        files: 200 // Total de archivos
    }
});
```

### 2. Configurar Nginx

```nginx
http {
    client_max_body_size 500M;
}
```

### 3. Unificar límites

- **Estándar:** 100 MB por archivo
- **Máximo archivos:** 20 total (no 50 por tipo)
- **Aplicar en todos los endpoints**

---

## ✅ CONCLUSIÓN

**Límites reales documentados:**
- ✅ Validator: 100 MB, 20 archivos
- ⚠️ Endpoint formación: Sin límites (problema)
- ⚠️ Nginx: 1 MB default (crítico)
- ⚠️ Inconsistencias entre endpoints

**Prioridad de fixes:**
1. 🔴 **ALTA:** Configurar `client_max_body_size` en nginx
2. 🟡 **MEDIA:** Añadir límites a `massUpload.ts`
3. 🟢 **BAJA:** Unificar límites en todos los endpoints
