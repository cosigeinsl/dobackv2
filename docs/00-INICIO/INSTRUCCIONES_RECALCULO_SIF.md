# 📋 Instrucciones: Recálculo de SIF para Mediciones Existentes

## ⚠️ Importante

El script procesará **4.6 millones de mediciones**, lo cual puede tomar **varias horas** dependiendo de la capacidad de la base de datos.

## 🚀 Opción 1: Ejecutar en Segundo Plano (Recomendado)

```bash
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
npx ts-node scripts/recalculate_sif_for_existing_measurements.ts > logs/sif_recalculation.log 2>&1 &
```

El script mostrará progreso cada 10,000 mediciones procesadas.

## 🚀 Opción 2: Ejecutar Solo una Muestra (Para Pruebas)

Si quieres probar primero con una muestra pequeña, puedes modificar el script para limitar el número de mediciones:

```typescript
// En el script, cambiar:
LIMIT ${BATCH_SIZE}
// Por:
LIMIT ${Math.min(BATCH_SIZE, 10000)}  // Solo primeras 10,000
```

## 📊 Monitoreo del Progreso

El script muestra:
- Progreso cada 10,000 mediciones
- Total procesadas / Total a procesar
- Porcentaje completado
- Número de actualizaciones exitosas

## ⏱️ Tiempo Estimado

- **Velocidad aproximada:** ~50,000-100,000 mediciones/minuto
- **Tiempo total estimado:** 1-2 horas para 4.6 millones

## ✅ Verificación Post-Recálculo

Después de completar, ejecuta:

```bash
npx ts-node scripts/verify_sif_implementation.ts
```

Esto mostrará:
- Total de mediciones con SIF
- Estadísticas de SIF (min, max, promedio)
- Casos críticos (SIF < 0.17)
- Casos donde SI > SIF

## 🔄 Alternativa: Procesar Solo Sesiones Recientes

Si prefieres procesar solo sesiones recientes, puedes modificar el query para filtrar por fecha:

```sql
WHERE sif IS NULL
    AND ay IS NOT NULL
    AND az IS NOT NULL
    AND ABS(az) > 0.01
    AND timestamp > '2025-01-01'  -- Solo desde esta fecha
```

## ⚠️ Nota sobre Rendimiento

- El script usa lotes de 1,000 mediciones
- Actualiza usando CASE WHEN para eficiencia
- Puede pausarse y reanudarse (solo procesa mediciones sin SIF)

## 🛑 Detener el Proceso

Si necesitas detener el proceso:
- Presiona `Ctrl+C` en la terminal
- El script guardará el progreso hasta ese punto
- Puedes reanudar ejecutando el script nuevamente (solo procesará las que faltan)
