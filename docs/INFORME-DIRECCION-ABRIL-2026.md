# DobackSoft — Informe para Dirección
**Abril 2026**

---

## En una frase

En 6 meses, una persona construyó una plataforma de telemetría vehicular que procesa 34 millones de mediciones de 4 camiones de bomberos en tiempo real, detecta riesgos de vuelco, excesos de velocidad, y genera informes operativos. Está en producción con Bomberos de la Comunidad de Madrid.

---

## Qué hace DobackSoft

Cada camión de bomberos lleva un dispositivo del tamaño de un móvil (Doback). Este dispositivo mide 10 veces por segundo:
- Si el camión está en riesgo de volcarse (acelerómetros, giroscopio)
- Dónde está y a qué velocidad va (GPS)
- Si tiene las luces de emergencia encendidas (datos del vehículo)

DobackSoft recoge esos datos, los analiza, y produce:
- **Alertas** cuando un camión está en peligro
- **Informes** de cómo conduce cada vehículo
- **Métricas** diarias por camión (km recorridos, tiempo en emergencia, incidencias)
- **Mapas** de dónde ocurren los eventos
- **Formación** — módulo para evaluar a bomberos en prácticas de conducción

---

## Los números

| Dato | Valor |
|------|-------|
| Tiempo de desarrollo | 6 meses (octubre 2025 – abril 2026) |
| Horas de trabajo estimadas | ~330 horas |
| Equipo | 1 persona (Antonio Hermoso) + herramientas de IA |
| Datos procesados | 34 millones de mediciones |
| Sesiones de conducción | 1,355 |
| Días en producción | 193 (continuo, 24/7) |
| Cliente activo | Bomberos de la Comunidad de Madrid |
| Dispositivos instalados | 8 (4 activos, 4 en espera) |
| Parques de bomberos | 2 (Alcobendas, Rozas) |

---

## Cómo se construyó

### Octubre – Diciembre 2025: Los cimientos
Se diseñó la arquitectura desde cero. Se construyó el sistema que recibe datos de los dispositivos, los parsea, los almacena, y los muestra en un dashboard web. Se instalaron los primeros dispositivos en los camiones.

**Resultado:** Primera versión funcional. Los datos fluyen de los camiones al servidor.

### Enero – Marzo 2026: Las funcionalidades
Se añadieron los módulos de negocio: detección de eventos de estabilidad, violaciones de velocidad comparando con los límites reales de cada calle de Madrid (385.000 vías mapeadas), geocercas (zonas geográficas con alertas), KPIs operativos, módulo de formación con RFID para identificar conductores, y un copiloto de IA (FleetMind) basado en GPT-4o.

**Resultado:** 15 módulos funcionales. Plataforma completa para gestión de flotas de emergencia.

### Abril 2026: El cierre de calidad
Sprint intensivo de 2 días para cerrar deuda técnica. Se corrigieron 7 vulnerabilidades de seguridad críticas, se limpió el código (9.000 líneas eliminadas), se unificó el panel de administración, se eliminaron datos falsos que se mostraban en producción, y se formalizó la auditoría de calidad.

**Resultado:** El producto pasó de una puntuación de calidad de 4.2/10 a 6.2/10.

---

## Velocidad real

| Release | Horas reales | Qué se hizo |
|---------|:------------:|-------------|
| v3.0 | ~310h en 6 meses | Plataforma completa desde cero |
| v4.0 | ~10h en 1 día | Cierre de seguridad y calidad |
| v5.0 | ~5h en 1 día | Consolidación de auditoría y KPIs |
| **Total** | **~325h** | **Producto en producción con 1 cliente** |

Para contexto: una plataforma de esta complejidad (15 módulos, 34M registros, real-time, IA, multi-tenant) desarrollada de manera tradicional requeriría un equipo de 4-5 personas durante 12-18 meses (~4.000-8.000 horas). Se ha conseguido en ~325 horas gracias a la combinación de un desarrollador senior experimentado con herramientas de IA como copiloto.

---

## Lo bueno — con honestidad

### Lo que funciona bien
- **El pipeline de datos es sólido.** 34 millones de mediciones procesadas con 0 errores en la ingesta.
- **La trazabilidad es excelente.** Cada evento se puede rastrear hasta la medición raw original. Cada regla de detección está versionada.
- **La seguridad se ha endurecido.** 7 vulnerabilidades críticas cerradas. Validación de datos en 45+ endpoints.
- **El despliegue es automático.** Código → pruebas → producción sin intervención manual.

### Lo que requiere atención
- **La velocidad de desarrollo tiene un coste.** En las últimas 48 horas se hicieron 53 cambios al código con 3 herramientas de IA trabajando en paralelo. Uno de esos cambios rompió la compilación porque no se verificó antes de publicar. Esto se detectó y corrigió, pero señala la necesidad de un proceso más riguroso.
- **La cobertura de tests es baja (15%).** El producto funciona, pero no hay suficiente red de seguridad automatizada para detectar regresiones cuando se hacen cambios rápidos.
- **La interfaz no es responsive.** En pantallas de 14" (portátiles estándar) algunos elementos se cortan. En móvil no es utilizable.
- **Hay un solo desarrollador.** Si Antonio no está disponible, nadie puede mantener el sistema. La documentación técnica se ha mejorado significativamente, pero sigue siendo un riesgo.

---

## Lo que viene

### Prioridad inmediata (mayo 2026)

**1. Testing de firmware con vehículo real**
Antonio va a usar su coche personal con un dispositivo Doback de firmware nuevo para probar todos los tipos de eventos: frenadas, aceleraciones, curvas, estabilidad. El objetivo es categorizar cada tipo de evento y ajustar los umbrales de detección con datos reales, no simulados.

**Por qué importa:** Los umbrales actuales se definieron teóricamente. Con datos de un vehículo controlado se pueden calibrar para eliminar falsos positivos (el vehículo 11.11 tenía 12 veces más alertas que los demás por un problema de calibración del sensor).

**2. Módulo de formación para 200 usuarios diarios**
El módulo de formación será usado por aspirantes a bombero en sus pruebas de conducción. Cada sesión de práctica debe quedar registrada, evaluada, y ser auditable — porque de ella depende que alguien entre o no al cuerpo de bomberos.

**Por qué importa:** Esto no es un dashboard que mira 4 camiones. Son 200 personas al día evaluándose, con consecuencias legales si los datos no son correctos. El módulo ya existe (auth RFID, kiosks, evaluaciones) pero necesita ser auditado a fondo y escalado.

### Medio plazo (junio – agosto 2026)

- Mapa en tiempo real de la flota (la infraestructura WebSocket existe, falta la visualización)
- Informes automáticos semanales/mensuales por email
- Perfiles de conductor (evaluación por persona, no solo por vehículo)
- Testing automatizado al 30%+ de cobertura

### Largo plazo (2027)

- Segundo y tercer cliente
- Modelo de suscripción (SaaS)
- App móvil para coordinadores
- Certificación para licitaciones públicas

---

## ¿Cuántos clientes puede servir?

**Hoy:** 1 cliente (Bomberos CMadrid). El sistema está dimensionado para este volumen.

**Con ajustes menores (1-2 meses):** 2-3 clientes. La arquitectura multi-tenant ya existe. El onboarding de un nuevo cliente requiere: instalar dispositivos Doback, crear la organización en el sistema, configurar la subida de datos. Estimación: 2 semanas por cliente nuevo.

**Para escalar a 10+ clientes:** Se necesita automatizar el onboarding (hoy es manual), añadir facturación, mejorar el aislamiento entre clientes, y mover a una infraestructura con más recursos (el servidor actual tiene 2GB de RAM y 193GB de disco).

---

## Inversión vs. retorno

| Concepto | Valor |
|----------|-------|
| Horas invertidas | ~330h |
| Coste estimado (1 dev senior + AI tools) | Coste interno de Antonio + suscripciones AI |
| Producto equivalente en mercado | No existe exactamente — los competidores (Geotab, Samsara) cuestan 25-40€/vehículo/mes y no tienen el módulo de estabilidad ni formación de bomberos |
| Valor potencial con 50 vehículos × 30€/mes | 18.000€/año |
| Valor potencial con 200 vehículos (3 clientes) | 72.000€/año |
| Valor del módulo de formación (200 usuarios/día) | Difícil de cuantificar — es un requisito de la administración pública, no un producto de mercado |

---

## Conclusión

DobackSoft es un producto real que funciona en producción con datos reales de bomberos. Se construyó en un tiempo y con unos recursos extraordinariamente reducidos gracias a la combinación de experiencia senior con herramientas de IA.

Los dos próximos hitos — calibración de firmware con datos de vehículo real y escalado del módulo de formación a 200 usuarios diarios — son los que convierten el producto de un prototipo avanzado en una plataforma de producción seria.

El riesgo principal no es técnico — es operativo. Un solo desarrollador, velocidad alta, y tests insuficientes. La recomendación es: consolidar antes de escalar.

---

*Antonio Hermoso González*
*Abril 2026*
