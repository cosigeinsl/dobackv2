# 🔄 Flujos Completos del Sistema - DobackSoft

**Fecha:** 2026-01-23  
**Versión:** 1.0  
**Objetivo:** Documentar todos los flujos end-to-end del sistema

---

## 📋 Índice

1. [Flujo de Filtros Globales](#flujo-de-filtros-globales)
2. [Flujo de Subida → Visualización](#flujo-de-subida--visualización)
3. [Flujo de Exportación PDF](#flujo-de-exportación-pdf)
4. [Flujo de Navegación entre Módulos](#flujo-de-navegación-entre-módulos)
5. [Flujo de Autenticación y Autorización](#flujo-de-autenticación-y-autorización)

---

## 🎛️ Flujo de Filtros Globales

### Arquitectura

```
GlobalFiltersBar (UI)
    ↓
FiltersContext (Estado Global)
    ↓
useGlobalFilters() (Hook)
    ↓
Componentes que Consumen Filtros
```

### Proceso Detallado

#### 1. Usuario Interactúa con Filtros

**Componente:** `frontend/src/components/filters/GlobalFiltersBar.tsx`

```typescript
// Usuario selecciona vehículo
handleVehicleChange(event) {
    updateFilters({ vehicles: [vehicleId] });
}

// Usuario selecciona rango de fechas
handleDateChange(start, end) {
    updateFilters({ 
        dateRange: { start, end } 
    });
}
```

#### 2. Actualización de Estado

**Archivo:** `frontend/src/hooks/useGlobalFilters.ts`

```typescript
const updateFilters = (newFilters: Partial<GlobalFilters>) => {
    setState(prev => ({
        ...prev,
        filters: { ...prev.filters, ...newFilters }
    }));
    setFilterVersion(v => v + 1);  // Incrementa versión
    setUpdateTrigger(t => t + 1);  // Dispara actualización
};
```

#### 3. Propagación a Componentes

**Componentes que Reaccionan:**

- `NewExecutiveKPIDashboard`
  ```typescript
  const { filters, updateTrigger } = useGlobalFilters();
  useEffect(() => {
      fetchKPIData(); // Recarga datos cuando cambian filtros
  }, [filters, updateTrigger]);
  ```

- `BlackSpotsTab`
  ```typescript
  const { filters, filterVersion } = useGlobalFilters();
  const { clusters } = useBlackSpotsData({
      enabled: !!user?.organizationId,
      additionalParams: {
          vehicleIds: filters.vehicles,
          startDate: filters.dateRange?.start,
          endDate: filters.dateRange?.end
      }
  });
  ```

- `SpeedAnalysisTab`
  ```typescript
  const { filters } = useGlobalFilters();
  const { violations } = useSpeedData({
      enabled: !!user?.organizationId,
      additionalParams: {
          vehicleIds: filters.vehicles,
          startDate: filters.dateRange?.start,
          endDate: filters.dateRange?.end
      }
  });
  ```

#### 4. Construcción de Query API

**Archivo:** `frontend/src/hooks/useGlobalFilters.ts`

```typescript
const getApiQuery = () => {
    const query: Record<string, any> = {};
    
    // Vehículos
    if (filters.vehicles.length > 0) {
        query.vehicleIds = filters.vehicles;
    }
    
    // Fechas
    if (filters.dateRange?.start && filters.dateRange?.end) {
        query.startDate = filters.dateRange.start;
        query.endDate = filters.dateRange.end;
        query.from = filters.dateRange.start;
        query.to = filters.dateRange.end;
    }
    
    // Rotativo
    if (filters.rotativo !== 'all') {
        query.rotativo = filters.rotativo;
    }
    
    // Organización
    if (user?.organizationId) {
        query.organizationId = user.organizationId;
    }
    
    return query;
};
```

#### 5. Llamada a API

**Archivo:** `frontend/src/hooks/useUnifiedDataLoader.ts`

```typescript
const { data } = useQuery({
    queryKey: ['blackSpots', organizationId, vehicleIds, startDate, endDate, ...additionalParams],
    queryFn: () => apiService.get('/api/hotspots/critical-points', {
        params: {
            organizationId,
            vehicleIds,
            startDate,
            endDate,
            ...additionalParams
        }
    }),
    enabled: enabled && !!organizationId
});
```

### Problemas Identificados

⚠️ **Algunos componentes no reaccionan correctamente:**
- Componentes antiguos que no usan `useGlobalFilters`
- Inconsistencias en formato de fechas (YYYY-MM-DD vs DD/MM/YYYY)
- Algunos componentes usan props en lugar de hook

### Solución Propuesta

1. Auditar todos los componentes
2. Migrar a `useGlobalFilters`
3. Estandarizar formato de fechas (YYYY-MM-DD)
4. Eliminar props de filtros

---

## 📤 Flujo de Subida → Visualización

### Arquitectura

```
UploadPage (Frontend)
    ↓
POST /api/upload/unified (Backend)
    ↓
UnifiedFileProcessorV2
    ↓
Parsers (GPS, Rotativo, Estabilidad)
    ↓
SessionDetectorV2
    ↓
TemporalCorrelator
    ↓
Persistencia (PostgreSQL)
    ↓
UploadPostProcessor
    ↓
Generación de Eventos
    ↓
Visualización (Dashboard)
```

### Proceso Detallado

#### 1. Subida de Archivos

**Componente:** `frontend/src/pages/UploadPage.tsx`

```typescript
const handleUpload = async (files: File[]) => {
    const formData = new FormData();
    files.forEach(file => formData.append('files', file));
    
    const response = await apiService.post('/api/upload/unified', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
    });
    
    // Mostrar resultado
    setUploadResult(response.data);
};
```

**Endpoint:** `POST /api/upload/unified`

**Backend:** `backend/src/routes/upload-unified.ts`

```typescript
router.post('/unified', authenticate, async (req, res) => {
    const files = req.files as Express.Multer.File[];
    const organizationId = req.user.organizationId;
    
    const processor = new UnifiedFileProcessorV2(organizationId);
    const result = await processor.processFiles(files);
    
    res.json(result);
});
```

#### 2. Procesamiento de Archivos

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

```typescript
async processFiles(files: File[]): Promise<ProcessingResult> {
    // 1. Agrupar archivos por tipo
    const gpsFiles = files.filter(f => f.originalname.startsWith('GPS'));
    const rotativoFiles = files.filter(f => f.originalname.startsWith('ROTATIVO'));
    const stabilityFiles = files.filter(f => f.originalname.startsWith('ESTABILIDAD'));
    
    // 2. Detectar sesiones
    const gpsSessions = await this.detectGPSSessions(gpsFiles);
    const rotativoSessions = await this.detectRotativoSessions(rotativoFiles);
    const stabilitySessions = await this.detectStabilitySessions(stabilityFiles);
    
    // 3. Correlacionar temporalmente
    const correlatedSessions = await this.correlateSessions(
        gpsSessions,
        rotativoSessions,
        stabilitySessions
    );
    
    // 4. Persistir
    const persistedSessions = await this.persistSessions(correlatedSessions);
    
    return {
        sessions: persistedSessions,
        errors: [],
        warnings: []
    };
}
```

#### 3. Detección de Sesiones

**Archivo:** `backend/src/services/upload/SessionDetectorV2.ts`

```typescript
async detectGPSSessions(files: File[]): Promise<GPSSession[]> {
    const sessions: GPSSession[] = [];
    
    for (const file of files) {
        const points = await parseGPSFile(file);
        
        // Agrupar por día y detectar brechas > 5 minutos
        const dayGroups = groupByDay(points);
        
        for (const dayGroup of dayGroups) {
            const sessionBreaks = detectBreaks(dayGroup, 5 * 60 * 1000); // 5 minutos
            
            for (const sessionPoints of sessionBreaks) {
                sessions.push({
                    vehicleId: extractVehicleId(file.originalname),
                    startTime: sessionPoints[0].timestamp,
                    endTime: sessionPoints[sessionPoints.length - 1].timestamp,
                    points: sessionPoints
                });
            }
        }
    }
    
    return sessions;
}
```

#### 4. Correlación Temporal

**Archivo:** `backend/src/services/upload/TemporalCorrelator.ts`

```typescript
async correlateSessions(
    gpsSessions: GPSSession[],
    rotativoSessions: RotativoSession[],
    stabilitySessions: StabilitySession[]
): Promise<CorrelatedSession[]> {
    const correlated: CorrelatedSession[] = [];
    
    for (const gpsSession of gpsSessions) {
        const correlatedSession: CorrelatedSession = {
            ...gpsSession,
            rotativo: null,
            stability: null
        };
        
        // Buscar rotativo dentro de ±5 minutos
        const rotativoMatch = rotativoSessions.find(r => 
            Math.abs(r.startTime.getTime() - gpsSession.startTime.getTime()) < 5 * 60 * 1000
        );
        
        if (rotativoMatch) {
            correlatedSession.rotativo = rotativoMatch;
        }
        
        // Buscar estabilidad dentro de ±5 minutos
        const stabilityMatch = stabilitySessions.find(s =>
            Math.abs(s.startTime.getTime() - gpsSession.startTime.getTime()) < 5 * 60 * 1000
        );
        
        if (stabilityMatch) {
            correlatedSession.stability = stabilityMatch;
        }
        
        correlated.push(correlatedSession);
    }
    
    return correlated;
}
```

#### 5. Persistencia en Base de Datos

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

```typescript
async persistSessions(sessions: CorrelatedSession[]): Promise<Session[]> {
    const persisted: Session[] = [];
    
    for (const session of sessions) {
        // Crear Session
        const dbSession = await prisma.session.create({
            data: {
                vehicleId: session.vehicleId,
                organizationId: this.organizationId,
                startTime: session.startTime,
                endTime: session.endTime,
                type: 'TELEMETRY'
            }
        });
        
        // Insertar GPS (lotes de 5000)
        await this.insertGPSMeasurements(dbSession.id, session.points);
        
        // Insertar Rotativo si existe
        if (session.rotativo) {
            await this.insertRotativoMeasurements(dbSession.id, session.rotativo.points);
        }
        
        // Insertar Estabilidad si existe
        if (session.stability) {
            await this.insertStabilityMeasurements(dbSession.id, session.stability.points);
        }
        
        persisted.push(dbSession);
    }
    
    return persisted;
}
```

#### 6. Post-Procesamiento

**Archivo:** `backend/src/services/upload/UploadPostProcessor.ts`

```typescript
async postProcessSession(sessionId: string): Promise<void> {
    // 1. Generar segmentos operacionales
    await this.generateOperationalSegments(sessionId);
    
    // 2. Generar eventos de estabilidad
    await this.generateStabilityEvents(sessionId);
    
    // 3. Detectar excesos de velocidad
    await this.detectSpeedViolations(sessionId);
}
```

#### 7. Visualización Inmediata

Una vez persistido, los datos están disponibles:

- **Dashboard:** KPIs se actualizan automáticamente
- **Puntos Negros:** Eventos visibles inmediatamente
- **Velocidad:** Violaciones visibles inmediatamente
- **Visor Operativo:** Sesiones disponibles para visualizar

### Estado

✅ **Funcional** - Flujo completo implementado y probado

---

## 📄 Flujo de Exportación PDF

### Arquitectura

```
Componente (Botón Exportar)
    ↓
usePDFExport() Hook
    ↓
enhancedPDFExportService
    ↓
jsPDF (Generación)
    ↓
Descarga del Usuario
```

### Proceso Detallado

#### 1. Usuario Hace Click en Exportar

**Componente:** Cualquier componente con botón de exportar

```typescript
const { exportEnhancedTabToPDF, isExporting } = usePDFExport();

const handleExport = async () => {
    await exportEnhancedTabToPDF({
        elementId: 'dashboard-content',
        filename: 'dashboard-report.pdf',
        title: 'Dashboard Ejecutivo'
    });
};
```

#### 2. Captura de Elemento

**Archivo:** `frontend/src/hooks/usePDFExport.ts`

```typescript
const captureElementEnhanced = async (elementId: string): Promise<string> => {
    const element = document.getElementById(elementId);
    if (!element) throw new Error('Element not found');
    
    // Usar html2canvas para capturar
    const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false
    });
    
    return canvas.toDataURL('image/png');
};
```

#### 3. Generación de PDF

**Archivo:** `frontend/src/services/enhancedPDFExportService.ts`

```typescript
async exportEnhancedTabToPDF(config: ExportConfig): Promise<void> {
    const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
    });
    
    // 1. Portada
    this.addCoverPage(pdf, config.title);
    
    // 2. Captura de elemento
    const image = await this.captureElementEnhanced(config.elementId);
    pdf.addImage(image, 'PNG', 10, 50, 190, 0);
    
    // 3. Métricas adicionales
    this.addMetrics(pdf, config.data);
    
    // 4. Guardar
    pdf.save(config.filename);
}
```

#### 4. Plantillas por Módulo

**Panel de Control:**
- Portada con KPIs principales
- Gráficas de tendencias
- Métricas detalladas

**Puntos Negros:**
- Mapa de clusters
- Ranking de zonas
- Estadísticas por severidad

**Velocidad:**
- Mapa de violaciones
- Ranking de zonas críticas
- Estadísticas detalladas

**Visor Operativo:**
- Ruta completa
- Eventos marcados
- Métricas de sesión

**Formación:**
- Timeline completo
- Comparación de sesiones
- Análisis de casos

### Problemas Identificados

⚠️ **Múltiples servicios de PDF:**
- `PDFExportService.ts` (backend)
- `enhancedPDFExportService.ts` (frontend)
- `FormacionReportService.ts` (backend)

### Solución Propuesta

1. Unificar en un solo servicio
2. Crear sistema de plantillas
3. Eliminar duplicación

---

## 🧭 Flujo de Navegación entre Módulos

### Rutas Principales

```
/dashboard → UnifiedDashboard
    ├── /dashboard/panel → Tab 0 (KPIs)
    ├── /dashboard/estados-tiempos → Tab 1 (Estados)
    ├── /dashboard/puntos-negros → Tab 2 (Puntos Negros)
    ├── /dashboard/velocidad → Tab 3 (Velocidad)
    └── /dashboard/sesiones → Tab 4 (Sesiones)

/formacion → FormaciónLayout
    ├── /formacion/visor → VisorOperativoPage
    ├── /formacion/casos-estudio → CasosEstudioPage
    ├── /formacion/comparacion → ComparisonPage
    └── /formacion/evaluaciones → EvaluacionPage
```

### Navegación con Filtros

Los filtros globales se mantienen al navegar entre módulos:

1. Usuario selecciona vehículo y fecha en Dashboard
2. Navega a Puntos Negros → Filtros se mantienen
3. Navega a Velocidad → Filtros se mantienen
4. Navega a Formación → Filtros se mantienen

### Estado

✅ **Funcional** - Filtros persisten entre módulos

---

## 🔐 Flujo de Autenticación y Autorización

### Proceso

1. **Login:**
   ```
   POST /api/auth/login
   Body: { email, password }
   Response: { token, user }
   ```

2. **Almacenamiento:**
   - Token en cookie httpOnly
   - User en contexto React

3. **Verificación:**
   - Middleware `authenticate` en todas las rutas protegidas
   - Verifica token en cada request

4. **Autorización:**
   - Roles: ADMIN, MANAGER
   - Permisos por módulo
   - Filtrado por organización

### Estado

✅ **Funcional** - Sistema completo implementado

---

## 📝 Resumen

Todos los flujos principales están documentados y funcionando. Los problemas identificados son principalmente de integración y consistencia, no de funcionalidad básica.

**Próximos Pasos:**
1. Implementar correcciones de integración
2. Unificar servicios duplicados
3. Estandarizar formatos

---

**Última actualización:** 2026-01-23
