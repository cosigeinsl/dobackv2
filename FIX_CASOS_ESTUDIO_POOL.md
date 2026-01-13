# 🔧 FIX: Error al crear Caso de Estudio

**Error Original:**
```
❌ Error creando caso de estudio: Cannot read properties of undefined (reading 'connect')
```

---

## 🐛 PROBLEMA IDENTIFICADO

El archivo `backend/src/routes/caseStudies.ts` estaba importando `pool` desde una ubicación incorrecta:

```typescript
// ❌ INCORRECTO (línea 19)
import { pool } from '../utils/db';
```

El archivo `utils/db.ts` solo exporta `prisma`, NO exporta `pool`.

---

## ✅ SOLUCIÓN APLICADA

### **1. Corregir importación en `caseStudies.ts`**

```typescript
// ✅ CORRECTO
import pool from '../config/database';
```

El `pool` de PostgreSQL está correctamente exportado desde `config/database.ts`.

### **2. Corregir instancia de Prisma en `EvaluationService.ts`**

**Antes:**
```typescript
// ❌ INCORRECTO - Crea nueva instancia (no usar)
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
```

**Después:**
```typescript
// ✅ CORRECTO - Usa singleton existente
import { prisma } from '../lib/prisma';
```

---

## 🧪 CÓMO PROBAR EL FIX

### **Paso 1: Verificar que el backend detectó los cambios**

Si usas `ts-node-dev` (modo desarrollo), debería recompilar automáticamente:

```powershell
# Ver logs del backend
Get-Content "logs\backend_*.log" -Tail 30 -Wait

# Deberías ver algo como:
# [INFO] Restarting: backend\src\routes\caseStudies.ts has been modified
# [INFO] Restarting: backend\src\services\EvaluationService.ts has been modified
```

**Si NO se reinicia automáticamente:**
```powershell
# Reiniciar backend manualmente
.\iniciar.ps1
```

### **Paso 2: Probar creación de Caso de Estudio**

1. **Abre el visor de formación:**
   ```
   http://localhost:5174/formacion/visor
   ```

2. **Selecciona vehículo y sesión**

3. **Click en 🔵 Guardar Caso**

4. **Rellena el formulario:**
   - Título: "Prueba Fix Pool"
   - Descripción: "Test de corrección de importación"
   - Tipo: Buena Práctica
   - Tags: test, fix

5. **Click en "Guardar"**

6. **Resultado esperado:**
   ```
   ✅ Caso de estudio guardado correctamente
   ```

### **Paso 3: Verificar en consola del navegador**

**Logs esperados (sin errores):**
```
📦 Guardando caso de estudio: {...}
✅ Caso guardado correctamente: {id: "...", title: "Prueba Fix Pool"}
```

**Si aún hay error, verás:**
```
❌ Error guardando caso de estudio: {...}
```

### **Paso 4: Verificar en base de datos**

```sql
-- Ver el caso creado
SELECT 
    id,
    title,
    description,
    type,
    tags,
    created_at
FROM case_studies
ORDER BY created_at DESC
LIMIT 5;
```

---

## 🔍 VERIFICACIÓN DEL POOL

Si quieres confirmar que el pool funciona correctamente:

```typescript
// En backend/src/config/database.ts

// El pool debería tener estos eventos registrados:
pool.on('connect', () => {
    logger.info('Connected to database');
});

pool.on('error', (err: Error) => {
    logger.error('Unexpected error on idle client', err);
});
```

**Test manual del pool:**

```typescript
// Crear archivo: backend/test-pool.ts
import pool from './src/config/database';

async function testPool() {
    try {
        const client = await pool.connect();
        const result = await client.query('SELECT NOW()');
        console.log('✅ Pool funciona:', result.rows[0]);
        client.release();
        await pool.end();
    } catch (error) {
        console.error('❌ Pool error:', error);
    }
}

testPool();
```

```powershell
# Ejecutar test
npx ts-node backend/test-pool.ts
```

---

## 🚨 SI EL ERROR PERSISTE

### **Error 1: Backend no reinicia**
```powershell
# Matar proceso manualmente y reiniciar
taskkill /F /IM node.exe
.\iniciar.ps1
```

### **Error 2: Pool undefined**
```powershell
# Verificar que database.ts exporta correctamente
Get-Content "backend\src\config\database.ts" | Select-String "export"

# Debería mostrar:
# export default pool;
```

### **Error 3: Variables de entorno**

Verifica que `backend/.env` tenga:
```env
DATABASE_URL="postgresql://usuario:contraseña@localhost:5432/dobacksoftv3"
```

### **Error 4: Prisma no conecta**

```powershell
cd backend
npx prisma db pull
npx prisma generate
```

---

## 📊 ARCHIVOS MODIFICADOS

1. ✅ **`backend/src/routes/caseStudies.ts`**
   - Línea 19: `import pool from '../config/database';`

2. ✅ **`backend/src/services/EvaluationService.ts`**
   - Líneas 16-17: `import { prisma } from '../lib/prisma';`

---

## ✅ CHECKLIST DE VERIFICACIÓN

- [ ] Backend recompilado automáticamente
- [ ] Logs del backend NO muestran errores de importación
- [ ] Modal "Guardar Caso" se abre correctamente
- [ ] Formulario se puede rellenar
- [ ] Al hacer submit, NO aparece error "Cannot read 'connect'"
- [ ] Mensaje de éxito aparece
- [ ] Caso aparece en base de datos

---

## 🎯 TESTING COMPLETO

### **Test 1: Crear Caso desde Sesión Completa**
```
1. Visor → Selecciona sesión
2. 🔵 Guardar Caso
3. Título: "Sesión Completa Test"
4. Tipo: Buena Práctica
5. ✅ Debería guardar sin errores
```

### **Test 2: Crear Caso con Tags Múltiples**
```
1. Visor → Selecciona sesión
2. 🔵 Guardar Caso
3. Tags: "emergencia, rotativo, curvas"
4. ✅ Debería guardar con todos los tags
```

### **Test 3: Ver Casos Creados**
```
1. Ve a /formacion/casos-estudio
2. ✅ Deberían aparecer los casos creados
3. Click en uno → ✅ Debería abrir detalles
```

---

## 📝 NOTAS ADICIONALES

### **¿Por qué falló?**

El servicio `CaseStudyService` usa `pg.Pool` (conexión directa a PostgreSQL), pero las rutas estaban intentando importar el pool desde `utils/db.ts`, que solo exporta el cliente de Prisma.

### **¿Por qué no usar Prisma para casos de estudio?**

El servicio ya estaba implementado con `pg.Pool` para ejecutar raw SQL y obtener mejor control sobre las queries complejas con arrays y filtros.

### **¿Es necesario cambiar a Prisma?**

No. Ambos enfoques son válidos. `pg.Pool` es perfectamente válido para casos complejos. Solo necesitaba la importación correcta.

---

## 🔄 MIGRACIÓN ALTERNATIVA (Opcional)

Si prefieres usar Prisma en lugar de `pg.Pool`, necesitarías:

1. Crear schema de Prisma para `case_studies`
2. Reescribir `CaseStudyService` con Prisma
3. Actualizar `caseStudies.ts` para no necesitar pool

**Pero NO es necesario.** El fix actual es suficiente y funcional.

---

**Fecha:** 2026-01-13 17:30  
**Archivos modificados:**
- `backend/src/routes/caseStudies.ts`
- `backend/src/services/EvaluationService.ts`

**Status:** ✅ **CORREGIDO Y LISTO PARA PROBAR**
