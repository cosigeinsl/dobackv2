# DobackSoft (StabilSafe V3) – Resumen para primera reunión

Versión corta (1–2 páginas) para presentación inicial a cliente.  
Documento completo: [VISION-PARA-CLIENTE.md](VISION-PARA-CLIENTE.md).

---

## Qué es

**DobackSoft** (StabilSafe V3) es una plataforma web para **gestión operativa y formación** de flotas de vehículos de emergencia (p. ej. bomberos): telemetría GPS/CAN, análisis de estabilidad y velocidad, sesiones de conducción, formación de conductores y KPIs ejecutivos. Multi-tenant por organización; roles principales: **MANAGER** (operativo) y **ADMIN** (configuración y sistema).

---

## Qué ve el MANAGER (lo que funciona hoy)

El MANAGER tiene un menú reducido con **8 opciones**, todas operativas y con datos reales:

| Opción | Qué hace |
|--------|----------|
| **Panel de Control** | KPIs, métricas, filtros (vehículo/fecha/parque), exportación PDF, modo TV Wall |
| **Puntos Negros** | Mapa de calor, ranking de zonas críticas, eventos de estabilidad |
| **Velocidad** | Violaciones, zonas críticas, clasificación DGT, mapa con trazas |
| **Sesiones** | Lista de sesiones, timeline, rutas GPS, exportación, narrativas IA |
| **Visor Operativo** | Reproducción de sesiones, mapa, métricas, 3D, guardar caso, evaluar |
| **Casos de estudio** | Casos guardados, filtros, favoritos |
| **Comparador** | Dos visores lado a lado, sincronización, mapa compartido |
| **Subida manual** | Subida de archivos para formación |

Además puede tener **Ingesta** (si tiene permiso) y **Perfil**. Todo filtrado por su organización.

---

## Próximos pasos recomendados

1. **Observabilidad** – Métricas y alertas del sistema (base antes de escalar).
2. **Notificaciones** – Push/email y centro de notificaciones para alertas críticas.
3. **API documentada** – OpenAPI/Swagger para integradores.
4. **Dashboard de tendencias** – Evolución de KPIs (30/90/365 días).
5. **Reportes automáticos** – Envío programado por email (diario/semanal/mensual).

Detalle y roadmap completo en [VISION-PARA-CLIENTE.md](VISION-PARA-CLIENTE.md) y [RESUMEN-ROADMAP.md](RESUMEN-ROADMAP.md).
