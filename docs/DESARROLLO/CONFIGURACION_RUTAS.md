# 📁 CONFIGURACIÓN DE RUTAS - WINDOWS vs UBUNTU

## 🎯 PROBLEMA

Las rutas de archivos son diferentes entre:
- **Windows (desarrollo)**: `C:\Users\Cosigein SL\Desktop\DobackSoft\backend\data\datosDoback\CMadrid`
- **Ubuntu (producción)**: `/home/doback/datosDoback/CMadrid/`

## ✅ SOLUCIÓN: Variables de Entorno

### **Configuración en el Servidor (Ubuntu)**

El archivo `.env` en `/root/dobacksoft/.env` debe contener:

```env
# Rutas de datos
DATA_DIR=/home/doback/datosDoback/CMadrid
INGESTION_DATA_FOLDER=/home/doback/datosDoback
```

### **Configuración en Windows (Desarrollo)**

El archivo `.env` en `backend/.env` puede contener (opcional):

```env
# Rutas de datos (opcional - usa rutas relativas por defecto)
# DATA_DIR=C:\Users\Cosigein SL\Desktop\DobackSoft\backend\data\datosDoback\CMadrid
# INGESTION_DATA_FOLDER=C:\Users\Cosigein SL\Desktop\DobackSoft\backend\data\datosDoback
```

**Nota:** Si no se define `DATA_DIR` en Windows, el sistema usa rutas relativas por defecto.

---

## 🔧 CONFIGURAR EN EL SERVIDOR

Ejecuta el script de configuración:

```bash
# En el servidor
bash /root/dobacksoft/scripts/utils/configurar-rutas-servidor.sh
```

O manualmente:

```bash
# Editar .env
nano /root/dobacksoft/.env

# Agregar o actualizar:
DATA_DIR=/home/doback/datosDoback/CMadrid
INGESTION_DATA_FOLDER=/home/doback/datosDoback

# Reiniciar backend
pm2 restart dobacksoft-backend
```

---

## 📝 USO EN EL CÓDIGO

### **Antes (❌ MAL - Hardcodeado):**
```typescript
const cmadridPath = path.join(__dirname, '../../data/datosDoback/CMadrid');
```

### **Después (✅ BIEN - Variable de entorno):**
```typescript
import { getCMadridPath } from '../config/paths';
const cmadridPath = getCMadridPath();
```

---

## 🗂️ FUNCIONES DISPONIBLES

En `backend/src/config/paths.ts`:

- `getDataDir()` - Ruta base de datos (CMadrid)
- `getCMadridPath()` - Ruta completa a CMadrid
- `getDatosDobackPath()` - Ruta base datosDoback (sin CMadrid)
- `getIngestionDataFolder()` - Carpeta de ingesta automática
- `getCMadridFilePath(relativePath)` - Construir ruta dentro de CMadrid
- `getDatosDobackFilePath(relativePath)` - Construir ruta dentro de datosDoback

---

## 🔍 VERIFICAR CONFIGURACIÓN

```bash
# En el servidor
source /root/dobacksoft/.env
echo $DATA_DIR
echo $INGESTION_DATA_FOLDER

# Verificar que las rutas existen
ls -la /home/doback/datosDoback/CMadrid
```

---

## ⚠️ IMPORTANTE

1. **NUNCA hardcodear rutas** en el código
2. **SIEMPRE usar** las funciones de `config/paths.ts`
3. **Verificar** que las rutas existen antes de usarlas
4. **Reiniciar backend** después de cambiar variables de entorno

---

## 📚 ARCHIVOS ACTUALIZADOS

- `backend/src/config/paths.ts` - Configuración centralizada
- `backend/src/config/env.ts` - Variables de entorno
- `backend/src/routes/upload.ts` - Usa `getCMadridPath()`
- `backend/src/services/IngestionService.ts` - Usa `getIngestionDataFolder()`
- `backend/src/services/BulkProcessingService.ts` - Usa `getDatosDobackPath()`

