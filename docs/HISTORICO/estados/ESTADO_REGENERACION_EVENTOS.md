# 📊 Estado: Regeneración de Eventos con Detección Frontal

## ✅ Progreso Actual

**Script en ejecución:** `backend/src/scripts/regenerar-datos-sesiones.ts`

- **Organización:** a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26
- **Total sesiones:** 206
- **Estado:** Procesando (puede tardar 30-60 minutos)

## 🔍 Verificación de Eventos Frontales

### Comando para verificar:

```bash
npx ts-node scripts/check_frontal_events.ts
```

### O consulta SQL directa:

```sql
-- Ver eventos frontales detectados
SELECT 
    type,
    severity,
    COUNT(*) as cantidad
FROM stability_events
WHERE type LIKE '%FRONTAL%'
GROUP BY type, severity
ORDER BY cantidad DESC;

-- Ver ejemplos recientes
SELECT 
    id,
    timestamp,
    type,
    severity,
    si,
    turn_direction
FROM stability_events
WHERE type LIKE '%FRONTAL%'
ORDER BY timestamp DESC
LIMIT 10;
```

## 📋 Condiciones para Detección Frontal

Los eventos frontales se detectan cuando:

1. **RIESGO_VUELCO_FRONTAL**: 
   - `SI > SIF` (el vuelco frontal es el riesgo mayor)
   - Requiere que `muestra.sif` esté disponible

2. **VUELCO_FRONTAL_CRITICO**:
   - `SIF < 0.17` (riesgo crítico según firmware)
   - Requiere que `muestra.sif` esté disponible

## ⚠️ Nota Importante

- Los eventos solo se detectan si **SI < 0.50** (hay severidad)
- Si `muestra.sif` es `null`, no se detectan eventos frontales
- La detección frontal es **adicional** a otros tipos de eventos

## 🎯 Próximos Pasos

1. **Esperar** a que termine la regeneración (206 sesiones)
2. **Verificar** eventos frontales con el script de verificación
3. **Revisar** en frontend si aparecen los nuevos tipos de eventos

---

**Última actualización:** Durante regeneración
