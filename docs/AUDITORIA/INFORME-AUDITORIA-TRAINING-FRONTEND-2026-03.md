# Informe de auditoría: Módulo Training (Frontend)
## DobackSoft (StabilSafe V3)

**Fecha:** 2026-03-23  
**Alcance:** Capa frontend completa del módulo Training (formación bomberos)  
**Revisor:** Análisis técnico integral desde cero

---

## 1. Resumen ejecutivo

El módulo Training tiene una base sólida: auth separada (TrainingAuthContext), rutas coherentes, uso consistente de `config/api.ts` y diseño unificado con design tokens. Se encontraron **4 hallazgos P0**, **7 P1** y **8 P2** que afectan flujos, UX y mantenibilidad.

| Categoría            | Estado | Notas                              |
|----------------------|--------|------------------------------------|
| config/api.ts        | ✅ OK  | Sin URLs hardcodeadas de backend   |
| Logger vs console.log| ✅ OK  | Sin console.log en Training        |
| TypeScript estricto  | ✅ OK  | Sin `: any` explícito               |
| Flujos Kiosk/Student | ✅ OK  | Funcionales                        |
| Flujos Instructor    | ✅ OK  | Funcionales                        |
| Flujos Admin        | ⚠️ Parcial | Problemas de UX y navegación |
| Accesibilidad       | ⚠️ Parcial | Áreas de mejora                    |
| Código muerto       | ⚠️ Sí | TrainingSidebar, RolloverSimulationPage |

---

## 2. Hallazgos por archivo

### 2.1 Core: Auth, rutas, layout

#### `frontend/src/contexts/TrainingAuthContext.tsx`
- **Estado:** ✅ Cumple reglas
- **Observaciones:**
  - Usa `logger` correctamente (líneas 199, 231)
  - `loadFromStorage` en catch no registra errores (líneas 81–83): podría usar `logger.debug` para diagnóstico
- **Acciones:** Ninguna obligatoria

#### `frontend/src/components/PrivateTrainingRoute.tsx`
- **Estado:** ✅ Cumple
- **Observaciones:** `CircularProgress` tiene `aria-label="Cargando"` ✅
- **Acciones:** Ninguna

#### `frontend/src/pages/training/TrainingLayout.tsx`
- **Estado:** ⚠️ Problema de navegación
- **Hallazgo P1:** `onBack` siempre navega a `/training/instructor/students` (línea 86). Cuando el usuario ADMIN está en `/training/admin/routes` o similar, "Volver" lo lleva a Alumnos en vez de a la sección admin.
- **Recomendación:** Contexto de navegación según ruta: si `pathname.startsWith('/training/admin')`, volver a `/training/admin/routes`; en resto, mantener `/training/instructor/students`.

#### `frontend/src/pages/training/designTokens.ts`
- **Estado:** ✅ OK
- **Observaciones:** Sistema de diseño coherente y reutilizado

#### `frontend/src/routes.tsx`
- **Estado:** ✅ Rutas Training correctas
- **Observaciones:**
  - `RolloverSimulationPage` no está expuesta en rutas (archivo existe, ruta no)
  - Todas las rutas admin usan `PrivateTrainingRoute` correctamente

---

### 2.2 Páginas: Kiosk, Student

#### `frontend/src/pages/training/KioskPage.tsx`
- **Estado:** ✅ Cumple
- **Observaciones:** TextField con `aria-label` (línea 182), usa TRAINING_ENDPOINTS

#### `frontend/src/pages/training/StudentPage.tsx`
- **Estado:** ⚠️ URL fallback
- **Hallazgo P2:** Línea 239: `href={runningSession.routeUrl || 'https://maps.google.com'}`. Fallback hardcodeado aceptable para UX; considerar constante en config si se centraliza.
- **Observaciones:** Cards de rutas sin `aria-label` para estado (DONE, PENDING, etc.)

---

### 2.3 Páginas: Instructor

#### `frontend/src/pages/training/instructor/StudentsListPage.tsx`
- **Estado:** ✅ Cumple
- **Observaciones:** Tabla y cards responsive, filtros touch-friendly (44px)

#### `frontend/src/pages/training/instructor/StudentDetailPage.tsx`
- **Estado:** ✅ Cumple
- **Observaciones:** `PageHeader` con `hideBack` (el header de TrainingLayout ya tiene Volver)

#### `frontend/src/pages/training/instructor/SessionDetailPage.tsx`
- **Estado:** ✅ Cumple
- **Observaciones:** Invalidación con confirmación "ENTENDIDO" (case-insensitive en SessionDetailPage vs exacto en StudentDetailPage; SessionDetailPage mejora UX)

---

### 2.4 Páginas: Admin

#### `frontend/src/pages/training/admin/AdminUploadPage.tsx`
- **Estado:** ⚠️ Problemas
- **Hallazgo P0:** Líneas 101–105: `if (user?.role !== 'ADMIN_TRAINING') { navigate(...); return null; }`. El `navigate` es asíncrono; el componente puede renderizar `null` un instante antes del redirect y provocar flash. Además, se ejecuta en cada render, no solo en mount.
- **Recomendación:** Mover la comprobación a un `useEffect` con `[user, navigate]` y mostrar un loader mientras se redirige, o usar un guard de ruta.
- **Hallazgo P2:** Línea 132: FormData usa `Authorization: Bearer ${token}` directamente en vez de `createTrainingAuthHeaders(token)`. Funciona, pero rompe el patrón del resto de requests.
- **Observaciones:** Usa `logger` correctamente

#### Todas las páginas Admin (Routes, Kiosks, Rfid, Unassigned, AuditLog, ExamConfig, Users)
- **Estado:** ⚠️ Patrón repetido
- **Hallazgo P1:** Guard de rol duplicado en cada página con `useEffect` + `navigate`. Si un INSTRUCTOR accede por URL directa a `/training/admin/routes`, se redirige tras un breve render.
- **Recomendación:** Centralizar en un componente `AdminTrainingRoute` que envuelva las rutas admin y haga el guard una sola vez.

---

### 2.5 Páginas: Viewer

#### `frontend/src/pages/training/TrainingSessionViewer.tsx`
- **Estado:** ⚠️ URLs externas
- **Hallazgo P2:** Líneas 34–36: Leaflet usa URLs CDN hardcodeadas (`cdnjs.cloudflare.com`, `openstreetmap.org`). Son recursos externos estándar; podría añadirse `MAP_TILE_URL` y `LEAFLET_ICON_URLS` en `config/api.ts` o en un módulo de mapas si se quiere unificar.
- **Observaciones:** OSM tiles y Leaflet icons son estándar; no afecta la regla de "no hardcodear URLs de backend"

#### `frontend/src/pages/training/TrainingViewerPage.tsx`
- **Estado:** ✅ OK
- **Observaciones:** Wrapper simple; `TrainingSessionViewer` usa `useParams` para `sessionId` desde la ruta `/training/viewer/:sessionId` ✅

---

### 2.6 Layout: Header, Sidebar, PageHeader

#### `frontend/src/pages/training/layout/TrainingHeader.tsx`
- **Estado:** ✅ OK
- **Observaciones:** Nav por iconos, Tooltips, diseño touch-friendly

#### `frontend/src/pages/training/layout/TrainingSidebar.tsx`
- **Estado:** ❌ Código muerto
- **Hallazgo P0:** `TrainingSidebar` no se importa ni usa en ningún archivo. `TrainingLayout` usa solo `TrainingHeader` con navegación por iconos. El sidebar está definido pero nunca renderizado.
- **Acciones:** Eliminar `TrainingSidebar.tsx` o integrarlo en el layout si se desea navegación lateral en desktop.

#### `frontend/src/pages/training/components/PageHeader.tsx`
- **Estado:** ✅ OK
- **Observaciones:** Algunas páginas admin usan `hideBack` porque el header de layout ya ofrece Volver

---

### 2.7 Hooks

#### `useTrainingSessionDetail`, `useTrainingStudentDetail`, `useTrainingSessionExam`, `useTrainingStudents`
- **Estado:** ✅ Cumplen
- **Observaciones:**
  - Todos usan `TRAINING_ENDPOINTS` y `createTrainingAuthHeaders`
  - React Query con `staleTime: 30 * 1000` adecuado
  - `useTrainingSessionDetail` en `fetchAuditLog` construye query string correctamente

---

### 2.8 Configuración y estilos

#### `frontend/src/config/api.ts`
- **Estado:** ✅ Cumple
- **Observaciones:** `TRAINING_ENDPOINTS` completo; `trainingFetch` con timeout y retry; `createTrainingAuthHeaders` disponible

#### `frontend/src/styles/training-layout.css`
- **Estado:** ✅ OK
- **Observaciones:** focus-visible para accesibilidad (líneas 26–30), touch-friendly (44px)

---

## 3. Flujos verificados

| Flujo                  | Estado | Notas                                             |
|------------------------|--------|---------------------------------------------------|
| Kiosk → RFID / dev login | ✅ | Redirige a student o instructor según rol         |
| Student → rutas → iniciar | ✅ | Maneja RUNNING, PENDING, DONE, ERROR, etc.        |
| Student → finalizar sesión | ✅ | Confirmación y forceFinish                        |
| Instructor → lista alumnos | ✅ | Filtros, paginación, cards móvil                 |
| Instructor → detalle alumno | ✅ | Sesiones, PDF, invalidar, reprocesar             |
| Instructor → detalle sesión | ✅ | Export PDF/Word, invalidar, validar              |
| Admin → rutas, kiosks, RFID, usuarios | ✅ | CRUD básico                                      |
| Admin → subida manual  | ⚠️ | Funcional; guard de rol con problema de flash     |
| Admin → sesiones sin asignar | ✅ | Asignar ruta y alumno                            |
| Viewer → sesión        | ✅ | Mapa, eventos, exportar PDF                       |

---

## 4. UX, accesibilidad y diseño V3

### UX
- **Touch-friendly:** Botones 44px en la mayoría de acciones
- **Feedback:** toasts en operaciones críticas
- **Estados vacíos:** Mensajes claros y CTAs donde aplica
- **Problema:** Botón "Volver" en admin no mantiene contexto

### Accesibilidad
- **Positivo:** `aria-label` en CircularProgress, focus-visible en training-layout.css
- **Pendiente:** Cards de rutas en StudentPage sin `aria-label` por estado
- **Pendiente:** Algunos IconButtons sin `aria-label` explícito (p.ej. edit/delete en tablas)

### Diseño V3
- **Cumple:** designTokens, layout modular, sin bordes redondeados
- **Cumple:** Colores y tipografía coherentes

---

## 5. Deuda técnica y mejoras priorizadas

### P0 — Crítico

| ID   | Descripción                                                        | Archivo                |
|------|--------------------------------------------------------------------|------------------------|
| P0-1 | TrainingSidebar no usado; código muerto                           | TrainingSidebar.tsx    |
| P0-2 | AdminUploadPage: guard de rol provoca flash y se ejecuta en render | AdminUploadPage.tsx    |
| P0-3 | RolloverSimulationPage existe pero no tiene ruta; o integrar o eliminar | RolloverSimulationPage.tsx, routes.tsx |
| P0-4 | FormData en AdminUploadPage sin usar createTrainingAuthHeaders     | AdminUploadPage.tsx    |

### P1 — Alto

| ID   | Descripción                                                        | Archivo                |
|------|--------------------------------------------------------------------|------------------------|
| P1-1 | TrainingLayout onBack: admin debería volver a admin/routes         | TrainingLayout.tsx     |
| P1-2 | Guard ADMIN_TRAINING duplicado en 8 páginas admin; centralizar      | Admin*Page.tsx, nuevo guard |
| P1-3 | StudentPage: fallback `https://maps.google.com` en href            | StudentPage.tsx        |
| P1-4 | TrainingSessionViewer: URLs Leaflet/OSM en código; considerar config | TrainingSessionViewer.tsx |

### P2 — Medio

| ID   | Descripción                                                        | Archivo                |
|------|--------------------------------------------------------------------|------------------------|
| P2-1 | Cards de rutas StudentPage: añadir aria-label por estado           | StudentPage.tsx        |
| P2-2 | IconButtons en tablas: asegurar aria-label en edit/delete          | AdminRoutesPage, etc.  |
| P2-3 | AdminRoutesPage: placeholder "https://maps.google.com/..." (solo placeholder) | AdminRoutesPage.tsx |
| P2-4 | TrainingAuthContext: catch en loadFromStorage sin logger           | TrainingAuthContext.tsx |
| P2-5 | Inconsistencia invalidateConfirm: SessionDetailPage case-insensitive, StudentDetailPage exacto | Ambos |

---

## 6. Checklist de cumplimiento

| Criterio                           | Cumple |
|------------------------------------|--------|
| API desde config/api.ts (TRAINING_ENDPOINTS) | ✅ |
| Sin console.log en Training        | ✅ |
| Logger donde hay logging           | ✅ |
| TypeScript sin `any` injustificado  | ✅ |
| Headers con createTrainingAuthHeaders | ✅ (salvo FormData AdminUpload) |
| Filtro por organización (backend)   | N/A (backend) |
| Rutas /training/* definidas        | ✅ |
| PrivateTrainingRoute en rutas protegidas | ✅ |
| designTokens unificado             | ✅ |
| Touch-friendly (44px)              | ✅ |
| Accesibilidad (aria, focus)        | ⚠️ Parcial |
| Sin código muerto                   | ❌ TrainingSidebar |

---

## 7. Backlog priorizado

### Sprint inmediato (P0)
1. Resolver o eliminar TrainingSidebar (usar o borrar)
2. Corregir guard de rol en AdminUploadPage (useEffect + loader)
3. Decidir RolloverSimulationPage: ruta o eliminación
4. Usar createTrainingAuthHeaders en FormData de AdminUpload (añadiendo header sin `Content-Type` multipart)

### Sprint siguiente (P1)
1. onBack contextual en TrainingLayout (admin → admin/routes)
2. Crear AdminTrainingRoute y reemplazar guards duplicados
3. Centralizar URLs de mapas/Leaflet si se decide unificar

### Backlog (P2)
1. aria-label en cards de rutas
2. aria-label en IconButtons de tablas
3. Logger en catch de loadFromStorage
4. Unificar criterio invalidateConfirm (recomendación: case-insensitive)

---

## 8. Archivos no incluidos en alcance

- `fireSimulator/` — No revisado en detalle (simulador de incendio)
- `DualTimelineViewer` y componentes de formación legacy fuera de Training
- Backend `/api/training/*`

---

## 9. Conclusiones

El módulo Training cumple las reglas críticas del proyecto (config, logger, TypeScript) y los flujos principales funcionan. Las mejoras más importantes son: eliminar o usar `TrainingSidebar`, corregir el guard de AdminUploadPage, mejorar la navegación "Volver" en admin y centralizar el guard de rol ADMIN_TRAINING.

**Prioridad recomendada:** abordar P0 en el próximo ciclo; P1 en el siguiente; P2 según capacidad del equipo.
