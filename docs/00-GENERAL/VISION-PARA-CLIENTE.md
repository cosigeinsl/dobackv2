# Visión completa para cliente – DobackSoft (StabilSafe V3)

Documento pensado para alguien que no conoce la aplicación: resumen ejecutivo, pasado, presente y futuro en un solo lugar.

**Última actualización:** Febrero 2026

---

## 1. Qué es la aplicación (en una frase)

**DobackSoft** (producto **StabilSafe V3**) es una plataforma web para **gestión operativa y de formación** de flotas de vehículos de emergencia (por ejemplo bomberos): telemetría GPS/CAN, análisis de estabilidad y velocidad, sesiones de conducción, formación de conductores y KPIs ejecutivos. Los datos se filtran siempre por **organización** (multi-tenant). Hay dos roles principales: **MANAGER** (uso operativo, su flota) y **ADMIN** (configuración y sistema).

---

## 2. Qué hay (inventario actual)

- **Frontend:** Aplicación web con React, TypeScript, Tailwind, Material UI, mapas Leaflet/TomTom. Navegación y menú dependen del rol del usuario.
- **Backend:** Servidor Node/Express, base de datos PostgreSQL con Prisma. Múltiples APIs: dashboard, KPIs, telemetría, estabilidad, reportes, geocercas, base de conocimiento, analytics, análisis de rutas, preferencias de usuario, etc.
- **Roles:** MANAGER, ADMIN (y en código OPERATOR, VIEWER). Permisos granulares para controlar qué puede hacer cada rol.
- **Documentación interna:** Existe inventario de rutas, estado funcional por página y vista por rol; roadmap de funcionalidades futuras y resumen del mismo.

---

## 3. Qué funciona con seguridad (lo que ve el MANAGER)

El menú del **MANAGER** incluye solo estas opciones, todas **funcionales** y conectadas a datos reales:

| Lo que ve el MANAGER | Ruta | Qué hace |
|----------------------|------|----------|
| Panel de Control | `/dashboard` | KPIs ejecutivos, métricas, filtros por vehículo/fecha/parque, exportación PDF, modo TV Wall |
| Puntos Negros | `/dashboard/puntos-negros` | Mapa de calor, ranking de zonas críticas, severidad, eventos de estabilidad |
| Velocidad | `/dashboard/velocidad` | Violaciones de velocidad, zonas críticas, clasificación DGT, mapa con trazas |
| Sesiones | `/dashboard/sesiones` | Lista de sesiones, timeline operativo, rutas GPS, exportación, narrativas IA |
| Visor Operativo | `/formacion/visor` | Reproducción de sesiones, mapa, métricas, vehículo 3D, guardar caso, evaluar |
| Casos de estudio | `/formacion/casos` | Casos guardados, filtros, favoritos |
| Comparador | `/formacion/comparador` | Dos visores lado a lado, sincronización, mapa compartido |
| Subida manual | `/formacion/subida-manual` | Subida de archivos para formación |

Además, el MANAGER puede tener acceso a **Ingesta** si tiene permiso de subida de sesiones, y siempre puede acceder a **Perfil**. Todo usa el mismo layout, barra de filtros global y datos filtrados por su organización.

---

## 4. Qué ve el ADMIN (además de lo del MANAGER)

El ADMIN tiene un menú por categorías que incluye todo lo del MANAGER más:

- **Inicio:** Directorio de la aplicación.
- **Panel:** KPIs, Estados y Tiempos, Puntos Negros, Velocidad, Sesiones, Visor Operativo (dashboard).
- **Análisis:** Estabilidad, Telemetría, Vehículos.
- **IA:** Copiloto de inteligencia artificial.
- **Geofences:** Crear, editar y eliminar geocercas.
- **Datos:** Subir archivos, Ingesta automática.
- **Operaciones:** Operaciones unificadas, Alertas, Mantenimiento, Eventos, Análisis de rutas.
- **Reportes:** Reportes, Analytics.
- **Formación:** Visor, Casos, Comparador, Subida manual, Evaluación, Estudiantes, Visor operativo.
- **Sistema:** Administración, Configuración del sistema, Observabilidad, Base de Conocimiento, Diagnósticos, Estado del sistema.

Todas estas páginas están en estado **funcional** (conectadas al backend). La única ruta legacy (Gestión de flota) no aparece en el menú y se considera sustituida por Vehículos y Administración.

---

## 5. Qué falta (gaps actuales)

- **Observabilidad (P0.0):** No hay métricas de rendimiento del sistema, latencia de endpoints ni alertas de salud; es el **GATE** recomendado antes de escalar funcionalidades.
- **Notificaciones en tiempo real (P0.1):** No hay push en navegador ni centro de notificaciones; las alertas solo se ven en los dashboards.
- **Tendencias y evolución (P0.2):** Hay Analytics con datos reales pero no un dashboard de progreso/tendencias a 30/90/365 días con comparación de períodos.
- **API pública (P0.4):** No hay OpenAPI/Swagger ni documentación expuesta para integradores.
- **ML predictivo (P0.3), reportes automáticos programados (P1.5), comparador multi-sesión (P1.3), app móvil (P1.1), etc.:** Descritos en el roadmap como futuro.

Nada de esto bloquea el uso diario del MANAGER ni del ADMIN; lo que falta es sobre todo evolución y robustez operativa.

---

## 6. Qué estaría bien crear (recomendaciones del proyecto)

- **Corto plazo (GATE):** Observabilidad y rendimiento (métricas, logs, health checks, alertas de sistema).
- **Después:** Notificaciones en tiempo real (push/email, centro de notificaciones); API documentada (OpenAPI/Swagger); dashboard de tendencias (evolución de KPIs); reportes automáticos programados.
- **Medio plazo:** ML predictivo, comparador avanzado (varias sesiones), integración con mantenimiento/ERP.
- **Largo plazo:** App móvil, gamificación, simulador 3D, análisis de fatiga, biblioteca de vídeos, chat en sesiones.

---

## 7. Prioridad sugerida si se crean funcionalidades nuevas

1. **Observabilidad (P0.0)** – Sin esto no se puede medir el impacto de nada ni garantizar SLA. Primero métricas y alertas básicas, luego seguir con más funcionalidades.
2. **Notificaciones (P0.1)** – Las alertas críticas deben llegar al usuario sin tener que estar en la pantalla; centro de notificaciones y preferencias por usuario.
3. **API documentada (P0.4)** – OpenAPI 3.0 + Swagger UI para que clientes o integradores puedan conectar sin depender del frontend.
4. **Dashboard de tendencias (P0.2)** – Gráficas de evolución de KPIs (30/90/365 días) y comparación de períodos; refuerza el valor del Panel de Control.
5. **Reportes automáticos (P1.5)** – Envío programado (diario/semanal/mensual) por email con plantillas; reduce carga manual y mejora la adopción.

Orden recomendado: 1 → 2 → 3 → 4 → 5, usando la propia observabilidad para validar rendimiento y uso.

---

## 8. Diagrama de alto nivel (roles y flujo)

```mermaid
flowchart LR
    subgraph users [Usuarios]
        M[MANAGER]
        A[ADMIN]
    end

    subgraph present [Presente - Funcional]
        Dashboard[Panel KPIs Puntos Negros Velocidad Sesiones]
        Formacion[Formacion Visor Casos Comparador Subida]
        AdminOnly[Estabilidad Telemetria Vehiculos IA Geofences Operaciones Reportes Sistema]
    end

    subgraph future [Futuro Roadmap]
        Obs[Observabilidad]
        Notif[Notificaciones]
        API[API Documentada]
        Trends[Tendencias]
        ML[ML Predictivo]
    end

    M --> Dashboard
    M --> Formacion
    A --> Dashboard
    A --> Formacion
    A --> AdminOnly
    present -.->|siguiente| Obs
    Obs -.-> Notif
    Notif -.-> API
    API -.-> Trends
    Trends -.-> ML
```

---

## Documentación adicional

Para más detalle técnico y estado por ruta:

- **Inventario y estado por ruta/rol:** [ANALISIS-PAGINAS-Y-ROLES.md](ANALISIS-PAGINAS-Y-ROLES.md)
- **Roadmap completo:** [ROADMAP-FUNCIONALIDADES-FUTURAS.md](../ROADMAP-FUNCIONALIDADES-FUTURAS.md)
- **Resumen del roadmap:** [RESUMEN-ROADMAP.md](RESUMEN-ROADMAP.md)
- **Páginas en uso:** [PAGINAS_REALMENTE_EN_USO.md](../PAGINAS_REALMENTE_EN_USO.md)
