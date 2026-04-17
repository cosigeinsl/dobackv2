# Resumen Ejecutivo — 16-17 abril 2026

**Proyecto:** DobackSoft V3 — CMadrid
**Responsable:** Antonio Hermoso
**Periodo:** 16-17 abril 2026 (2 días intensivos)

---

## 1. Situación inicial (16 abr mañana)

El reporte PDF organizacional de CMadrid (100 páginas) fue auditado línea por línea. Se descubrieron problemas graves de integridad de datos que afectaban la fiabilidad de los informes al cliente.

## 2. Hallazgos críticos

### Datos
- **Análisis inicial reportó pérdida masiva de datos (84% en 41.21) — RETRACTADO tras verificación.** El mapeo identifier→vehículo en la BD es correcto. 41.21 usa DOBACK023 (62 fechas raw), no doback028 (155 fechas). La reingesta completa desde cero sigue siendo valiosa para garantizar cobertura total.
- **Falsos positivos de velocidad** en TODOS los vehículos (speedLimit=0 por fallo de Valhalla/OSM)
- **Bases de datos local y VPS completamente divergentes** (0 sesiones en común)

### Infraestructura
- **OOM crónico**: container backend con 512 MB para procesar archivos de 60 MB
- **Permisos FTP**: 129 archivos recientes con permisos 600 (ilegibles por el backend)
- **52 archivos huérfanos** en carpeta legacy (datos_doback) nunca consolidados

### Código
- **Panel admin**: botones de crear/editar usuario y vehículo rotos (Dialog nunca renderizado)
- **Ruta /admin sin protección de rol** (cualquier usuario autenticado accedía)
- **Tipos de evento ilegibles en PDF** (truncamiento + raw values sin humanizar)

## 3. Acciones ejecutadas

### Fixes deployados en producción (3 commits, CI+deploy OK)
| Commit | Fix |
|--------|-----|
| `7734bbbe` | Filtros speedLimit>0 en 4 queries de reporte + --to-date en regenerar-datos-sesiones.ts |
| `5b99d34d` | humanizeEventType() en PDF + columna Tipo ensanchada |
| `3c9f04a2` | Soporte compound types (comma-separated) en humanizeEventType |

### Operaciones en producción
- Regeneración 5,246 eventos estabilidad para vehículo 11.11 (antes: 436)
- Reemplazo 400 eventos legacy por 1,374 v2.1 para octubre 2025
- Consolidación 52 archivos huérfanos de datos_doback → datosDoback/doback025/
- Corrección permisos 129 archivos FTP (chmod o+r)
- Reingesta COMPLETA desde cero: 1,782 jobs de 1,799 archivos raw (EN CURSO)

### Infraestructura
- Container backend: 512 MB → 4 GB (temporal para ingesta)
- Node heap: --max-old-space-size=3072 para procesamiento pesado
- **dobackhums.com actualizada**: Flask + gunicorn + nginx + SSL (systemd service)

### Código (pendiente commit)
- Dialog crear/editar usuario y vehículo implementados en UnifiedAdmin
- Ruta /admin protegida con allowedRoles=['ADMIN']
- TestChecklistPage.tsx creado (11 secciones interactivas del plan de pruebas HUMS)
- Link Test Checklist añadido a navegación admin

### Gestión de proyecto
- 8 tarjetas Trello actualizadas con estado REAL verificado contra código
- 2 tarjetas nuevas creadas (Entregables Diarios + Semanales)
- 1 tarjeta movida a HECHO (FTP producción)
- 1 tarjeta eliminada (sin título)
- Módulo Training auditado (43 endpoints, pendientes documentados)
- Estructura Cosigein GitHub analizada (org existe con 1 repo)
- Sistema de entregables operativo (E1 diario + E2 semanal, formato norma v2)

## 4. Estado actual de cada tarjeta

| # | Tarjeta | Estado | % | Próximo paso |
|---|---------|:------:|:-:|-------------|
| 1 | Crear y validar panel de control | EN CURSO | 70% | getAdminStats real + botones Sistema |
| 2 | Trazabilidad ingesta de datos | EN CURSO | 60% | Esperar ingesta + post-procesamiento + verificación |
| 3 | Arreglar Login y FTP producción | **HECHO** | 100% | — |
| 4 | Hacer pruebas Doback Élite | EN CURSO | 40% | Persistir en BD + auto-populate cotejo |
| 5 | Definir y estructurar Training | EN CURSO | 80% | Reunión para definir pendientes (Weetfleet, certs) |
| 6 | Conseguir acceso API Weetfleet | BLOQUEADO | 0% | Reunión con Weetfleet |
| 7 | Estructurar proyectos Cosigein | PENDIENTE | 10% | Decidir si transferir dobackv2 a org cosigein |
| 8 | Implementar entregables | EN CURSO | 60% | Automatizar con cron + Trello API |
| 9 | Página web Cosigein | **HECHO** | 100% | dobackhums.com LIVE |
| 10 | Informes semanales | EN CURSO | — | Recurrente |
| 11 | Pruebas de eventos | EN CURSO | 50% | Golden dataset + auto-compare |

## 5. Pendientes críticos (por orden)

1. **Esperar fin de ingestas** VPS + Local (en curso, ~1h estimado)
2. **Post-procesamiento**: regenerar eventos, violaciones, segmentos, KPIs en ambos entornos
3. **Verificación cruzada** VPS ↔ Local (sesiones por vehículo/día deben coincidir)
4. **Revertir docker memory** VPS de 4 GB a 2 GB después de la ingesta
5. **Commit** cambios frontend (Dialogs, TestChecklist, Navigation, routes)
6. **getAdminStats endpoint** real en backend (actualmente stub a 0)
7. **Automatizar entregables** con cron + Trello API

## 6. Valoración global

**Score de madurez del proyecto: 6.5/10** (score audit v14 corregido: DATA-08 era error de análisis; score de integridad de datos pre-fix corregido de 2/10 a 4/10)

**Fortalezas:**
- Pipeline de datos sólido una vez configurado (1,782 archivos detectados y procesados)
- Arquitectura multi-tenant verificada y funcional
- Módulo Training completo (43 endpoints, auth separada, evaluaciones)
- Sistema de auditoría robusto (16 agentes, v14 con 70 findings)
- dobackhums.com deployada con formación interactiva

**Debilidades:**
- La ingesta no es self-healing: archivos con permisos incorrectos o OOM causan pérdida silenciosa de datos
- El panel admin tiene UI rota (stubs, botones sin handler) que da mala impresión
- El container de producción tiene 512 MB para una app que necesita 2-4 GB
- No hay monitoreo automático de cobertura de datos (el análisis erróneo de DATA-08 pasó desapercibido hasta auditoría manual)
- La BD local no se mantiene sincronizada con producción

**Recomendación principal:** Después de la reingesta, implementar un **health check de datos diario** automatizado que compare archivos raw vs sesiones en BD y alerte si hay discrepancias > 5%. Garantiza detección temprana de cualquier problema real de cobertura.
