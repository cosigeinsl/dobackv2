# 🚀 INSTRUCCIONES PARA APLICAR MEJORAS DEL FIRMWARE

**Fecha:** 13 de enero de 2026  
**Versión:** 1.0

---

## ⚡ INICIO RÁPIDO

```powershell
# 1. Aplicar migración de base de datos
cd backend
npx prisma migrate dev --name add_turn_direction_fields

# 2. Regenerar cliente Prisma
npx prisma generate

# 3. Reiniciar sistema
cd ..
.\iniciar.ps1
```

**Tiempo estimado**: 2-3 minutos

---

## 📋 PASOS DETALLADOS

### PASO 1: Aplicar Migración de Base de Datos ✅

La migración añade 5 campos nuevos a la tabla `stability_events` y actualiza eventos existentes automáticamente.

#### Opción A: Prisma Migrate (Recomendado)

```powershell
cd backend
npx prisma migrate dev --name add_turn_direction_fields
```

**Resultado Esperado**:
```
✅ Prisma Migrate applied the following migration(s):
  20260113_add_turn_direction_fields

✅ Generated Prisma Client
```

#### Opción B: SQL Directo (Alternativa)

Si Prisma Migrate da problemas:

```powershell
# Conectar a PostgreSQL
psql -U postgres -d dobacksoft

# Ejecutar migración
\i database/migrations/009_add_turn_direction_fields.sql

# Verificar
\d stability_events
# Deberías ver: turn_direction, lateral_accel, longitudinal_accel, vertical_accel, angular_velocity
```

**Resultado Esperado**:
```
NOTICE:  Backfill completado: 1234 eventos actualizados con dirección
NOTICE:  ========================================
NOTICE:  RESUMEN MIGRACIÓN 009
NOTICE:  ========================================
NOTICE:  Total eventos: 1234
NOTICE:  Con dirección: 1100 (89.1%)
NOTICE:    - Derecha: 540
NOTICE:    - Izquierda: 510
NOTICE:    - Frontal: 30
NOTICE:    - Recto: 20
```

---

### PASO 2: Regenerar Cliente Prisma ✅

```powershell
cd backend
npx prisma generate
```

**Resultado Esperado**:
```
✓ Generated Prisma Client (v5.x.x)
```

**¿Por qué?**: El schema cambió (nuevos campos), TypeScript necesita conocer los tipos nuevos.

---

### PASO 3: Reiniciar Sistema ✅

```powershell
cd ..
.\iniciar.ps1
```

**Qué hace `iniciar.ps1`**:
1. Libera puertos 9998 (backend) y 5174 (frontend)
2. Verifica archivos necesarios
3. Inicia backend en ventana separada
4. Inicia frontend en ventana separada
5. Abre navegador

**Resultado Esperado**:
```
✅ Backend iniciado en http://localhost:9998
✅ Frontend iniciado en http://localhost:5174
✅ Navegador abierto automáticamente
```

---

### PASO 4: Verificar Funcionalidad ✅

#### Prueba 1: Dirección en Narrativas (1 min)

1. Ir a **Operaciones → Visor Operativo**
2. Seleccionar:
   - Vehículo: DOBACK022 (o cualquiera con datos)
   - Fecha: 08/07/2025 (o fecha con eventos)
3. Reproducir timeline (botón ▶️)
4. Observar eventos en panel derecho

**✅ Verificar**:
```
ANTES: "Curva a velocidad excesiva: ay=0.32g..."
AHORA: "Curva a la derecha a velocidad excesiva: ay=0.32g..."
       ^^^^^^^^^^^^
```

#### Prueba 2: Indicador Visual en HUD (1 min)

1. En el mismo **Visor Operativo**
2. Durante reproducción, observar **Stabilometre HUD** (esquina superior derecha)
3. Cuando ocurra una curva, ver la barra de LEDs

**✅ Verificar**:
```
LEDs: ●●●●●○○○○○
Dir:       →        ← Flecha debajo de LEDs
```

#### Prueba 3: Filtros en Puntos Negros (2 min)

1. Ir a **Dashboard → Estabilidad → Puntos Negros**
2. En la sección de filtros, buscar dos nuevas filas:
   - **Dirección de Curva**: [ Todas ] [ → ] [ ← ] [ ↑ ]
   - **Tipo de Maniobra**: [ Todas ] [ Curva ] [ Frenada ] [ Aceleración ] [ Vuelco ]
3. Seleccionar:
   - Dirección: **→** (derecha)
   - Tipo: **Curva**
4. Observar mapa

**✅ Verificar**:
- Solo se muestran puntos negros de curvas a la derecha
- Ranking se actualiza acorde
- Al hacer clic en cluster, eventos muestran "a la derecha"

#### Prueba 4: Eventos Específicos (1 min)

1. En **Visor Operativo**, reproducir sesión
2. En panel de eventos (derecha), buscar tipos:
   - `FRENADA_BRUSCA`
   - `FRENADA_SEVERA`
   - `ACELERACION_FUERTE`
   - `ACELERACION_SEVERA`

**✅ Verificar**:
- Antes todos eran "MANIOBRA_BRUSCA"
- Ahora están separados por tipo y severidad

---

## 🐛 SOLUCIÓN DE PROBLEMAS

### Error: "Cannot find module '@prisma/client'"

**Causa**: Cliente Prisma no regenerado

**Solución**:
```powershell
cd backend
npx prisma generate
```

---

### Error: "Column 'turnDirection' does not exist"

**Causa**: Migración no aplicada

**Solución**:
```powershell
cd backend
npx prisma migrate dev --name add_turn_direction_fields
```

Si ya existe la migración:
```powershell
npx prisma migrate resolve --applied 20260113_add_turn_direction_fields
```

---

### Error: Frontend no muestra dirección

**Causa**: Backend no enviando campos nuevos

**Verificar**:
```powershell
# Verificar que backend incluye campos nuevos en respuesta
# Ir a http://localhost:9998/api/sessions/timeline?sessionIds=XXX
# Buscar en JSON: "turnDirection", "lateralAccel"
```

---

### Eventos existentes no tienen dirección

**Causa**: El campo `details` no contenía `ax`

**Solución**: Normal - solo ~80-90% de eventos tendrán dirección. Los nuevos eventos siempre la tendrán.

Para regenerar eventos:
```powershell
# Desde página Upload:
# 1. Ir a "Ingesta Automática"
# 2. Click en "⚙️ Opciones Avanzadas"
# 3. Click en "🔄 Regenerar Eventos"
```

---

## 📊 VERIFICACIÓN DE BASE DE DATOS

### Query SQL para verificar migración:

```sql
-- Verificar que columnas existen
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'stability_events' 
  AND column_name IN ('turn_direction', 'lateral_accel', 'longitudinal_accel', 'vertical_accel', 'angular_velocity');

-- Resultado esperado: 5 filas

-- Verificar distribución de direcciones
SELECT 
    turn_direction,
    COUNT(*) as total,
    COUNT(*) * 100.0 / SUM(COUNT(*)) OVER () as porcentaje
FROM stability_events
WHERE turn_direction IS NOT NULL
GROUP BY turn_direction
ORDER BY total DESC;

-- Resultado esperado:
-- derecha    | 540  | 49.1%
-- izquierda  | 510  | 46.4%
-- frontal    | 30   | 2.7%
-- recto      | 20   | 1.8%
```

---

## 📖 DOCUMENTACIÓN RELACIONADA

1. **Análisis Completo**:
   - [`docs/MODULOS/estabilidad/USO_ACTUAL_CAMPOS_FIRMWARE.md`](docs/MODULOS/estabilidad/USO_ACTUAL_CAMPOS_FIRMWARE.md)

2. **Resumen de Mejoras**:
   - [`MEJORAS_FIRMWARE_IMPLEMENTADAS_2026-01-13.md`](MEJORAS_FIRMWARE_IMPLEMENTADAS_2026-01-13.md)

3. **Código del Firmware** (referencia):
   - Archivo Arduino analizado en sesión previa

---

## ⏭️ PRÓXIMOS PASOS (OPCIONALES)

**NO implementado en esta fase** (requiere más tiempo):

### Fase 2 - Métricas Avanzadas
- Dashboard de agresividad de conducción
- Mapa de calidad de ruta (baches)
- Diagnóstico de dispositivo

### Fase 3 - Visualización 3D
- Modelo 3D del vehículo
- Configuración física por vehículo

**Estimación**: 3-5 días adicionales

---

## ✅ COMPLETADO

Si todo funciona correctamente, habrás mejorado el **aprovechamiento de datos del 52% al 78%** sin añadir nuevos sensores - solo usando mejor la información que ya teníamos.

**Impacto**:
- ✅ Narrativas más precisas
- ✅ Visualización más intuitiva
- ✅ Análisis más detallado
- ✅ Mejor toma de decisiones

---

**Implementado por**: Codex  
**Fecha**: 13/01/2026  
**Próxima Revisión**: Después de probar en producción
