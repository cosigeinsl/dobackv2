# 🎓 Módulo de Formación - DobackSoft

> ⚠️ **Documentación histórica.** Este directorio describe una versión anterior del módulo (case-studies, evaluaciones, estudiantes). El **módulo actual** (Training: RFID, kiosk, rutas R1..R20, sesiones) está documentado en `docs/training/`.

Módulo especializado para la formación de conductores de vehículos de emergencia.

## 📋 Índice

1. [Visión General](#visión-general)
2. [Arquitectura](#arquitectura)
3. [Funcionalidades](#funcionalidades)
4. [APIs y Endpoints](#apis-y-endpoints)
5. [Componentes Frontend](#componentes-frontend)
6. [Base de Datos](#base-de-datos)
7. [Guías de Uso](#guías-de-uso)
8. [Troubleshooting](#troubleshooting)

---

## 🎯 Visión General

El módulo de formación es una aplicación especializada dentro de DobackSoft V3, diseñada para mejorar las habilidades de conducción de vehículos de emergencia mediante:

- ✅ Reproducción de misiones completas paso a paso
- ✅ Análisis de eventos de estabilidad y errores
- ✅ Casos de estudio guardables
- ✅ Evaluaciones con puntuación
- ✅ Comparación lado a lado de sesiones
- ✅ Sistema de gamificación

**Estado:** ✅ 89% Completo y Funcional

---

## 🏗️ Arquitectura

### Backend

**Rutas:**
- `/api/case-studies` - Gestión de casos de estudio
- `/api/evaluations` - Sistema de evaluaciones
- `/api/students` - Gestión de estudiantes

**Servicios:**
- `CaseStudyService` - Lógica de casos de estudio
- `EvaluationService` - Lógica de evaluaciones
- `StudentService` - Gestión de estudiantes

### Frontend

**Páginas:**
- `/formacion/visor` - Visor operativo
- `/formacion/casos-estudio` - Casos de estudio
- `/formacion/evaluaciones` - Evaluaciones
- `/formacion/estudiantes` - Gestión de estudiantes
- `/formacion/comparacion` - Comparador dual

**Componentes:**
- `FormacionLayout` - Layout principal
- `VisorOperativoPage` - Visualización de misiones
- `ComparisonPage` - Comparador de sesiones

---

## 📚 Funcionalidades

### 1. Visor Operativo
Reproducción temporal de misiones con timeline interactivo.

### 2. Casos de Estudio
Guardar y gestionar casos de estudio para formación.

### 3. Evaluaciones
Sistema de evaluación con puntuación y feedback.

### 4. Comparador Dual
Comparación lado a lado de dos sesiones.

---

## 🔗 APIs y Endpoints

Ver: [API-ENDPOINTS.md](API-ENDPOINTS.md)

---

## 🎨 Componentes Frontend

Ver: [COMPONENTES.md](COMPONENTES.md)

---

## 💾 Base de Datos

**Tablas:**
- `CaseStudy` - Casos de estudio guardados
- `Evaluation` - Evaluaciones realizadas
- `Student` - Información de estudiantes

Ver: [BASE-DATOS.md](BASE-DATOS.md)

---

## 📖 Guías de Uso

- [Guía para Bomberos](GUIA_USO_FORMACION_BOMBEROS.md) - Guía completa para usuarios
- [Guía del Visor](GUIA_VISOR_FORMACION.md) - Uso del visor operativo
- [Informe Final](INFORME_FINAL_FORMACION.md) - Informe completo del módulo

---

## 🔧 Troubleshooting

Ver: [TROUBLESHOOTING.md](TROUBLESHOOTING.md)

---

## 📚 Documentación Relacionada

### Documentos Principales
- [Revisión Completa del Módulo](REVISION_COMPLETA_MODULO_FORMACION.md) - Auditoría exhaustiva
- [Análisis Macro-Micro Completo](../ANALISIS-MACRO-MICRO-COMPLETO.md) - Análisis técnico completo
- [Auditoría Real Formación](../AUDITORIA-REAL-FORMACION.md) - Auditoría basada en código real

### Documentación Histórica
- Ver `../FORMACION-RAIZ/` para documentación de implementación histórica

---

**Última actualización:** 2026-01-15
