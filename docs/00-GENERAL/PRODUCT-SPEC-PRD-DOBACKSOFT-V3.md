# Especificación de producto — DobackSoft V3 (PRD consolidado)

**Versión:** 1.0 (consolidado desde README, AGENTS.md y reglas de producto)  
**Uso:** documento único para pruebas automatizadas, onboarding o generación de PRD externo.  
**Frontend dev:** `http://localhost:5174` | **API:** `http://localhost:9998`

---

## 1. Propósito y visión

**DobackSoft V3 (DobackSoft)** es una plataforma **multi-tenant** de **análisis de estabilidad y telemetría vehicular** (datos CAN/GPS) para **flotas profesionales** (bomberos, servicios de emergencia, transporte especializado, etc.).

**Valor principal (core vendible):**

- Gestión de **flota por organización** (vehículos, parques, zonas).
- **Ingesta** de archivos de sesión (CAN/GPS), **procesamiento** automático y generación de **eventos** y **KPIs**.
- Visualización de **estabilidad** y **telemetría**, **geocercas**, **alertas** y **mantenimiento**.
- **Reportes PDF** y exportación (incl. “1 clic” donde aplica).

**Complementario:** módulo de **Inteligencia Artificial** (chat, patrones, recomendaciones), **observabilidad** y **base de conocimiento** (ADMIN).

---

## 2. Usuarios y roles

| Rol | Alcance |
|-----|---------|
| **ADMIN** | Acceso global: todas las organizaciones, configuración del sistema, usuarios, observabilidad, base de conocimiento. Puede operar “como” otra organización vía mecanismos de administración documentados en el producto. |
| **MANAGER** | Solo su **organización**: flota, datos, reportes y administración operativa de su empresa. |

**Autenticación:** login con JWT (cookies httpOnly), refresh; registro según política del despliegue. OAuth Google opcional si está configurado.

**Aislamiento:** todos los datos de negocio deben estar filtrados por **organización**; un MANAGER no debe ver datos de otra org.

---

## 3. Flujo operativo obligatorio (end-to-end)

1. **Subida** de archivos (formulario y/o flujos de ingesta) asociados a vehículo/sesión.
2. **Procesamiento** automático (colas/jobs según entorno).
3. **Visualización** en paneles y módulos (estabilidad, telemetría, mapas).
4. **Comparación** donde el producto lo permita (p. ej. sesiones de estabilidad).
5. **Exportación** (PDF, Excel según pantalla).

Las pruebas E2E deben asumir que **sin login** solo son accesibles rutas públicas de auth y health; el resto requiere sesión.

---

## 4. Menú oficial V3 (módulos de la aplicación)

Orden conceptual de la aplicación web (SPA React):

| # | Módulo (UI) | Función resumida |
|---|-------------|------------------|
| 1 | **Panel de Control** | KPIs operativos, disponibilidad, tiempos, rotativo, incidencias, km; modo **TV Wall** (pantalla grande, KPIs destacados). |
| 2 | **Estabilidad** | Horas de conducción, km, tiempo con rotativo, incidencias por severidad, eventos críticos; gráficas y mapa de eventos GPS; **comparador solo entre sesiones de estabilidad**; **exportación PDF**. |
| 3 | **Telemetría** | Datos **CAN**, **mapa GPS**, **alarmas** por umbrales, comparador CAN/GPS en el mismo módulo (pestañas). |
| 4 | **Inteligencia Artificial** | Chat asistente, patrones detectados, recomendaciones; valor añadido al análisis operativo. |
| 5 | **Geofences** | CRUD de zonas; eventos entrada/salida, tiempo dentro, violaciones; integración con mapas/alertas. |
| 6 | **Operaciones** | **Eventos** del sistema, **alertas** (severidad, reglas, notificaciones donde estén activas), **mantenimiento** (calendario e historial). |
| 7 | **Reportes** | Generación de reportes (incl. PDF programados o bajo demanda según configuración). |
| 8 | **Administración** | Gestión de parques, vehículos, geocercas, zonas, usuarios MANAGER de la org, notificaciones (**ADMIN**; ruta típica `/administration`). |
| 9 | **Config. Sistema** | Panel ADMIN con usuarios/organizaciones y reportes automatizados (ruta típica `/admin`). |
| 10 | **Observabilidad** | ADMIN — métricas/diagnóstico del sistema (`/observability`). |
| 11 | **Base de Conocimiento** | ADMIN con permiso específico — documentación interna (`/knowledge-base`). |
| 12 | **Mi Cuenta** | Perfil y preferencias del usuario. |

**Formación (Training):** submódulo para **kiosk**, exámenes y sesiones de formación de conductores; puede usar flujo de auth propio (`training_token`) según despliegue. No sustituye al menú principal V3.

---

## 5. Requisitos funcionales clave (para pruebas)

- Tras login, el usuario accede al **ámbito** de su organización (MANAGER) o puede conmutar contexto como ADMIN según UI.
- **Subida de archivos:** validación de formato/ID de archivo; mensajes claros ante error (sin ID, duplicado, corrupto); opción de crear vehículo si no existe (donde esté implementado).
- **Mapas:** Leaflet/TomTom según pantalla; puntos GPS coherentes con eventos.
- **Geofences:** crear/editar/borrar zonas; listar eventos asociados.
- **Reportes/PDF:** generación sin exponer datos de otras organizaciones.

---

## 6. Requisitos no funcionales relevantes

- **Seguridad:** HTTPS en producción; CSRF en flujos web; rate limit en login/registro.
- **i18n:** interfaz disponible al menos en **es / en / fr** según configuración.
- **Rendimiento:** listas y mapas pueden ser pesados; scroll permitido en dashboards extensos.

---

## 7. Stack técnico (contexto para pruebas)

- **Frontend:** React 18, Vite, TypeScript, Tailwind, Zustand + React Query + Context; puerto **5174**. Detalle: `docs/FRONTEND/ARCHITECTURE.md`.
- **Backend:** Node.js, Express, Prisma, PostgreSQL + PostGIS, Redis/BullMQ según entorno; puerto **9998**.
- **Health:** `GET /health` y `GET /api/health` para comprobar API viva.

---

## 8. Alcance explícito para herramientas de test

- **Probar primero:** login → Panel → navegación por menú V3 → una ruta crítica de Estabilidad o Telemetría (si hay datos de prueba).
- **Cuenta de prueba:** usar usuario MANAGER de una org de staging/demo; no usar credenciales de producción en formularios externos.
- **Fuera de alcance habitual de “producto web”:** `apps/artificial-world` (experimental), integraciones opcionales no levantadas en dev (Valhalla, S3, push incompleto).

---

## 9. Referencias en el repositorio

- Visión y módulos: `README.md`
- Reglas de negocio multi-tenant y admin: `AGENTS.md`
- Stack frontend (estado, librerías): `docs/FRONTEND/ARCHITECTURE.md`
- Inicio local: `docs/00-INICIO/INICIAR-SISTEMA-COMPLETO.md`

---

*Documento generado para unificar criterio de producto y pruebas. Actualizar si cambia el menú V3 o el contrato de roles.*
