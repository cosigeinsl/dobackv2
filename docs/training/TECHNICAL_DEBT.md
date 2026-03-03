# Training Module — Technical Debt

## Comparador de sesiones (TrainingComparatorPage)

**Estado:** No implementado. Documentado como deuda técnica.

**Descripción:** El módulo Training no incluye actualmente una página de comparación de sesiones (comparar dos sesiones del mismo alumno/ruta). El visor (`/training/viewer/:sessionId`) muestra una sola sesión.

**Requisitos si se implementa:**
- Ruta: `/training/comparator` o `/training/comparator/:sessionId1/:sessionId2`
- Acceso: solo `ADMIN_TRAINING` (no INSTRUCTOR)
- Layout: `TrainingLayout` (aislado del core)
- Misma pestaña (no `window.open`)
- Backend: endpoint para obtener métricas de múltiples sesiones en una sola llamada (o reutilizar endpoints existentes por sesión)

**Prioridad:** Baja. No bloquea MVP de producción.
