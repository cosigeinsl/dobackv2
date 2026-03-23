# 🏗️ DECISIONES ARQUITECTÓNICAS CLAVE - DOBACKSOFT

**Fecha:** 2026-01-15  
**Versión:** 1.0  
**Propósito:** Documentar decisiones arquitectónicas importantes para justificación técnica y onboarding

---

## 📋 ÍNDICE

1. [Formación sin Modelos Propios](#1-formación-sin-modelos-propios)
2. [Rutas Duplicadas (Legacy vs Unified)](#2-rutas-duplicadas-legacy-vs-unified)
3. [MUI + Tailwind Coexisten](#3-mui--tailwind-coexisten)
4. [Muchos Endpoints](#4-muchos-endpoints)

---

## 1. Formación sin Modelos Propios

### 🔍 Decisión

El módulo de Formación **NO tiene modelos propios** en Prisma. Utiliza modelos genéricos del sistema:
- `Session` - Para sesiones de formación
- `User` - Para estudiantes/instructores
- `Event` - Para eventos de formación
- `Report` - Para reportes de evaluación

### ✅ Justificación

1. **Evita Duplicidad**
   - No duplica lógica de sesiones
   - Reutiliza sistema de usuarios existente
   - Aprovecha sistema de eventos

2. **Consistencia de Datos**
   - Mismo modelo de datos para operaciones y formación
   - Facilita comparación entre sesiones operativas y formativas
   - Permite análisis unificado

3. **Simplicidad**
   - Menos modelos = menos complejidad
   - Menos relaciones = menos puntos de fallo
   - Menos migraciones = menos mantenimiento

4. **Flexibilidad**
   - Permite usar sesiones operativas como casos de estudio
   - Facilita comparación entre formación y operación real
   - Soporta análisis cruzado

### ⚠️ Limitaciones Conocidas

- No hay campos específicos de formación en modelos base
- Se usa `Session.type = TRAINING` para diferenciar
- Metadata adicional se almacena en JSON fields

### 📝 Implementación

```typescript
// Ejemplo: Crear sesión de formación
const trainingSession = await prisma.session.create({
  data: {
    type: SessionType.TRAINING,
    vehicleId: vehicle.id,
    userId: student.id,
    // ... otros campos genéricos
  }
});
```

### 🔄 Alternativas Consideradas

1. **Modelos Propios de Formación**
   - ❌ Rechazado: Duplicaría lógica
   - ❌ Rechazado: Aumentaría complejidad
   - ❌ Rechazado: Dificultaría comparación

2. **Extensión de Modelos Existentes**
   - ⚠️ Considerado: Más complejo de mantener
   - ✅ Elegido: Usar campos JSON para metadata específica

---

## 2. Rutas Duplicadas (Legacy vs Unified)

### 🔍 Decisión

Existen **rutas duplicadas** en el backend:
- Rutas legacy: `/api/stability`, `/api/telemetry`, etc.
- Rutas unified: `/api/unified/stability`, `/api/unified/telemetry`, etc.

### ✅ Justificación

1. **Migración Gradual**
   - Permite migrar clientes gradualmente
   - No rompe integraciones existentes
   - Facilita testing paralelo

2. **Compatibilidad Hacia Atrás**
   - APIs legacy siguen funcionando
   - Clientes antiguos no se rompen
   - Transición sin downtime

3. **Testing y Validación**
   - Permite comparar resultados
   - Facilita validación de nuevas APIs
   - Reduce riesgo de regresiones

### ⚠️ Estado Actual

- **Legacy:** En mantenimiento, no nuevas features
- **Unified:** Desarrollo activo, nuevas features
- **Plan:** Deprecar legacy en versión 4.0

### 📝 Plan de Migración

1. **Fase 1 (Actual):** Ambas coexisten
2. **Fase 2 (Q2 2026):** Marcar legacy como deprecated
3. **Fase 3 (Q3 2026):** Notificar a clientes
4. **Fase 4 (Q4 2026):** Remover legacy en v4.0

### 🔄 Alternativas Consideradas

1. **Migración Forzada**
   - ❌ Rechazado: Rompería clientes existentes
   - ❌ Rechazado: Alto riesgo

2. **Versionado de API**
   - ⚠️ Considerado: Más complejo
   - ✅ Elegido: Rutas separadas más simple

---

## 3. MUI + Tailwind Coexisten

### 🔍 Decisión

El frontend usa **Material-UI (MUI) y Tailwind CSS simultáneamente**:
- Componentes legacy: MUI
- Componentes nuevos: Tailwind
- Algunos componentes: Mixto

### ✅ Justificación

1. **Evolución Histórica**
   - Proyecto comenzó con MUI
   - Migración gradual a Tailwind
   - No es viable reescribir todo

2. **Ventajas de Cada Uno**
   - **MUI:** Componentes complejos (tables, dialogs)
   - **Tailwind:** Estilos personalizados, diseño moderno
   - **Coexistencia:** Lo mejor de ambos

3. **Pragmatismo**
   - Reescribir todo sería costoso
   - Migración gradual es más seguro
   - Permite aprender de ambos

### ⚠️ Limitaciones Conocidas

- Puede haber conflictos de estilos
- Bundle size mayor (ambas librerías)
- Curva de aprendizaje para desarrolladores

### 📝 Guías de Uso

**Usar MUI para:**
- Tablas complejas
- Dialogs y modals
- Formularios complejos
- Componentes de Material Design

**Usar Tailwind para:**
- Layouts y contenedores
- Estilos personalizados
- Componentes nuevos
- Diseño moderno

**Evitar:**
- Mezclar estilos en el mismo componente
- Sobrescribir estilos de MUI con Tailwind
- Crear dependencias circulares

### 🔄 Plan de Migración

1. **Actual:** Coexistencia
2. **Futuro:** Migrar gradualmente a Tailwind
3. **Largo plazo:** MUI solo para componentes complejos

---

## 4. Muchos Endpoints

### 🔍 Decisión

El sistema tiene **~754 endpoints** distribuidos en **115 archivos de rutas**.

### ✅ Justificación

1. **Modularidad**
   - Cada módulo tiene sus endpoints
   - Separación clara de responsabilidades
   - Facilita mantenimiento

2. **Especialización**
   - Endpoints específicos para cada funcionalidad
   - No "god endpoints" que hacen todo
   - API más clara y predecible

3. **Evolución Orgánica**
   - Sistema ha crecido con el tiempo
   - Nuevas features = nuevos endpoints
   - Refleja complejidad real del dominio

4. **Separación de Concerns**
   - Upload tiene sus endpoints
   - KPIs tienen sus endpoints
   - Formación tiene sus endpoints
   - Cada área es independiente

### ⚠️ Percepción Externa

- **Para CTO/Auditoría:** ✅ Perfecto, muestra modularidad
- **Para Inversores:** ⚠️ Puede parecer complejo
- **Para Documentación:** ⚠️ Necesita clasificación

### 📝 Clasificación de Endpoints

**Públicos (API Externa):**
- `/api/auth/*` - Autenticación
- `/api/vehicles/*` - Gestión de vehículos
- `/api/sessions/*` - Gestión de sesiones
- `/api/reports/*` - Generación de reportes

**Internos (Uso del Sistema):**
- `/api/dashboard/*` - Dashboard interno
- `/api/kpis/*` - Cálculo de KPIs
- `/api/processing/*` - Procesamiento interno

**Batch/Procesamiento:**
- `/api/upload-unified/*`, `/api/mass-upload/*`, `/api/uploads/*`, `/api/ingestion/*` - Subida e ingesta (producto)
- `/api/admin/process-all-cmadrid`, `/api/admin/regenerate-all-events` - Batch servidor (vía `uploadOps` + `admin.ts`)
- `/api/processing/*` - Procesamiento asíncrono
- `/api/bulk/*` - Operaciones masivas

**Debug/System:**
- `/api/debug/*` - Endpoints de debug
- `/api/health/*` - Health checks
- `/api/system/*` - Estado del sistema

### 🔄 Alternativas Consideradas

1. **Menos Endpoints, Más Parámetros**
   - ❌ Rechazado: Endpoints "god" son difíciles de mantener
   - ❌ Rechazado: Menos claro y predecible

2. **GraphQL**
   - ⚠️ Considerado: Más complejo de implementar
   - ✅ Elegido: REST es más simple y suficiente

---

## 🎯 PRINCIPIOS ARQUITECTÓNICOS GENERALES

### 1. Pragmatismo sobre Pureza
- Elegimos soluciones que funcionan sobre soluciones "perfectas"
- Migración gradual sobre reescritura completa
- Compatibilidad sobre breaking changes

### 2. Modularidad sobre Monolitos
- Cada módulo es independiente
- Endpoints separados por funcionalidad
- Servicios especializados

### 3. Evolución sobre Revolución
- Cambios graduales
- Compatibilidad hacia atrás
- Testing paralelo

### 4. Reutilización sobre Duplicación
- Modelos genéricos cuando es posible
- Servicios compartidos
- Componentes reutilizables

---

## 📋 CONCLUSIÓN

Estas decisiones arquitectónicas fueron tomadas considerando:
- ✅ **Pragmatismo:** Soluciones que funcionan
- ✅ **Evolución:** Migración gradual
- ✅ **Modularidad:** Separación de concerns
- ✅ **Reutilización:** Evitar duplicidad

**No son errores, son decisiones conscientes** que balancean:
- Complejidad vs Simplicidad
- Nuevo vs Legacy
- Ideal vs Real

---

**Última actualización:** 2026-01-15  
**Mantenedor:** Equipo de Arquitectura DobackSoft  
**Próxima revisión:** 2026-04-15
