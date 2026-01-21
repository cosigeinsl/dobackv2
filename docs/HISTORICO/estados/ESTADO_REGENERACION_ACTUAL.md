# 📊 Estado Actual: Regeneración de Eventos

**Fecha:** 16 de enero de 2026, 8:36 AM

## ✅ Progreso

- **Sesiones procesadas:** 46/206 (22.3%)
- **Eventos totales:** 27,334
- **Eventos frontales detectados:** 0 (aún no se han detectado)
- **Estado:** Procesando en paralelo (3 sesiones simultáneas)

## 🔄 Proceso de Regeneración

El script está configurado para:
- ✅ Procesar 3 sesiones en paralelo (optimizado)
- ✅ Usar `EventDetectorWithGPS` (detector canónico)
- ✅ Incluir detección frontal (SIF)
- ✅ Incluir clasificación descriptiva
- ✅ Incluir estado del rotativo

## 📈 Estadísticas de Eventos

### Top 10 Tipos de Eventos:
1. DERIVA_PELIGROSA,ACELERACION_FUERTE - 14,848 (54.3%)
2. ACELERACION_FUERTE - 4,462 (16.3%)
3. DERIVA_PELIGROSA,ACELERACION_SEVERA,ZONA_INESTABLE - 1,857 (6.8%)
4. DERIVA_PELIGROSA,ACELERACION_SEVERA - 1,622 (5.9%)
5. DERIVA_PELIGROSA - 1,506 (5.5%)
6. ESTABILIDAD_BAJA - 690 (2.5%)
7. ACELERACION_SEVERA - 594 (2.2%)
8. DERIVA_PELIGROSA,ACELERACION_FUERTE,RIESGO_VUELCO - 520 (1.9%)
9. DERIVA_PELIGROSA,ACELERACION_SEVERA,RIESGO_VUELCO,ZONA_INESTABLE - 366 (1.3%)
10. DERIVA_PELIGROSA,ZONA_INESTABLE - 327 (1.2%)

## ⏱️ Tiempo Estimado

- **Tiempo transcurrido:** ~15 minutos (estimado)
- **Tiempo restante:** ~45-60 minutos (estimado)
- **Velocidad:** ~3 sesiones por minuto (con paralelismo)

## 🔍 Verificación de Eventos Frontales

Los eventos frontales se detectarán cuando:
- `SI > SIF` → `RIESGO_VUELCO_FRONTAL`
- `SIF < 0.17` → `VUELCO_FRONTAL_CRITICO`

**Nota:** Aún no se han detectado eventos frontales. Esto puede deberse a que:
1. Las sesiones procesadas hasta ahora no cumplen las condiciones
2. El campo `sif` no está disponible en esas sesiones
3. Las condiciones de detección son muy estrictas

## 📋 Comandos Útiles

### Monitorear progreso:
```bash
npx ts-node scripts/monitor_event_regeneration.ts
```

### Verificar eventos frontales:
```bash
npx ts-node scripts/check_frontal_events.ts
```

### Verificar casos potenciales:
```bash
npx ts-node scripts/check_frontal_potential.ts
```

### Continuar regeneración (si se detiene):
```bash
cd backend
npx ts-node src/scripts/regenerar-datos-sesiones.ts a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26 --force --only-events
```

## ⚠️ Notas Importantes

1. **El proceso puede tardar 1-2 horas** en completar las 206 sesiones
2. **No interrumpir** el proceso una vez iniciado
3. **Los eventos frontales** aparecerán cuando se procesen sesiones con condiciones adecuadas
4. **El script procesa en paralelo** para optimizar el tiempo

## 🎯 Próximos Pasos

1. ✅ Dejar el proceso corriendo hasta completar
2. ⏳ Verificar eventos frontales al finalizar
3. ⏳ Revisar clasificación descriptiva en los eventos
4. ⏳ Validar que el estado del rotativo se guarda correctamente

---

**Última actualización:** 16/1/2026, 8:36 AM
