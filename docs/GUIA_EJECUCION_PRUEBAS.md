# Guía de Ejecución de Pruebas Comprehensivas

## 🎯 Objetivo
Probar, verificar, arreglar y mejorar todas las páginas y funcionalidades del sistema completo desde el navegador.

## 🚀 Inicio Rápido

### Opción 1: Script Automático (Recomendado)

1. **Abre el navegador** en `http://localhost:5174/login`

2. **Abre la consola** (F12 → Console)

3. **Carga el script completo:**
   ```javascript
   // Cargar script
   const script = document.createElement('script');
   script.src = '/comprehensive-tests.js';
   document.head.appendChild(script);
   
   // Esperar y ejecutar
   setTimeout(() => {
       if (window.DobackSoftComprehensiveTests) {
           window.DobackSoftComprehensiveTests.run();
       }
   }, 2000);
   ```

4. **El script hará automáticamente:**
   - Login (intentará por API, si falla usará formulario)
   - Navegará por todas las páginas
   - Probará funcionalidades
   - Documentará problemas
   - Generará reporte

### Opción 2: Script Rápido

1. **Haz login manualmente** primero
2. **Abre consola** (F12)
3. **Ejecuta:**
   ```javascript
   // Copiar contenido de frontend/public/quick-test.js
   ```

## 📋 Lista Completa de Páginas a Probar

### P0 - Crítico (Probar primero)

1. **Panel de Control** (`/dashboard`)
   - Tab 0: Panel Principal - KPIs
   - Tab 1: Estados y Tiempos
   - Tab 2: Puntos Negros
   - Tab 3: Velocidad
   - Tab 4: Visor Operativo
   - Tab 5: Documentación KPIs
   - Tab 6: Geocercas + Rotativo + GPS

2. **Estabilidad** (`/stability`)
   - Horas de conducción
   - Km recorridos
   - Tiempo con rotativo
   - Incidencias
   - Gráficas interactivas
   - Mapa de eventos GPS
   - Comparador entre sesiones
   - Exportación PDF

3. **Telemetría** (`/telemetry`)
   - Pestaña: Datos CAN
   - Pestaña: Mapa GPS
   - Pestaña: Alarmas
   - Pestaña: Comparador CAN/GPS

4. **Subir Archivos** (`/upload`)
   - Formulario de subida
   - Extracción de ID
   - Creación automática de vehículo
   - Asociación a sesión
   - Manejo de errores

5. **Reportes** (`/reports`)
   - Lista de reportes
   - Generación de reportes
   - Exportación PDF en 1 clic
   - Reportes programados

### P1 - Importante

6. **Inteligencia Artificial** (`/ai`)
   - Chat IA
   - Patrones detectados
   - Recomendaciones
   - Reportes PDF automáticos

7. **Geofences** (`/geofences`)
   - CRUD completo
   - Eventos entrada/salida
   - Tiempo dentro de zona
   - Violaciones
   - Alertas automáticas

8. **Ingesta Automática** (`/ingestion`)
   - Dashboard de ingesta
   - Estado de watchers
   - Iniciar/detener watchers
   - Logs de ingesta

9. **Operaciones** (`/operations`)
   - Eventos
   - Alertas
   - Mantenimiento (preventivo, correctivo, predictivo)
   - Vista en calendario
   - Historial de tareas

10. **Alertas** (`/alerts`)
    - Sistema de alertas
    - Crear alerta
    - Configurar reglas
    - Notificaciones
    - Historial

11. **Administración** (`/administration`)
    - Gestión de usuarios
    - Roles y permisos
    - Organizaciones
    - Configuraciones

12. **Configuración Sistema** (`/admin`)
    - Configuraciones del sistema
    - Guardar cambios
    - Validaciones

### P2 - Opcional

13. **Observabilidad** (`/observability`)
    - Métricas del sistema
    - Logs
    - Performance
    - Errores

14. **Base de Conocimiento** (`/knowledge-base`)
    - Base de conocimiento
    - Búsqueda
    - Artículos
    - Categorías

## ✅ Checklist por Página

Para cada página, verificar:

- [ ] La página carga sin errores
- [ ] Los elementos principales se muestran
- [ ] Los filtros funcionan (si aplica)
- [ ] Las gráficas/mapas cargan (si aplica)
- [ ] Los botones funcionan
- [ ] La exportación PDF funciona (si aplica)
- [ ] No hay errores en la consola
- [ ] El tiempo de carga es aceptable (< 5 segundos)
- [ ] Los datos se muestran correctamente
- [ ] La navegación funciona

## 🔧 Documentar Problemas

Al encontrar un problema:

1. **Página/URL:** Dónde ocurre
2. **Descripción:** Qué está mal
3. **Pasos para reproducir:** Cómo replicarlo
4. **Error en consola:** Si hay
5. **Screenshot:** Si es posible
6. **Prioridad:** P0, P1 o P2
7. **Solución propuesta:** Cómo arreglarlo

## 📊 Verificación Backend

Una vez que el backend esté disponible, verificar:

- [ ] `POST /api/auth/login` - Login
- [ ] `GET /api/auth/verify` - Verificar token
- [ ] `GET /api/kpis/summary` - Resumen KPIs
- [ ] `GET /api/sessions` - Sesiones
- [ ] `GET /api/vehicles` - Vehículos
- [ ] `GET /api/hotspots/critical-points` - Puntos críticos
- [ ] `GET /api/speed/statistics` - Estadísticas velocidad
- [ ] `GET /api/operational-keys/summary` - Claves operacionales
- [ ] `GET /api/geofences` - Geofences
- [ ] `GET /api/reports` - Reportes

## 🗄️ Verificación Base de Datos

- [ ] Conexión a BD funciona
- [ ] Queries principales son eficientes
- [ ] Índices están creados
- [ ] Integridad referencial se mantiene
- [ ] Transacciones funcionan correctamente

## 🎯 Próximos Pasos

1. Ejecutar script de pruebas desde navegador
2. Documentar todos los problemas encontrados
3. Priorizar correcciones (P0, P1, P2)
4. Aplicar correcciones
5. Verificar que correcciones funcionan
6. Aplicar mejoras
