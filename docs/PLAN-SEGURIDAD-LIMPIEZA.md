# 🛡️ PLAN DE SEGURIDAD PARA LIMPIEZA DEL DIRECTORIO

**Fecha:** 2026-01-15  
**Objetivo:** Limpiar y organizar sin romper ni eliminar nada importante  
**Enfoque:** Conservador, con verificaciones y backups

---

## 🔍 VERIFICACIÓN DE REFERENCIAS (COMPLETADA)

### **Scripts ACTIVOS que NO deben moverse sin actualizar referencias:**

#### ✅ **`subir.ps1`** - SCRIPT ACTIVO
**Estado:** ⚠️ **EN USO ACTIVO**  
**Referencias encontradas:**
- `docs/00-INICIO/COMO_SUBIR_A_GITHUB.md` - Lo menciona
- `docs/00-GENERAL/GUIA_COMPLETA_GIT_GITHUB.md` - Lo marca como **PRINCIPAL (USO DIARIO)**
- Múltiples referencias en documentación

**Decisión:** 
- ✅ **MANTENER en raíz** (es script de uso diario)
- O mover a `scripts/utils/` y actualizar TODAS las referencias

---

#### ✅ **`iniciardev.ps1`** - SCRIPT ACTIVO
**Estado:** ⚠️ **EN USO ACTIVO**  
**Referencias encontradas:**
- `scripts/README.md` - Lo menciona como script de desarrollo
- `scripts/utils/verificar-configuracion.ps1` - Lo referencia directamente (líneas 92, 101, 135)
- Múltiples documentos históricos lo mencionan

**Decisión:**
- ✅ **MANTENER en raíz** (es script de desarrollo activo)
- O mover a `scripts/utils/` y actualizar TODAS las referencias

---

#### ⚠️ **`daily_resp_fixed3.json`** - ARCHIVO EN USO
**Estado:** ⚠️ **USADO POR SCRIPT**  
**Referencias encontradas:**
- `backend/tmp-analyze-response.js` - Lo usa directamente (línea 8)

**Decisión:**
- ⚠️ **NO MOVER** sin actualizar el script que lo referencia
- O mover a `temp/` y actualizar `backend/tmp-analyze-response.js`

---

#### ⚠️ **`INSTRUCCIONES_RAPIDAS.txt`** - REFERENCIADO
**Estado:** ⚠️ **REFERENCIADO**  
**Referencias encontradas:**
- `MIGRATION_APLICADA_EXITOSAMENTE.txt` - Lo menciona (línea 54)

**Decisión:**
- ✅ Puede moverse a `docs/00-INICIO/` (solo actualizar referencia en `MIGRATION_APLICADA_EXITOSAMENTE.txt`)

---

### **Scripts que pueden moverse SEGURAMENTE:**

#### ✅ **Scripts de Reinicio/Detención** - Solo referenciados en docs históricos
- `REINICIAR_AHORA.ps1` - Solo docs históricos
- `REINICIAR_BACKEND_AHORA.ps1` - Solo docs históricos
- `DETENER_TODO_AHORA.ps1` - Solo docs históricos
- `LIMPIAR_CACHE_COMPLETO.ps1` - Solo docs históricos
- `DETENER_BUCLE_AHORA.bat` - Solo docs históricos

**Decisión:** ✅ **SEGURO MOVER** a `scripts/utils/`

---

#### ✅ **Scripts de Migración** - Solo referenciados en docs
- `APLICAR_MIGRATION.bat` - Referenciado en `INSTRUCCIONES_RAPIDAS.txt`
- `iniciar-postgresql.bat` - No encontrado en código activo

**Decisión:** ✅ **SEGURO MOVER** a `scripts/setup/` (actualizar referencia en `INSTRUCCIONES_RAPIDAS.txt`)

---

#### ✅ **Archivos JSON Temporales** - Solo uno en uso
- `daily_resp_fixed.json` - No referenciado
- `daily_resp_fixed2.json` - No referenciado
- `daily_resp_fixed3.json` - ⚠️ **USADO** por `backend/tmp-analyze-response.js`

**Decisión:**
- `daily_resp_fixed.json` y `daily_resp_fixed2.json` → ✅ **SEGURO MOVER** a `temp/`
- `daily_resp_fixed3.json` → ⚠️ **NO MOVER** o actualizar script primero

---

#### ✅ **Archivos de Texto** - Solo referenciados en docs
- `INSTRUCCIONES_RAPIDAS.txt` → ✅ **SEGURO MOVER** a `docs/00-INICIO/`
- `MIGRATION_APLICADA_EXITOSAMENTE.txt` → ✅ **SEGURO MOVER** a `docs/HISTORICO/`

---

## 📋 PLAN DE ACCIÓN SEGURO (POR FASES)

### **FASE 0: BACKUP Y VERIFICACIÓN** ⚠️ OBLIGATORIO

**Antes de hacer CUALQUIER cambio:**

1. **Crear backup de archivos a mover:**
   ```powershell
   # Crear carpeta de backup
   New-Item -ItemType Directory -Path "backups/pre-limpieza-$(Get-Date -Format 'yyyy-MM-dd')" -Force
   
   # Backup de scripts
   Copy-Item "REINICIAR_AHORA.ps1" "backups/pre-limpieza-*/"
   Copy-Item "REINICIAR_BACKEND_AHORA.ps1" "backups/pre-limpieza-*/"
   Copy-Item "DETENER_TODO_AHORA.ps1" "backups/pre-limpieza-*/"
   Copy-Item "LIMPIAR_CACHE_COMPLETO.ps1" "backups/pre-limpieza-*/"
   # ... etc
   ```

2. **Verificar que el sistema funciona:**
   ```powershell
   # Verificar que iniciar.ps1 funciona
   .\iniciar.ps1
   ```

3. **Crear lista de archivos a mover:**
   - Documentar cada archivo y su destino
   - Verificar referencias una última vez

---

### **FASE 1: MOVER SCRIPTS SEGUROS** ✅ SEGURO

**Solo scripts que NO están en uso activo:**

#### **1.1 Scripts de Reinicio/Detención → `scripts/utils/`**

**Archivos:**
- `REINICIAR_AHORA.ps1`
- `REINICIAR_BACKEND_AHORA.ps1`
- `DETENER_TODO_AHORA.ps1`
- `LIMPIAR_CACHE_COMPLETO.ps1`
- `DETENER_BUCLE_AHORA.bat`

**Proceso:**
1. ✅ Crear backup
2. ✅ Mover archivo
3. ✅ Verificar que no rompe nada
4. ⚠️ **NO actualizar referencias en docs históricos** (son históricos, no activos)

**Comando:**
```powershell
Move-Item "REINICIAR_AHORA.ps1" "scripts/utils/" -Force
Move-Item "REINICIAR_BACKEND_AHORA.ps1" "scripts/utils/" -Force
Move-Item "DETENER_TODO_AHORA.ps1" "scripts/utils/" -Force
Move-Item "LIMPIAR_CACHE_COMPLETO.ps1" "scripts/utils/" -Force
Move-Item "DETENER_BUCLE_AHORA.bat" "scripts/utils/" -Force
```

---

#### **1.2 Scripts de Migración → `scripts/setup/`**

**Archivos:**
- `APLICAR_MIGRATION.bat`
- `iniciar-postgresql.bat`

**Proceso:**
1. ✅ Crear backup
2. ✅ Mover archivo
3. ⚠️ **Actualizar referencia en `INSTRUCCIONES_RAPIDAS.txt`** (si se mueve)

**Comando:**
```powershell
Move-Item "APLICAR_MIGRATION.bat" "scripts/setup/" -Force
Move-Item "iniciar-postgresql.bat" "scripts/setup/" -Force
```

**Actualizar referencia:**
```powershell
# En INSTRUCCIONES_RAPIDAS.txt, cambiar:
#   APLICAR_MIGRATION.bat
# Por:
#   scripts/setup/APLICAR_MIGRATION.bat
```

---

#### **1.3 Archivos JSON Temporales → `temp/`**

**Archivos:**
- `daily_resp_fixed.json` ✅ SEGURO
- `daily_resp_fixed2.json` ✅ SEGURO
- `daily_resp_fixed3.json` ⚠️ **USADO** - Ver sección especial

**Proceso para los seguros:**
```powershell
Move-Item "daily_resp_fixed.json" "temp/" -Force
Move-Item "daily_resp_fixed2.json" "temp/" -Force
```

**Para `daily_resp_fixed3.json`:**
- **Opción A:** NO mover (dejar en raíz)
- **Opción B:** Mover y actualizar `backend/tmp-analyze-response.js`:
  ```javascript
  // Cambiar línea 8 de:
  const jsonPath = path.join(__dirname, '..', 'daily_resp_fixed3.json');
  // A:
  const jsonPath = path.join(__dirname, '..', '..', 'temp', 'daily_resp_fixed3.json');
  ```

---

#### **1.4 Archivos de Texto → `docs/`**

**Archivos:**
- `INSTRUCCIONES_RAPIDAS.txt` → `docs/00-INICIO/`
- `MIGRATION_APLICADA_EXITOSAMENTE.txt` → `docs/HISTORICO/`

**Proceso:**
```powershell
Move-Item "INSTRUCCIONES_RAPIDAS.txt" "docs/00-INICIO/" -Force
Move-Item "MIGRATION_APLICADA_EXITOSAMENTE.txt" "docs/HISTORICO/" -Force
```

**Actualizar referencia:**
- En `MIGRATION_APLICADA_EXITOSAMENTE.txt`, actualizar ruta a `INSTRUCCIONES_RAPIDAS.txt` si es necesario

---

### **FASE 2: DECISIONES SOBRE SCRIPTS ACTIVOS** ⚠️ REQUIERE DECISIÓN

#### **2.1 `subir.ps1` - Script de GitHub**

**Opciones:**

**Opción A: MANTENER en raíz** ✅ RECOMENDADO
- Es script de uso diario
- Fácil acceso desde raíz
- No requiere actualizar referencias

**Opción B: MOVER a `scripts/utils/`**
- Requiere actualizar:
  - `docs/00-INICIO/COMO_SUBIR_A_GITHUB.md`
  - `docs/00-GENERAL/GUIA_COMPLETA_GIT_GITHUB.md`
  - Cualquier otra referencia

**Recomendación:** ✅ **MANTENER en raíz** (es conveniente para uso diario)

---

#### **2.2 `iniciardev.ps1` - Script de desarrollo**

**Opciones:**

**Opción A: MANTENER en raíz** ✅ RECOMENDADO
- Es script de desarrollo activo
- Fácil acceso desde raíz
- No requiere actualizar referencias

**Opción B: MOVER a `scripts/utils/`**
- Requiere actualizar:
  - `scripts/utils/verificar-configuracion.ps1` (3 referencias)
  - `scripts/README.md`
  - Cualquier otra referencia

**Recomendación:** ✅ **MANTENER en raíz** (es conveniente para desarrollo)

---

#### **2.3 `validar-cambios.ps1` - Script de validación**

**Estado:** No encontrado en referencias activas  
**Decisión:** ✅ **SEGURO MOVER** a `scripts/utils/`

---

### **FASE 3: CARPETAS ANTIGUAS** ⚠️ REQUIERE DECISIÓN

#### **3.1 Aplicaciones Antiguas**

**Carpetas:**
- `DOBACK_GeneradorInformes_App/`
- `fire-truck-app-main/`
- `IncliGraph_V1._1_Pro/`
- `DobackSoft/` (duplicada)

**Opciones:**

**Opción A: MOVER a `docs/HISTORICO/apps-legacy/`** ✅ RECOMENDADO
- Preserva código histórico
- No elimina nada
- Organiza mejor

**Opción B: ELIMINAR**
- ⚠️ **Solo si estás 100% seguro que no se necesita**
- ⚠️ **Crear backup antes**

**Recomendación:** ✅ **MOVER a histórico** (no eliminar)

---

#### **3.2 Documentación Histórica**

**Carpetas:**
- `resumendoback/` → `docs/HISTORICO/analisis-cmadrid/`
- `tft/` → `docs/HISTORICO/formacion-tft/`
- `dossier/` → `docs/00-GENERAL/dossier/`

**Decisión:** ✅ **SEGURO MOVER** (solo reorganización)

---

#### **3.3 Análisis Temporales**

**Carpeta:**
- `analisis-exhaustivo-reportes/` → `temp/` o `docs/CALIDAD/reportes/`

**Decisión:** ✅ **SEGURO MOVER** a `temp/` (son CSV temporales)

---

## 🚨 REGLAS DE SEGURIDAD OBLIGATORIAS

### **ANTES de mover cualquier archivo:**

1. ✅ **Crear backup** en `backups/pre-limpieza-[fecha]/`
2. ✅ **Verificar referencias** con grep
3. ✅ **Probar que funciona** después de mover
4. ✅ **Actualizar referencias** si es necesario
5. ✅ **Documentar cambios** en este archivo

### **NUNCA hacer:**

1. ❌ **Eliminar sin backup**
2. ❌ **Mover sin verificar referencias**
3. ❌ **Mover scripts activos sin actualizar referencias**
4. ❌ **Mover archivos usados por código sin actualizar código**

### **SI algo se rompe:**

1. ✅ **Restaurar desde backup**
2. ✅ **Documentar el problema**
3. ✅ **Revisar referencias antes de reintentar**

---

## 📊 CHECKLIST DE SEGURIDAD

### **Antes de empezar:**
- [ ] Backup completo creado
- [ ] Sistema funciona correctamente (`.\iniciar.ps1`)
- [ ] Lista de archivos a mover documentada
- [ ] Referencias verificadas

### **Durante la limpieza:**
- [ ] Un archivo a la vez
- [ ] Verificar después de cada movimiento
- [ ] Actualizar referencias inmediatamente
- [ ] Documentar cada cambio

### **Después de la limpieza:**
- [ ] Sistema funciona correctamente
- [ ] Todos los scripts funcionan
- [ ] Referencias actualizadas
- [ ] Documentación actualizada

---

## 🎯 RESUMEN DE DECISIONES

### **✅ MOVER SEGURO (Fase 1):**
- Scripts de reinicio/detención → `scripts/utils/`
- Scripts de migración → `scripts/setup/`
- `daily_resp_fixed.json` y `daily_resp_fixed2.json` → `temp/`
- `INSTRUCCIONES_RAPIDAS.txt` → `docs/00-INICIO/`
- `MIGRATION_APLICADA_EXITOSAMENTE.txt` → `docs/HISTORICO/`
- `validar-cambios.ps1` → `scripts/utils/`

### **⚠️ DECIDIR (Fase 2):**
- `subir.ps1` → **RECOMENDACIÓN: MANTENER en raíz**
- `iniciardev.ps1` → **RECOMENDACIÓN: MANTENER en raíz**
- `daily_resp_fixed3.json` → **DECIDIR:** Mover y actualizar script, o mantener

### **✅ MOVER SEGURO (Fase 3):**
- Carpetas antiguas → `docs/HISTORICO/apps-legacy/`
- Documentación histórica → `docs/HISTORICO/`
- Análisis temporales → `temp/`

---

## 📝 PRÓXIMOS PASOS

1. **Revisar este plan** y confirmar decisiones
2. **Crear backup** completo
3. **Ejecutar Fase 1** (mover scripts seguros)
4. **Decidir sobre Fase 2** (scripts activos)
5. **Ejecutar Fase 3** (carpetas antiguas)
6. **Verificar que todo funciona**

---

**¿Procedo con la Fase 1 (mover scripts seguros)?**
