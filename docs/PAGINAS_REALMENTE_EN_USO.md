# 📄 Páginas Realmente en Uso - DobackSoft

**Fecha:** 15 de Enero, 2026  
**Estado:** ✅ **DOCUMENTADO**

> **Complementado por:** Para un inventario actualizado por ruta, estado funcional (Funcional/Parcial/Mock/No implementado), vista por rol (MANAGER vs ADMIN) y recomendaciones de mejoras, ver **[Análisis detallado de páginas y roles](00-GENERAL/ANALISIS-PAGINAS-Y-ROLES.md)**. Este documento se mantiene como referencia de pestañas y endpoints de las páginas principales; el análisis de estado y roles está centralizado en el documento enlazado.

---

## 🎯 PÁGINAS PRINCIPALES EN USO

### 1. 🏠 Panel de Control (Dashboard Principal)

**Ruta:** `/dashboard` o `/dashboard/panel`  
**Componente:** `UnifiedDashboard` → `NewExecutiveKPIDashboard`

**Pestañas incluidas:**
- **Estados & Tiempos** (Tab 0) - KPIs principales, métricas de actividad
- **Puntos Negros** (Tab 1) - `BlackSpotsTab` - Análisis de zonas críticas
- **Velocidad** (Tab 2) - `SpeedAnalysisTab` - Análisis de violaciones de velocidad
- **Claves Operacionales** (Tab 3) - `OperationalKeysTab`
- **Visor Operativo** (Tab 4) - `SessionsAndRoutesView` - **Sesiones y Recorridos**
- **Sistema de Alertas** (Tab 5)
- **Tracking de Procesamiento** (Tab 6)
- **Reportes** (Tab 7)
- **Documentación KPIs** (Tab 8)

**Archivos:**
- `frontend/src/pages/UnifiedDashboard.tsx`
- `frontend/src/components/kpi/NewExecutiveKPIDashboard.tsx`

**Funcionalidades:**
- KPIs ejecutivos
- Filtros globales (vehículo, fecha, parque)
- Exportación PDF
- TV Wall mode

---

### 2. 📍 Puntos Negros

**Ruta:** `/dashboard/puntos-negros` o Tab 1 del Panel de Control  
**Componente:** `BlackSpotsTab`

**Funcionalidades:**
- Mapa de calor con clustering
- Ranking de zonas críticas
- Filtros por severidad y rotativo
- Análisis de eventos de estabilidad agrupados

**Archivos:**
- `frontend/src/components/stability/BlackSpotsTab.tsx`
- `frontend/src/hooks/useUnifiedDataLoader.ts` (useBlackSpotsData)

**Endpoints:**
- `/api/hotspots/critical-points`
- `/api/hotspots/ranking`

---

### 3. 🚗 Velocidad

**Ruta:** `/dashboard/velocidad` o Tab 2 del Panel de Control  
**Componente:** `SpeedAnalysisTab`

**Funcionalidades:**
- Análisis de violaciones de velocidad
- Clasificación DGT (leve/grave)
- Límites de velocidad (Bomberos Madrid)
- Filtros por rotativo y tipo de vía
- Mapa con trazas GPS coloreadas

**Archivos:**
- `frontend/src/components/speed/SpeedAnalysisTab.tsx`
- `frontend/src/hooks/useUnifiedDataLoader.ts` (useSpeedData)

**Endpoints:**
- `/api/speed/violations`
- `/api/speed/critical-zones`

---

### 4. 📊 Sesiones y Recorridos

**Ruta:** `/dashboard/sesiones` o Tab 4 del Panel de Control  
**Componente:** `SessionsAndRoutesView`

**Funcionalidades:**
- Lista de sesiones con paginación
- Visualización de rutas GPS en mapa
- Timeline operativo con reproducción
- Narrativas IA
- Eventos de estabilidad y velocidad
- Exportación de rutas
- Botones de formación (comparar, guardar caso, evaluar)

**Archivos:**
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx`
- `frontend/src/components/sessions/DailyTimelineContainer.tsx`

**Endpoints:**
- `/api/telemetry-v2/sessions`
- `/api/sessions/timeline`
- `/api/sessions/daily-summary`

---

### 5. 🎓 Aplicación de Formación

**Ruta base:** `/formacion`  
**Layout:** `FormacionLayout`

**Páginas incluidas:**

#### 5.1. Visor Operativo
**Ruta:** `/formacion/visor`  
**Componente:** `VisorOperativoPage`

**Funcionalidades:**
- Timeline con reproducción animada
- Controles de velocidad
- Mapa GPS en tiempo real
- Métricas operativas
- Narrativas IA
- Vehículo 3D
- Botones: Guardar caso de estudio, Evaluar sesión

#### 5.2. Comparador Dual
**Ruta:** `/formacion/comparador`  
**Componente:** `ComparisonPage`

**Funcionalidades:**
- Dos visores operativos completos lado a lado
- Sincronización de reproducción
- Mapa compartido con ambas rutas
- HUDs de estabilidad independientes

#### 5.3. Estudiantes
**Ruta:** `/formacion/estudiantes`  
**Componente:** `EstudiantesPage`

**Funcionalidades:**
- CRUD de estudiantes
- Sistema de badges
- Progreso de estudiantes
- Certificados PDF

#### 5.4. Evaluaciones
**Ruta:** `/formacion/evaluaciones`  
**Componente:** `EvaluacionPage`

**Funcionalidades:**
- Historial de evaluaciones
- Progreso del alumno
- Estadísticas generales
- **Conectado con API** (`/api/evaluations`)

#### 5.5. Casos de Estudio
**Ruta:** `/formacion/casos`  
**Componente:** `CasosEstudioPage`

**Funcionalidades:**
- Guardar casos de estudio
- Filtros por tags
- Vista de favoritos

#### 5.6. Subida Manual
**Ruta:** `/formacion/subida`  
**Componente:** `SubidaManualPage`

**Funcionalidades:**
- Subida manual de archivos
- Procesamiento inmediato

**Archivos principales:**
- `frontend/src/components/formacion/FormacionLayout.tsx`
- `frontend/src/pages/formacion/VisorOperativoPage.tsx`
- `frontend/src/pages/formacion/ComparisonPage.tsx`
- `frontend/src/pages/formacion/EstudiantesPage.tsx`
- `frontend/src/pages/formacion/EvaluacionPage.tsx`
- `frontend/src/pages/formacion/CasosEstudioPage.tsx`
- `frontend/src/pages/formacion/SubidaManualPage.tsx`

**Login:**
- `/login-formacion` → `LoginFormacion`

---

## 📋 RESUMEN DE PÁGINAS EN USO

| # | Página | Ruta | Componente Principal | Estado |
|---|--------|------|---------------------|--------|
| 1 | **Panel de Control** | `/dashboard` | `NewExecutiveKPIDashboard` | ✅ En uso |
| 2 | **Puntos Negros** | `/dashboard/puntos-negros` | `BlackSpotsTab` | ✅ En uso |
| 3 | **Velocidad** | `/dashboard/velocidad` | `SpeedAnalysisTab` | ✅ En uso |
| 4 | **Sesiones y Recorridos** | `/dashboard/sesiones` | `SessionsAndRoutesView` | ✅ En uso |
| 5 | **Formación - Visor** | `/formacion/visor` | `VisorOperativoPage` | ✅ En uso |
| 6 | **Formación - Comparador** | `/formacion/comparador` | `ComparisonPage` | ✅ En uso |
| 7 | **Formación - Estudiantes** | `/formacion/estudiantes` | `EstudiantesPage` | ✅ En uso |
| 8 | **Formación - Evaluaciones** | `/formacion/evaluaciones` | `EvaluacionPage` | ✅ En uso |
| 9 | **Formación - Casos** | `/formacion/casos` | `CasosEstudioPage` | ✅ En uso |
| 10 | **Formación - Subida** | `/formacion/subida` | `SubidaManualPage` | ✅ En uso |

**Total:** 10 páginas principales en uso activo

---

## ⚠️ PÁGINAS NO PRINCIPALES (Opcionales/Admin)

Estas páginas existen pero **NO son las principales en uso**:

- `UnifiedEstabilidad` - `/estabilidad` (módulo separado, no principal)
- `UnifiedTelemetria` - `/telemetry` (módulo separado, no principal)
- `UnifiedAI` - `/ai` (módulo separado, no principal)
- `UnifiedGeofences` - `/geofences` (módulo separado, no principal)
- `UnifiedOperations` - `/operations` (módulo separado, no principal)
- `UnifiedReports` - `/reports` (módulo separado, no principal)
- `UnifiedAdmin` - `/admin` (solo ADMIN)
- `UnifiedVehicles` - `/vehicles` (gestión, no uso principal)

**Nota:** Estas páginas pueden existir pero el flujo principal del usuario es a través del Panel de Control y Formación.

---

## 🎯 FLUJO PRINCIPAL DEL USUARIO

### Usuario Regular (Manager/Operador)

1. **Login** → `/login`
2. **Panel de Control** → `/dashboard`
   - Ver KPIs (Estados & Tiempos)
   - Analizar Puntos Negros
   - Revisar Velocidad
   - Ver Sesiones y Recorridos
3. **Formación** (si aplica) → `/formacion/visor`

### Usuario Formación

1. **Login Formación** → `/login-formacion`
2. **Visor Operativo** → `/formacion/visor`
3. **Comparador** → `/formacion/comparador`
4. **Gestión** → Estudiantes, Evaluaciones, Casos

---

## ✅ CONCLUSIÓN

**Las 5 áreas principales en uso son:**

1. ✅ **Panel de Control** (Dashboard con todas las pestañas)
2. ✅ **Puntos Negros** (dentro del dashboard)
3. ✅ **Velocidad** (dentro del dashboard)
4. ✅ **Sesiones y Recorridos** (dentro del dashboard)
5. ✅ **Aplicación de Formación** (módulo completo)

**Todas estas páginas están implementadas y funcionando correctamente.**

---

**Última actualización:** 15 de Enero, 2026
