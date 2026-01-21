# 📋 PENDIENTE ACTUAL - DobackSoft

**Fecha:** 15 de Enero, 2026  
**Última actualización:** Tras implementación de informes avanzados para formación

---

## ✅ COMPLETADO RECIENTEMENTE

### Informes Avanzados para Formación
- ✅ Backend completo (`FormacionReportService.ts`)
- ✅ Endpoint `/api/formacion/reports/generate`
- ✅ Frontend hook y componente
- ✅ Integrado en VisorOperativoPage y ComparisonPage
- ✅ Generación Word funcional con métricas operativas
- ✅ Distribución por clave operativa

---

## ⚠️ PENDIENTE - INFORMES DE FORMACIÓN

### 🔴 Alta Prioridad (Mejoras de Funcionalidad)

#### 1. PDF Nativo
- **Estado:** ⚠️ Actualmente PDF usa Word como fallback
- **Ubicación:** `backend/src/services/FormacionReportService.ts:720`
- **TODO:** Implementar generación PDF nativa en backend usando `PDFService`
- **Esfuerzo:** Medio (1-2 semanas)
- **Impacto:** Alto - Los usuarios esperan PDF real, no Word renombrado

#### 2. Gráficas Embebidas en Word
- **Estado:** ⚠️ Las gráficas avanzadas no se incluyen en Word
- **Ubicación:** `backend/src/services/WordExportService.ts`
- **TODO:** Añadir generación de gráficas (SI, Roll/Pitch, Velocidad Angular) como imágenes embebidas
- **Esfuerzo:** Medio (1 semana)
- **Impacto:** Medio - Mejora significativa del valor del informe

#### 3. Mapas como Imágenes
- **Estado:** ⚠️ Los mapas GPS no se incluyen en Word
- **Ubicación:** `backend/src/services/WordExportService.ts`
- **TODO:** Capturar mapas como imágenes y embebidas en Word
- **Esfuerzo:** Medio (1 semana)
- **Impacto:** Medio - Visualización de rutas en informes

#### 4. Narrativas IA
- **Estado:** ⚠️ Las narrativas IA no se incluyen en informes
- **Ubicación:** `backend/src/services/FormacionReportService.ts`
- **TODO:** Integrar narrativas generadas por IA en el informe
- **Esfuerzo:** Bajo-Medio (3-5 días)
- **Impacto:** Medio - Añade valor analítico

#### 5. Análisis Comparativo Mejorado
- **Estado:** ⚠️ Análisis comparativo básico
- **Ubicación:** `backend/src/services/FormacionReportService.ts:calculateComparison`
- **TODO:** Mejorar sección comparativa con más detalles y análisis
- **Esfuerzo:** Bajo (2-3 días)
- **Impacto:** Bajo-Medio - Mejora incremental

---

## ⚠️ PENDIENTE - CÓDIGO

### 🔴 Media Prioridad

#### 1. Clasificación Descriptiva de Eventos
- **Estado:** ⚠️ Comentado en `EventDetectorWithGPS.ts`
- **Ubicación:** `backend/src/services/EventDetectorWithGPS.ts:214-220`
- **TODO:** Implementar completamente la clasificación descriptiva de eventos
- **Esfuerzo:** Bajo-Medio (3-5 días)
- **Impacto:** Medio - Mejora la descripción de eventos

#### 2. RotativoState desde Correlación
- **Estado:** ⚠️ Inicializado a 0, debería obtenerse de correlación
- **Ubicación:** `backend/src/services/EventDetectorWithGPS.ts:239`
- **TODO:** Obtener estado del rotativo desde correlación GPS/Rotativo
- **Esfuerzo:** Bajo (1-2 días)
- **Impacto:** Bajo - El campo existe pero no es crítico

---

## 🚀 PENDIENTE - ROADMAP ESTRATÉGICO

### 🔴 GATE - Requisito Previo (P0.0)

#### Performance & Observabilidad
- **Estado:** ⚠️ No implementado
- **Documentación:** `docs/ROADMAP-FUNCIONALIDADES-FUTURAS.md`
- **Descripción:** Sistema completo de métricas, logs, traces y alertas
- **Esfuerzo:** Alto (2-3 semanas)
- **Impacto:** Crítico - DEBE completarse ANTES de nuevas features
- **Componentes:**
  - Observabilidad completa (métricas, logs, traces)
  - Monitoring de performance
  - Alertas de sistema
  - Baseline establecido

### Funcionalidades Prioritarias (P0)

1. **P0.1: Sistema de Notificaciones en Tiempo Real**
   - Notificaciones push/email para alertas críticas
   - Esfuerzo: Medio (1-2 semanas)

2. **P0.2: Dashboard de Progreso y Tendencias**
   - Visualización de tendencias temporales
   - Esfuerzo: Medio (1-2 semanas)

3. **P0.3: Análisis Predictivo con ML**
   - Machine Learning para predicción de eventos
   - Esfuerzo: Alto (3-4 semanas)

4. **P0.4: API Pública Documentada**
   - Documentación OpenAPI completa
   - Esfuerzo: Bajo-Medio (1 semana)

---

## 📊 RESUMEN POR PRIORIDAD

### 🔴 Alta Prioridad (Hacer Pronto)
1. PDF Nativo para informes de formación
2. Gráficas embebidas en Word
3. Mapas como imágenes en Word

### 🟡 Media Prioridad (Mejoras Incrementales)
1. Narrativas IA en informes
2. Clasificación descriptiva de eventos
3. Análisis comparativo mejorado

### 🟢 Baja Prioridad (Nice to Have)
1. RotativoState desde correlación
2. Otras mejoras de UI/UX

### 🚀 Estratégico (Roadmap)
1. Performance & Observabilidad (GATE)
2. Sistema de Notificaciones
3. Dashboard de Progreso
4. Análisis Predictivo con ML

---

## ✅ ESTADO ACTUAL DEL SISTEMA

**Funcionalidad Core:** ✅ 100% Operativa
- ✅ Todos los módulos principales funcionando
- ✅ Informes básicos funcionando
- ✅ Informes avanzados de formación (Word) funcionando

**Mejoras Pendientes:** ⚠️ No bloqueantes
- La mayoría son mejoras incrementales
- El sistema es funcional sin ellas
- Se pueden implementar según prioridad de negocio

---

## 🎯 RECOMENDACIÓN INMEDIATA

### Próximos Pasos Sugeridos:

1. **Corto Plazo (1-2 semanas):**
   - Implementar PDF nativo para informes de formación
   - Añadir gráficas embebidas en Word

2. **Medio Plazo (1 mes):**
   - Mapas como imágenes
   - Narrativas IA en informes
   - Clasificación descriptiva de eventos

3. **Largo Plazo (Roadmap):**
   - Performance & Observabilidad (GATE)
   - Funcionalidades prioritarias del roadmap

---

**Última actualización:** 15 de Enero, 2026
