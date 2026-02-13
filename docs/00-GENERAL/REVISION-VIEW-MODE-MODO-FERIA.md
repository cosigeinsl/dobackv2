# Revisión View Mode y Modo Feria (anonymize) — DobackSoft

**Fecha:** 2026-02-13  
**Estado:** Implementación revisada desde cero

---

## 1. Resumen ejecutivo

| Área | Estado | Notas |
|-----|--------|-------|
| Modelo Prisma | ✅ OK | `viewMode`, `anonymize` en Organization |
| Backend auth | ✅ OK | Bug refresh-profile corregido |
| Backend organizations | ✅ OK | PUT valida y persiste viewMode/anonymize |
| Frontend tipos | ✅ OK | User con viewMode, anonymize |
| AppModeContext | ✅ OK | viewMode, anonymize, hasViewModeModule |
| Navegación | ✅ OK | Filtrada por hasViewModeModule |
| Rutas protegidas | ✅ OK | FormacionRoutesWrapper + ViewModeRoute |
| Helpers display | ✅ OK | getVehicleDisplayName, getParkDisplayName, getDriverDisplayName |
| Perfil ADMIN | ✅ OK | Pestaña Organización con viewMode y anonymize |
| Cobertura helpers | ⚠️ PARCIAL | ~25 archivos aún usan .name directamente |

---

## 2. Modelo de datos (Prisma)

```prisma
model Organization {
  viewMode  String  @default("STANDARD")  // STANDARD | OPERATIVO | EVALUACION
  anonymize Boolean @default(false)
  // ...
}
```

- Migración: aplicar con `prisma db push` o migración manual si shadow DB falla.
- Valores válidos viewMode: `STANDARD`, `OPERATIVO`, `EVALUACION`.

---

## 3. Backend

### 3.1 Endpoints que devuelven viewMode y anonymize

| Endpoint | Select Organization | Estado |
|----------|---------------------|--------|
| `POST /api/auth/login` | name, formacionHabilitada, viewMode, anonymize | ✅ |
| `GET /api/auth/profile` | name, formacionHabilitada, viewMode, anonymize | ✅ |
| `POST /api/auth/refresh-profile` | id, name, formacionHabilitada, **viewMode, anonymize** | ✅ **Corregido** |
| `GET /api/auth/me` (AuthService.getCurrentUser) | name, formacionHabilitada, viewMode, anonymize | ✅ |

### 3.2 Bug corregido (refresh-profile)

**Problema:** El `select` de `Organization` en `POST /api/auth/refresh-profile` no incluía `viewMode` ni `anonymize`, pero el objeto `data` los usaba. Tras guardar en Perfil, el usuario quedaba con `undefined` en esos campos.

**Solución:** Añadido `viewMode: true, anonymize: true` al select en `backend/src/routes/auth.ts` línea 313.

### 3.3 PUT /api/organizations/:id

- Valida `viewMode` (STANDARD, OPERATIVO, EVALUACION).
- Acepta `anonymize` (boolean).
- Solo ADMIN (authorize(['ADMIN'])).

---

## 4. Frontend

### 4.1 Tipos y contexto

- **User** (`types/auth.ts`): `viewMode?: ViewMode`, `anonymize?: boolean`.
- **AppModeContext**: `viewMode`, `anonymize`, `organizationId`, `hasViewModeModule(path)`.
- **displayNames.ts**: `getVehicleDisplayName`, `getParkDisplayName`, `getDriverDisplayName`.

### 4.2 Rutas por ViewMode

| ViewMode | Rutas adicionales |
|----------|--------------------|
| STANDARD | dashboard, puntos-negros, velocidad, sesiones, panel, estados-tiempos |
| OPERATIVO | + visor-operativo, tendencias, formacion/visor, casos, comparador, subida-manual |
| EVALUACION | + formacion/conductores, formacion/evaluacion |

### 4.3 Protección de rutas

- **FormacionRoutesWrapper**: comprueba `formacionHabilitada`, `hasViewModeModule`, org Demo/Formación.
- **ViewModeRoute**: envuelve rutas de dashboard; si `!hasViewModeModule(path)` muestra "Módulo no disponible".
- **Navigation**: filtra ítems y categorías con `hasViewModeModule`.

### 4.4 Perfil (ADMIN)

- Pestaña "Organización" visible solo si `user?.role === 'ADMIN' && organizationId`.
- Select viewMode (STANDARD, OPERATIVO, EVALUACION).
- Switch Modo Feria (anonymize).
- Guardado vía `AdminAPI.updateOrganization` + `POST /api/auth/refresh-profile`.

---

## 5. Componentes que usan helpers de display

**Ya migrados (ejemplos):**

- GlobalFiltersBar, VehicleSelector, MultiVehicleSelector
- ConductoresPage, CertificatePDF
- usePDFExport (formatVehicleFilterLabel)
- SpeedAnalysisTab, SpeedViolationPopup

**Migrados en esta fase:**

- ManagerAdministration, VehiclesManagement, ParksManagement
- VehicleList, ParkList (ambos), VehicleDetails
- EmergencyDashboard, ExecutiveKPIDashboard, AdvancedHeatmapView
- useRouteExportFunction, useDashboardExport, useDashboardParks

**Pendientes (opcional):**

- SpeedTab, AssignConductorModal, EvaluateSessionModal
- ZonesManagement, GestorEventos, RealTimeGPSMap, etc.

---

## 6. Checklist DoD

- [x] `tsc` backend sin errores
- [x] Bug refresh-profile corregido
- [x] Migración schema aplicada (o db push)
- [ ] `tsc` frontend: hay errores preexistentes (no relacionados con View Mode)
- [ ] Migrar resto de componentes a helpers de display (opcional, mejora progresiva)

---

## 7. Próximos pasos sugeridos

1. **Probar flujo completo:** Login → Perfil → Cambiar viewMode/anonymize → Guardar → Verificar que menú y nombres se actualizan.
2. **Migrar componentes críticos** a `getVehicleDisplayName`, `getParkDisplayName`, `getDriverDisplayName` cuando muestren datos sensibles en Modo Feria.
3. **Parques ordenados por id:** Si se requiere orden estable para anonimización, pasar lista ordenada y `index` a `getParkDisplayName`.
4. **Conductores:** Similar para `getDriverDisplayName` con índice estable por id o hash.
