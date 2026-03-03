# Valhalla: errores y manejo

**Objetivo:** Documentar causas del 400/5xx y el comportamiento correcto del sistema.

---

## 1. Causas de Valhalla 400

| Causa | Descripción |
|-------|-------------|
| Shape inválido | Puntos vacíos, coordenadas fuera de rango |
| Trace demasiado largo | Más de 500 puntos (downsampled) |
| Puntos fuera del grafo | Madrid PBF: puntos fuera de la zona |
| Formato malformado | JSON inválido en el request |

---

## 2. Comportamiento correcto (implementado)

**Antes (bug):** Valhalla 400 → `return null` → usamos OSM y si no hay excesos concluíamos "sin excesos".

**Después (corregido):**
- Valhalla 400/5xx → `valhallaFailed: true`
- En regenerar: si `valhallaFailed && episodios.length === 0` → **NO concluir "sin excesos"**
- Log: `⚠️ Valhalla falló (400/5xx): análisis incompleto, no concluir sin excesos`
- La sesión se marca como `sesionesSinViolaciones` pero **no se borran** violaciones existentes (deleteMany solo se ejecuta cuando hay episodios)

---

## 3. Debug en errores

Con `DEBUG_VALHALLA=true`, cuando Valhalla devuelve 400/5xx se loguea:
- `status`
- `errorBody` (primeros 1000 caracteres)
- `payloadShapeCount`
- `payloadFirstPoint`

---

## 4. Acciones recomendadas

1. **Revisar logs** cuando aparezca el warning de Valhalla fallido
2. **Verificar payload** (shape, puntos) en el log de debug
3. **Comprobar** que el PBF de Valhalla cubre la zona (Madrid)
4. **No asumir** que "sin excesos" es correcto cuando Valhalla falló
