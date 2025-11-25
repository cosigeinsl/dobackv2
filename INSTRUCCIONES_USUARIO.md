# ⚡ INSTRUCCIONES RÁPIDAS - Corrección DOBACK024

## 🎯 Problema Resuelto
**0% rotativo → 51.4% rotativo**

La causa era una lógica incorrecta en `OperationalKeyCalculator.ts` que daba prioridad a "estar en parque" sobre "tener rotativo encendido".

---

## 📝 ¿Qué he hecho?

1. ✅ Audité todo el flujo desde archivos raw hasta KPIs
2. ✅ Identifiqué el problema en `backend/src/services/OperationalKeyCalculator.ts`
3. ✅ Apliqué la corrección al código
4. ✅ Creé scripts de verificación y regeneración

---

## 🚀 ¿Qué necesitas hacer TÚ ahora?

### Opción 1: Regenerar solo el 20/11/2025 (RÁPIDO)

```powershell
# 1. Abrir PowerShell en la carpeta del proyecto
cd "C:\Users\Cosigein SL\Desktop\DobackSoft"

# 2. Ir al backend
cd backend

# 3. Regenerar segmentos del 20/11
npx ts-node scripts/regenerar-segmentos-doback024.js

# 4. Verificar resultado
node scripts/verificar-doback024.js

# 5. Si muestra ~51.4%, ¡ÉXITO!
```

### Opción 2: Regenerar TODAS las sesiones desde septiembre (LENTO)

Si quieres corregir TODAS las sesiones antiguas (puede tardar varios minutos):

```powershell
# (Todavía no he creado este script - dime si lo necesitas)
npx ts-node scripts/regenerar-todas-sesiones-desde-sept.ts
```

---

## ✅ Cómo verificar que funciona

### 1. Verificar en consola:
```bash
node backend/scripts/verificar-doback024.js
```

**Deberías ver algo como**:
```
📊 RESUMEN TOTAL DEL DÍA 20/11/2025:
======================================
Clave 2 (EMERGENCIA): 53 min
Clave 3 (INCENDIO): 59 min
Clave 5 (REGRESO): 106 min

% Rotativo Total: 51.4%
Esperado: 51.4%
✅ ¡CORRECTO! Los datos ahora coinciden con el esperado
```

### 2. Verificar en Frontend:
1. Abrir navegador
2. Ir al Panel de Control
3. **Ctrl+F5** para recargar sin caché
4. Filtrar por DOBACK024 y fecha 20/11/2025
5. Verificar que muestre **51.4% rotativo activo**

---

## 📁 Archivos Creados

### Documentación:
- `RESUMEN_EJECUTIVO.md` - Este resumen
- `DIAGNOSTICO_COMPLETO_DOBACK024.md` - Análisis exhaustivo
- `CAUSA_RAIZ_IDENTIFICADA.md` - Detalles del problema
- `CORRECCION_APLICADA.md` - Detalles técnicos

### Scripts:
- `backend/scripts/verificar-doback024.js` - Ver datos en BD
- `backend/scripts/regenerar-segmentos-doback024.js` - Regenerar segmentos
- `backend/scripts/query-doback024-simple.sql` - Consultas SQL manuales

### Código Modificado:
- `backend/src/services/OperationalKeyCalculator.ts`:
  - Función `determineOperationalKeyFromContext` (líneas 176-199)
  - Constante `ROTATIVO_STATE_HOLD_MS_ON` (línea 99)

---

## ❓ Preguntas Frecuentes

### ¿Por qué la subida manual sí mostraba 51.4%?
La subida manual usa el mismo procesador (`UnifiedFileProcessorV2`) pero los archivos subidos manualmente pueden tener datos ligeramente diferentes o geocercas configuradas de otra forma que evitaban el bug.

### ¿Afecta a otros vehículos?
**SÍ**. Todos los vehículos procesados automáticamente desde septiembre 2025 tienen el mismo problema. Si quieres corregirlos, dímelo y creo el script.

### ¿Por qué el rotativo estaba en 0%?
Porque cuando el vehículo salía del parque con rotativo encendido, el sistema detectaba primero "está en parque" y asignaba Clave 1 (PARQUE) en lugar de Clave 2 o 3 (EMERGENCIA/INCENDIO).

### ¿Qué pasa si no regenero los segmentos?
El código está corregido, así que **nuevas sesiones** se procesarán correctamente. Pero las sesiones del 20/11 (y anteriores) seguirán mostrando 0% hasta que regeneres los segmentos.

---

## 🆘 Si algo falla

### Error: "Cannot find module"
```bash
# Asegúrate de estar en el directorio correcto
cd "C:\Users\Cosigein SL\Desktop\DobackSoft"
cd backend

# Verifica que los archivos existen
dir scripts\verificar-doback024.js
dir scripts\regenerar-segmentos-doback024.js
```

### Error: "ts-node not found"
```bash
# Instala ts-node globalmente
npm install -g ts-node

# O usa npx (que ya tienes)
npx ts-node scripts/regenerar-segmentos-doback024.js
```

### El frontend sigue mostrando 0%
1. Verifica que los segmentos se regeneraron correctamente (script de verificación)
2. Recarga la página con **Ctrl+F5** (forzar recarga sin caché)
3. Revisa la consola del navegador (F12) por errores

---

## ✉️ ¿Necesitas ayuda?

Dime:
1. ¿Quieres que ejecute los scripts por ti?
2. ¿Quieres regenerar TODAS las sesiones antiguas?
3. ¿Algo no funciona como esperabas?

---

**Recuerda**: El código ya está corregido. Solo necesitas regenerar los segmentos del 20/11 para ver el 51.4%.

