# 🚀 Guía de Migración - Mejoras PLASMA

**Fecha:** 2026-01-25  
**Versión:** 1.0

---

## 📋 Checklist Pre-Migración

- [ ] Backup de base de datos
- [ ] Verificar que no hay procesos activos usando la BD
- [ ] Revisar cambios en `prisma/schema.prisma`
- [ ] Verificar que Node.js y npm están actualizados

---

## 🔄 Paso 1: Migración de Base de Datos

```bash
# Desde la raíz del proyecto
cd "C:\Users\Cosigein SL\Desktop\DobackSoft"

# Ejecutar migración
npx prisma migrate dev --name add_plasma_improvements

# Regenerar Prisma Client
npx prisma generate
```

### Qué hace la migración:
1. Agrega campo `confidence` a `stability_events`
2. Agrega campo `confidence` a `GpsMeasurement`
3. Agrega campo `confidence` a `StabilityMeasurement`
4. Crea tabla `Evidence`
5. Crea tabla `Lens`
6. Agrega campo `lensId` a `stability_events`
7. Crea tabla `AuditLog`
8. Agrega relaciones entre modelos

---

## 🔧 Paso 2: Inicializar Lente por Defecto

```bash
# Ejecutar script de inicialización
npx ts-node backend/src/scripts/initialize-default-lens.ts
```

Este script crea el lente por defecto con los valores actuales del sistema si no existe.

---

## ✅ Paso 3: Verificación

### 3.1 Verificar Schema
```bash
npx prisma studio
```

Verificar que:
- Tabla `Evidence` existe
- Tabla `Lens` existe
- Tabla `AuditLog` existe
- Campo `confidence` en `stability_events`, `GpsMeasurement`, `StabilityMeasurement`
- Campo `lensId` en `stability_events`

### 3.2 Verificar Lente por Defecto
```sql
SELECT * FROM "Lens" WHERE "isDefault" = true;
```

Debe existir al menos un lente con `isDefault = true`.

### 3.3 Probar Procesamiento
1. Subir un archivo de prueba
2. Verificar que eventos nuevos tengan `confidence` y `lensId`
3. Verificar que mediciones nuevas tengan `confidence`
4. Verificar que se creen registros en `Evidence` y `AuditLog`

---

## 🔍 Paso 4: Validación de Datos

### 4.1 Verificar Confianza en Eventos
```sql
SELECT 
    COUNT(*) as total,
    COUNT(confidence) as con_confianza,
    AVG(confidence) as promedio_confianza,
    MIN(confidence) as min_confianza,
    MAX(confidence) as max_confianza
FROM stability_events
WHERE "timestamp" > NOW() - INTERVAL '1 day';
```

### 4.2 Verificar Confianza en Mediciones
```sql
-- GPS
SELECT 
    COUNT(*) as total,
    COUNT(confidence) as con_confianza,
    AVG(confidence) as promedio_confianza
FROM "GpsMeasurement"
WHERE "createdAt" > NOW() - INTERVAL '1 day';

-- Estabilidad
SELECT 
    COUNT(*) as total,
    COUNT(confidence) as con_confianza,
    AVG(confidence) as promedio_confianza
FROM "StabilityMeasurement"
WHERE "createdAt" > NOW() - INTERVAL '1 day';
```

### 4.3 Verificar Evidencia
```sql
SELECT 
    type,
    COUNT(*) as cantidad,
    AVG(confidence) as promedio_confianza
FROM "Evidence"
WHERE "createdAt" > NOW() - INTERVAL '1 day'
GROUP BY type;
```

### 4.4 Verificar Auditoría
```sql
SELECT 
    decision,
    COUNT(*) as cantidad,
    COUNT(DISTINCT "sessionId") as sesiones_unicas
FROM "AuditLog"
WHERE "when" > NOW() - INTERVAL '1 day'
GROUP BY decision
ORDER BY cantidad DESC;
```

---

## 🐛 Troubleshooting

### Error: "Column does not exist"
- **Causa:** Migración no se ejecutó correctamente
- **Solución:** Ejecutar `npx prisma migrate dev` nuevamente

### Error: "Lente no encontrado"
- **Causa:** Lente por defecto no se creó
- **Solución:** Ejecutar `npx ts-node backend/src/scripts/initialize-default-lens.ts`

### Eventos sin `confidence`
- **Causa:** Código antiguo aún en ejecución
- **Solución:** Reiniciar backend después de migración

### Performance lento
- **Causa:** Índices no creados
- **Solución:** Verificar que migración creó índices correctamente

---

## 📊 Métricas Post-Migración

### Esperado
- ✅ 100% de eventos nuevos con `confidence`
- ✅ 100% de mediciones nuevas con `confidence`
- ✅ Lente por defecto creado
- ✅ Evidencia persistida en correlaciones
- ✅ Auditoría registrando decisiones

### Monitoreo
- Revisar logs para errores de auditoría (no críticos)
- Verificar que confianza esté en rango [0.0, 1.0]
- Monitorear crecimiento de tablas `Evidence` y `AuditLog`

---

## 🔄 Rollback (Si es necesario)

Si necesitas revertir la migración:

```bash
# Revertir última migración
npx prisma migrate resolve --rolled-back add_plasma_improvements

# O restaurar desde backup
# (depende de tu método de backup)
```

**Nota:** El rollback eliminará los datos en las nuevas tablas y campos.

---

## 📝 Notas Importantes

1. **Backward Compatibility:** Los campos nuevos son opcionales, el código antiguo sigue funcionando
2. **Performance:** Los índices deberían mantener el rendimiento
3. **Auditoría:** No es crítica, si falla no bloquea operaciones
4. **Lentes:** Si no hay lente, se usa fallback con valores hardcodeados

---

**Migración completada exitosamente. Sistema listo para usar mejoras PLASMA.**
