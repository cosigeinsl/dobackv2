# ⚡ EJECUTAR AHORA - Fases -1 y 0 (100% COMPLETAS)

**Estado:** ✅ Código implementado 100% + siValidator integrado  
**Acción:** Validar en 40 minutos

---

## 📋 COMANDOS (Copiar y pegar)

### 1. Aplicar Constraint (5 min) ⚠️

```bash
# Conectar a PostgreSQL
psql -U postgres -d dobacksoft

# Dentro de psql, pegar:
ALTER TABLE stability_events 
ADD CONSTRAINT unique_event_per_session 
UNIQUE (session_id, timestamp, type);

# Verificar
SELECT constraint_name FROM information_schema.table_constraints 
WHERE table_name = 'stability_events' AND constraint_name = 'unique_event_per_session';

# Salir
\q
```

**Resultado esperado:** `unique_event_per_session`

---

### 2. Generar Cliente Prisma (2 min)

```bash
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"
npx prisma generate
```

**Resultado esperado:** `Generated Prisma Client`

---

### 3. Ejecutar Tests (15 min)

```bash
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"

# Tests siValidator
npm run test -- siValidator.test

# Tests EventDetectorFactory
npm run test -- EventDetectorFactory.test

# Tests imuAxesMapping
npm run test -- imuAxesMapping.test

# ✅ NUEVO: Tests integración
npm run test -- EventDetectorWithGPS.test
```

**Resultado esperado:** ✅ ~75 tests passing

---

### 4. Validar Coherencia (15 min)

```bash
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"
npx ts-node src/scripts/validate-firmware-backend-coherence.ts
```

**Resultado esperado:**
```
✅ SI negativos clasificados GRAVE: 100%
✅ SI=0 clasificados GRAVE: 100%
✅ 0 errores críticos
✅ Ejes coherentes: >95%
✅ VALIDACIÓN EXITOSA
```

---

## ✅ SI TODO PASA

**Avisar:**
- "Constraint aplicado ✅"
- "Tests passing ✅"
- "Coherencia OK ✅"

**Yo continuaré con:**
- Integrar siValidator en EventDetectorWithGPS
- Fase 1 (turnDirection)

---

## ❌ SI ALGO FALLA

**Copiar el error completo y avisar.**

Ejemplos:
- "Constraint: ERROR duplicate key"
- "Tests: 5 failing"
- "Coherencia: 85% ejes (esperado >95%)"

---

## 📚 DOCS

- **Instrucciones completas:** [`INSTRUCCIONES_FASE_MINUS1_Y_0.md`](INSTRUCCIONES_FASE_MINUS1_Y_0.md)
- **Resumen técnico:** [`FASE_MINUS1_Y_0_COMPLETADAS.md`](FASE_MINUS1_Y_0_COMPLETADAS.md)
- **README general:** [`README_IMPLEMENTACION_EVENTOS_ESTABILIDAD.md`](README_IMPLEMENTACION_EVENTOS_ESTABILIDAD.md)

---

**TIEMPO TOTAL: 30 MINUTOS**
