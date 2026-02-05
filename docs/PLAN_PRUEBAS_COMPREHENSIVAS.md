# Plan de Pruebas Comprehensivas - DobackSoft V3

## Objetivo
Probar, verificar, arreglar y mejorar todas las páginas y funcionalidades del sistema completo (Backend, Frontend y Base de Datos).

## Fases de Pruebas

### FASE 1: Autenticación y Acceso ✅
- [x] Login automático
- [ ] Verificar tokens JWT
- [ ] Verificar refresh tokens
- [ ] Verificar permisos por rol
- [ ] Verificar redirecciones según autenticación

### FASE 2: Panel de Control (Dashboard) 📊
**Ruta:** `/dashboard`

#### Sub-páginas:
1. **Panel Principal** (`/dashboard` o `?tab=0`)
   - [ ] KPIs principales cargan correctamente
   - [ ] Métricas de disponibilidad
   - [ ] Tiempos de respuesta
   - [ ] Rotativo (clave 2/5)
   - [ ] Incidencias
   - [ ] Kilómetros recorridos
   - [ ] Costes operativos
   - [ ] Modo TV Wall funciona
   - [ ] Exportación PDF en 1 clic

2. **Estados y Tiempos** (`/dashboard/estados-tiempos` o `?tab=1`)
   - [ ] Gráficas de estados cargan
   - [ ] Timeline funciona
   - [ ] Filtros aplican correctamente
   - [ ] Exportación funciona

3. **Puntos Negros** (`/dashboard/puntos-negros` o `?tab=2`)
   - [ ] Mapa de eventos carga
   - [ ] Puntos críticos se muestran
   - [ ] Colores por severidad correctos
   - [ ] Filtros funcionan
   - [ ] Exportación PDF

4. **Velocidad** (`/dashboard/velocidad` o `?tab=3`)
   - [ ] Análisis de velocidad carga
   - [ ] Gráficas interactivas funcionan
   - [ ] Filtros por vehículo/fecha
   - [ ] Exportación

5. **Visor Operativo** (`/dashboard/sesiones` o `?tab=4`)
   - [ ] Lista de sesiones carga
   - [ ] Mapas de rutas funcionan
   - [ ] Filtros aplican
   - [ ] Comparador funciona
   - [ ] Exportación

6. **Documentación KPIs** (`/dashboard/documentacion-kpis` o `?tab=5`)
   - [ ] Documentación carga
   - [ ] Navegación funciona

7. **Geocercas + Rotativo + GPS** (`/dashboard/geocercas` o `?tab=6`)
   - [ ] Mapa de geocercas carga
   - [ ] Eventos de entrada/salida se muestran
   - [ ] Rotativo integrado

### FASE 3: Estabilidad 📈
**Ruta:** `/stability`

- [ ] Página carga correctamente
- [ ] Horas de conducción se calculan
- [ ] Km recorridos se muestran
- [ ] Tiempo con rotativo encendido
- [ ] Número de incidencias (leves, graves, críticas)
- [ ] Eventos críticos detectados
- [ ] Gráficas interactivas funcionan
- [ ] Mapa de eventos GPS carga
- [ ] Colores por severidad correctos
- [ ] Comparador entre sesiones funciona
- [ ] Exportación PDF en 1 clic
- [ ] Análisis IA incluido en PDF

### FASE 4: Telemetría 📡
**Ruta:** `/telemetry`

#### Pestañas:
1. **Datos CAN**
   - [ ] Datos CAN se muestran
   - [ ] Filtros funcionan
   - [ ] Gráficas cargan

2. **Mapa GPS**
   - [ ] Mapa carga con puntos GPS
   - [ ] Puntos coloreados según evento
   - [ ] Interactividad funciona

3. **Alarmas**
   - [ ] Alarmas configurables se muestran
   - [ ] Umbrales se pueden configurar
   - [ ] Notificaciones funcionan

4. **Comparador CAN/GPS**
   - [ ] Comparación funciona
   - [ ] Gráficas comparativas cargan

### FASE 5: Inteligencia Artificial 🤖
**Ruta:** `/ai`

#### Pestañas:
1. **Chat IA**
   - [ ] Chat carga
   - [ ] Envío de mensajes funciona
   - [ ] Respuestas de IA llegan
   - [ ] Historial se mantiene

2. **Patrones detectados**
   - [ ] Patrones se muestran
   - [ ] Detalles se pueden ver

3. **Recomendaciones**
   - [ ] Recomendaciones se generan
   - [ ] Sugerencias explicadas
   - [ ] Acciones sugeridas funcionan

- [ ] Reportes PDF automáticos se generan

### FASE 6: Geofences 🗺️
**Ruta:** `/geofences`

- [ ] CRUD completo de zonas funciona
  - [ ] Crear geofence
  - [ ] Leer/Listar geofences
  - [ ] Actualizar geofence
  - [ ] Eliminar geofence
- [ ] Eventos de entrada/salida se detectan
- [ ] Tiempo dentro de zona se calcula
- [ ] Violaciones se registran
- [ ] Integración en mapa de Telemetría funciona
- [ ] Alertas automáticas se envían

### FASE 7: Subida de Archivos 📤
**Ruta:** `/upload`

- [ ] Formulario de subida carga
- [ ] Subida por formulario funciona
- [ ] Subida por FTP funciona (si está configurado)
- [ ] ID de archivo se extrae correctamente
- [ ] Si vehículo no existe, se ofrece crearlo
- [ ] Asociación a sesión funciona
- [ ] Errores se muestran claramente
  - [ ] Sin ID
  - [ ] Duplicados
  - [ ] Archivos corruptos

### FASE 8: Ingesta Automática 🔄
**Ruta:** `/ingestion`

- [ ] Dashboard de ingesta carga
- [ ] Estado de watchers se muestra
- [ ] Iniciar/detener watchers funciona
- [ ] Logs de ingesta se muestran
- [ ] Errores se reportan

### FASE 9: Operaciones 🔧
**Ruta:** `/operations`

#### Secciones:
1. **Eventos**
   - [ ] Lista de eventos carga
   - [ ] Filtros funcionan
   - [ ] Detalles de eventos se muestran

2. **Alertas**
   - [ ] Sistema de alertas funciona
   - [ ] Severidad se muestra correctamente
   - [ ] Reglas configurables funcionan
   - [ ] Notificaciones (push/email) funcionan

3. **Mantenimiento**
   - [ ] Mantenimiento preventivo se muestra
   - [ ] Mantenimiento correctivo funciona
   - [ ] Mantenimiento predictivo funciona
   - [ ] Vista en calendario carga
   - [ ] Historial de tareas se muestra

### FASE 10: Reportes 📄
**Ruta:** `/reports`

- [ ] Lista de reportes carga
- [ ] Generación de reportes funciona
- [ ] Exportación PDF en 1 clic funciona
- [ ] Reportes incluyen:
  - [ ] Métricas
  - [ ] Gráficas
  - [ ] Análisis IA
- [ ] Reportes programados funcionan

### FASE 11: Alertas 🔔
**Ruta:** `/alerts`

- [ ] Sistema de alertas carga
- [ ] Crear alerta funciona
- [ ] Configurar reglas funciona
- [ ] Notificaciones se envían
- [ ] Historial de alertas se muestra

### FASE 12: Observabilidad 📊
**Ruta:** `/observability`

- [ ] Métricas del sistema se muestran
- [ ] Logs se pueden ver
- [ ] Performance se monitorea
- [ ] Errores se rastrean

### FASE 13: Administración 👤
**Ruta:** `/administration`

- [ ] Gestión de usuarios funciona
- [ ] Roles y permisos se pueden configurar
- [ ] Organizaciones se pueden gestionar
- [ ] Configuraciones se pueden cambiar

### FASE 14: Configuración Sistema ⚙️
**Ruta:** `/admin`

- [ ] Configuraciones del sistema se muestran
- [ ] Cambios se guardan
- [ ] Validaciones funcionan

### FASE 15: Base de Conocimiento 📚
**Ruta:** `/knowledge-base`

- [ ] Base de conocimiento carga
- [ ] Búsqueda funciona
- [ ] Artículos se pueden ver
- [ ] Categorías funcionan

### FASE 16: Backend API 🔌

#### Endpoints a verificar:
- [ ] `POST /api/auth/login` - Login
- [ ] `GET /api/auth/verify` - Verificar token
- [ ] `GET /api/kpis/summary` - Resumen KPIs
- [ ] `GET /api/sessions` - Sesiones
- [ ] `GET /api/hotspots/critical-points` - Puntos críticos
- [ ] `GET /api/speed/statistics` - Estadísticas velocidad
- [ ] `GET /api/operational-keys/summary` - Claves operacionales
- [ ] `GET /api/geofences` - Geofences
- [ ] `GET /api/vehicles` - Vehículos
- [ ] `POST /api/upload` - Subida archivos
- [ ] `GET /api/reports` - Reportes
- [ ] `POST /api/reports/generate` - Generar reporte

#### Verificaciones:
- [ ] Respuestas correctas (200, 201, etc.)
- [ ] Errores manejados correctamente (400, 401, 403, 404, 500)
- [ ] Tiempos de respuesta < 2 segundos
- [ ] Validaciones funcionan
- [ ] Autenticación requerida donde corresponde
- [ ] Filtros por organización funcionan

### FASE 17: Base de Datos 🗄️

#### Verificaciones:
- [ ] Conexión a BD funciona
- [ ] Queries principales son eficientes
- [ ] Índices están creados
- [ ] Integridad referencial se mantiene
- [ ] Transacciones funcionan correctamente
- [ ] Migraciones aplicadas
- [ ] Datos de prueba existen

### FASE 18: Correcciones y Mejoras 🔧

- [ ] Documentar todos los problemas encontrados
- [ ] Priorizar correcciones (P0, P1, P2)
- [ ] Aplicar correcciones P0 (críticas)
- [ ] Aplicar correcciones P1 (importantes)
- [ ] Aplicar mejoras P2 (opcionales)
- [ ] Verificar que correcciones funcionan
- [ ] Actualizar documentación

## Prioridades

### P0 - Crítico (Debe funcionar)
- Login y autenticación
- Panel de Control principal
- KPIs básicos
- Subida de archivos
- Visualización de sesiones

### P1 - Importante (Debería funcionar)
- Estabilidad
- Telemetría
- Geofences
- Operaciones
- Reportes

### P2 - Opcional (Nice to have)
- IA avanzada
- Observabilidad
- Base de conocimiento

## Notas

- Todas las pruebas deben verificar tanto funcionalidad como UI/UX
- Los tiempos de carga deben ser < 3 segundos para páginas principales
- Los errores deben mostrarse claramente al usuario
- La exportación PDF debe funcionar desde todas las páginas relevantes
- Los filtros deben aplicar correctamente en todas las vistas
