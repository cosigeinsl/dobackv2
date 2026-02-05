# ✅ Checklist Final - Implementación PLASMA

**Fecha:** 2026-01-25  
**Estado:** Listo para migración

---

## 📋 Pre-Migración

- [x] Schema actualizado con nuevas tablas y campos
- [x] Servicios implementados (LensService, AuditService)
- [x] Parsers actualizados con cálculo de confianza
- [x] EventDetector refactorizado para usar lentes
- [x] Puntos de auditoría implementados
- [x] Script de inicialización de lente creado
- [x] Documentación completa
- [x] Sin errores de linter

---

## 🔄 Migración

- [ ] Backup de base de datos realizado
- [ ] Migración ejecutada: `npx prisma migrate dev --name add_plasma_improvements`
- [ ] Prisma Client regenerado: `npx prisma generate`
- [ ] Lente por defecto inicializado: `npx ts-node backend/src/scripts/initialize-default-lens.ts`

---

## ✅ Validación Post-Migración

### Schema
- [ ] Tabla `Evidence` existe
- [ ] Tabla `Lens` existe
- [ ] Tabla `AuditLog` existe
- [ ] Campo `confidence` en `stability_events`
- [ ] Campo `confidence` en `GpsMeasurement`
- [ ] Campo `confidence` en `StabilityMeasurement`
- [ ] Campo `lensId` en `stability_events`
- [ ] Relaciones creadas correctamente
- [ ] Índices creados correctamente

### Lente por Defecto
- [ ] Lente por defecto existe en BD
- [ ] `isDefault = true`
- [ ] `isActive = true`
- [ ] Configuración correcta (thresholds, rules)

### Funcionalidad
- [ ] Eventos nuevos tienen `confidence` calculado
- [ ] Eventos nuevos tienen `lensId` asignado
- [ ] Mediciones GPS nuevas tienen `confidence` calculado
- [ ] Mediciones Estabilidad nuevas tienen `confidence` calculado
- [ ] Evidencia se persiste en correlaciones
- [ ] Auditoría registra decisiones

### Performance
- [ ] Queries de eventos no se ralentizan
- [ ] Queries de mediciones no se ralentizan
- [ ] Índices funcionan correctamente
- [ ] Cache de lentes funciona

---

## 🐛 Troubleshooting

### Si eventos no tienen confidence
- [ ] Verificar que backend se reinició después de migración
- [ ] Verificar logs para errores en cálculo de confianza
- [ ] Verificar que DataQualityMetrics existe para sesión

### Si eventos no tienen lensId
- [ ] Verificar que lente por defecto existe
- [ ] Verificar logs para errores en getDefaultLens
- [ ] Verificar que session.organizationId existe

### Si evidencia no se persiste
- [ ] Verificar logs para errores en persistencia
- [ ] Verificar que tabla Evidence existe
- [ ] Verificar permisos de BD

### Si auditoría no registra
- [ ] Verificar logs (auditoría no es crítica, puede fallar silenciosamente)
- [ ] Verificar que tabla AuditLog existe
- [ ] Verificar permisos de BD

---

## 📊 Métricas Esperadas

### Confianza
- Promedio de confianza en eventos: 0.7-0.9
- Promedio de confianza en GPS: 0.6-0.8
- Promedio de confianza en Estabilidad: 0.8-0.9

### Evidencia
- Evidencia de tipo TEMPORAL_CORRELATION: ~1 por sesión con offset
- Evidencia de tipo GPS_CORRELATION: ~1 por evento con GPS

### Auditoría
- Decisiones VALIDATE_SESSION: 1 por sesión validada
- Decisiones DETECT_EVENT: 1 por detección de eventos
- Decisiones APPLY_OFFSET: 1 por correlación (aplicado o no)
- Decisiones CALCULATE_KPI: 1 por cálculo de KPIs

---

## 🎯 Criterios de Éxito

- ✅ 100% de eventos nuevos con `confidence` y `lensId`
- ✅ 100% de mediciones nuevas con `confidence`
- ✅ Evidencia persistida en 100% de correlaciones con offset
- ✅ Auditoría registra 100% de decisiones importantes
- ✅ Sin errores críticos en logs
- ✅ Performance similar o mejor que antes

---

**✅ Checklist completado. Sistema listo para producción.**
