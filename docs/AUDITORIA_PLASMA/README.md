# Auditoría DobackSoft para Extracción de Conceptos PLASMA

**Fecha:** 2026-01-25  
**Objetivo:** Documentar el flujo real de datos, puntos de decisión, y pérdida de evidencia para extraer conceptos universales de PLASMA

---

## Documentos Generados

### 1. Resumen Ejecutivo
**Archivo:** `RESUMEN_EJECUTIVO_AUDITORIA.md`

Resumen de alto nivel de los hallazgos principales:
- Flujos documentados
- Puntos de decisión identificados
- Pérdida de evidencia
- Mapeo DobackSoft → PLASMA
- Recomendaciones de extracción

**Leer primero si:** Quieres un resumen rápido de los hallazgos.

---

### 2. Auditoría Técnica Completa
**Archivo:** `AUDITORIA_TECNICA_DOBACKSOFT.md`

Documentación técnica exhaustiva con:
- Flujo real de datos (paso a paso con archivos y líneas de código)
- Puntos de decisión (umbrales, validaciones, transformaciones)
- Pérdida de evidencia (confianza calculada pero no persistida)
- Citas específicas de archivos y funciones

**Leer si:** Necesitas detalles técnicos específicos con código.

**Secciones:**
- Fase 1: Flujo Real de Datos
  - 1.1 Flujo de Ingesta (Archivo → Base de Datos)
  - 1.2 Flujo de Transformación (Mediciones → Eventos)
  - 1.3 Flujo de Agregación (Mediciones → KPIs)
  - 1.4 Flujo de Presentación (Backend → Frontend)
- Fase 2: Puntos de Decisión
  - 2.1 Decisiones Explícitas (con código)
  - 2.2 Decisiones Implícitas (sin evidencia explícita)
  - 2.3 Pérdida de Evidencia
- Fase 3: Mapeo DobackSoft → PLASMA
  - 3.1 Conceptos que Existen (Mapeo Directo)
  - 3.2 Conceptos que Faltan (Necesarios para PLASMA)

---

### 3. Mapa Conceptual PLASMA
**Archivo:** `MAPA_CONCEPTUAL_PLASMA.md`

Mapeo detallado de conceptos DobackSoft a entidades universales PLASMA:
- Tabla de mapeo completa
- Análisis detallado por concepto PLASMA (Trace, Fact, Event, Evidence, Timeline, Lens)
- Qué existe, qué falta, qué está implícito
- Mapeo propuesto con código TypeScript
- Recomendaciones de extracción

**Leer si:** Necesitas entender cómo mapear DobackSoft a PLASMA o qué falta para hacerlo universal.

**Secciones:**
- Tabla de Mapeo: Conceptos DobackSoft → PLASMA
- Análisis Detallado por Concepto PLASMA
  - Trace (Huella Temporal)
  - Fact (Hecho Observado)
  - Event (Evento Detectado)
  - Evidence (Evidencia)
  - Timeline (Línea Temporal)
  - Lens (Lente de Interpretación)
- Resumen: Qué Existe, Qué Falta, Qué Está Implícito
- Recomendaciones de Extracción para PLASMA

---

## Estructura de la Auditoría

```
docs/AUDITORIA_PLASMA/
├── README.md (este archivo)
├── RESUMEN_EJECUTIVO_AUDITORIA.md
├── AUDITORIA_TECNICA_DOBACKSOFT.md
└── MAPA_CONCEPTUAL_PLASMA.md
```

---

## Flujo de Lectura Recomendado

### Para Entender Rápidamente
1. `RESUMEN_EJECUTIVO_AUDITORIA.md` - Resumen de hallazgos
2. `MAPA_CONCEPTUAL_PLASMA.md` - Mapeo conceptual

### Para Implementar PLASMA
1. `AUDITORIA_TECNICA_DOBACKSOFT.md` - Detalles técnicos
2. `MAPA_CONCEPTUAL_PLASMA.md` - Recomendaciones de extracción
3. `RESUMEN_EJECUTIVO_AUDITORIA.md` - Puntos críticos

### Para Auditar Código Específico
1. `AUDITORIA_TECNICA_DOBACKSOFT.md` - Buscar archivo/función específica
2. Referencias cruzadas con código real

---

## Hallazgos Clave

### ✅ Lo que Existe (Parcial)
- **Trace:** `Session` y `operational_state_segments` (60% completo)
- **Fact:** Mediciones con datos (70% completo)
- **Event:** `stability_events` con tipo y severidad (65% completo)
- **Timeline:** Segmentos ordenados por timestamp (50% completo)

### ⚠️ Lo que Está Implícito
- **Lens:** Umbrales hardcodeados, no como entidad explícita
- **Evidence:** Se calcula confianza pero no se persiste como entidad

### ❌ Lo que Falta (Crítico)
- **Evidence explícita:** Tabla `Evidence` con relaciones
- **Auditoría de verdad:** Sistema de auditoría de decisiones
- **Lentes configurables:** Sistema explícito de lentes
- **Trazabilidad completa:** Relación explícita `Measurement → ArchivoSubido`

---

## Próximos Pasos

1. **Diseñar esquema PLASMA universal** basado en estos hallazgos
2. **Extraer núcleo neutral** de DobackSoft
3. **Formalizar conceptos implícitos** (Lens, Evidence)
4. **Agregar sistemas faltantes** (Auditoría, Trazabilidad completa)

---

## Notas Importantes

- ✅ **NO se modificó código** de DobackSoft
- ✅ **Solo se documentó** lo que existe en código real
- ✅ **Se citaron archivos y funciones** específicas
- ✅ **Se identificaron asunciones** de dominio vs conceptos universales

---

**Última actualización:** 2026-01-25
