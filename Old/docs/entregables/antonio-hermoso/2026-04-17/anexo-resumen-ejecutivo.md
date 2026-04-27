# Resumen Ejecutivo — 16-17 abril 2026

**Proyecto:** DobackSoft V3 · CMadrid · dobackhums.com
**Responsable:** Antonio Hermoso
**Periodo:** 16-17 abril 2026 (dos días intensivos)
**Destinatario:** Dirección

---

## 1. En una frase

Se han recuperado los servicios caídos, se ha publicado la web corporativa con formación interactiva, y se ha detectado y corregido un fallo importante en el cálculo de velocidad media que afectaba al PDF enviado al cliente — pendiente recalcular el histórico antes del próximo envío.

---

## 2. Situación de partida

- El servidor de producción se reiniciaba solo cada pocas horas y el cliente veía el panel intermitente.
- El PDF organizacional enviado a CMadrid tenía velocidades imposibles (infracciones de "límite 0 km/h") y tipos de evento ilegibles.
- Se detectó una sospecha inicial de pérdida masiva de datos en uno de los vehículos.
- Había carpetas con archivos dispersos entre ubicaciones antiguas y nuevas, sin consolidar.

---

## 3. Lo que se ha hecho

### 3.1 Recuperación del servidor

**Por qué se caía.** El contenedor del backend tenía 512 MB de memoria para procesar archivos de hasta 60 MB. Con sesiones largas, el sistema operativo mataba el proceso y el servicio reiniciaba. Además, el sistema de colas dejaba un candado tras cada crash que bloqueaba el siguiente arranque.

**Acciones:**
- Memoria ampliada a 4 GB temporalmente para absorber la reingesta masiva. Se volverá a 2 GB (valor normal) al terminar.
- Script de arranque corrige el candado huérfano automáticamente.
- Despliegue verifica con *health-check* que el servicio responde sano antes de declararse exitoso. Antes un despliegue "verde" podía significar "servicio caído" sin aviso.

**Resultado:** servicio estable; ya no hay reinicios automáticos.

### 3.2 Web dobackhums.com

Puesta en producción con certificado SSL. Incluye:
- Sección de formación interactiva (DobackHUMS).
- Manuales consultables.
- Asistente IA para resolver dudas del cliente.

### 3.3 Calidad de datos

**Observación inicial alarmante, luego retractada:** parecía que el vehículo 41.21 había perdido el 84 % de sus datos históricos. Tras verificación, era un **error de interpretación del identificador** — 41.21 corresponde internamente a DOBACK023 (62 fechas), no a doback028 (155 fechas). No había pérdida real. La reingesta completa se mantuvo como operación de limpieza preventiva para evitar ambigüedades futuras.

**Observación confirmada:** la velocidad media reportada en informes y panel divergía de la velocidad real del GPS. Revisados 23 días representativos de los últimos 3 meses sobre datos de producción reales; en la mitad de los casos la diferencia superaba el 100 %. En el caso extremo (vehículo 11.30 el 24 de marzo) el informe decía 32 km/h cuando el GPS indicaba 0,48 km/h — una diferencia de 66 veces.

**Causa confirmada.** La velocidad se reconstruía a partir de la distancia entre puntos GPS y el tiempo entre ellos. Cuando el GPS toma pocas muestras al día, esa reconstrucción sobreestima mucho. Además, todos los tramos pesaban igual en el promedio (un intervalo de 10 segundos valía lo mismo que uno de 20 minutos), lo que sesgaba la media hacia tramos con muestreo denso.

**Corrección aplicada.** Nueva fórmula de media ponderada por duración del intervalo. Decisión registrada formalmente como estándar del producto. Test automático añadido para que este fallo no pueda reintroducirse sin darse cuenta.

### 3.4 Limpieza de datos falsos en la plataforma

Se detectaron y retiraron **tres focos de datos ficticios** que servían números aleatorios al panel o al cliente:

1. **Tres pantallas del panel de operaciones** (estadísticas de tiempo, velocidad y geocercas) mostraban números al azar. Ahora declaran "no implementado" explícitamente — mejor no mostrar nada que mostrar mentiras.
2. **Módulo de Reportes de Emergencia:** declarado "deshabilitado" desde hace meses, pero por debajo seguía generando datos falsos. Retirado completamente del servidor (unas 1.000 líneas de código "zombi"). El frontend detecta la retirada y marca el módulo como "inactivo".
3. **Servicio de Análisis de Zonas de Riesgo:** nunca llegó a estar conectado a ningún panel. Unas 700 líneas de código generando estadísticas inventadas. Retirado.

**Impacto:** el sistema ya no puede mostrar datos falsos al cliente por accidente en estas rutas. Eran "trampas" que una reactivación accidental podría haber puesto de nuevo en producción.

### 3.5 PDF del cliente

Se corrigieron tres defectos del PDF organizacional:
- Infracciones con "límite 0 km/h" (el sistema de mapas fallaba y se tomaba 0 como límite real). Ya no aparecen.
- Tipos de evento aparecían truncados o con códigos internos ilegibles. Ahora se muestran humanizados.
- Eventos con varios tipos agrupados (separados por coma) también se humanizan.

### 3.6 Infraestructura de archivos

- 129 archivos recientes del FTP tenían permisos que el servicio backend no podía leer. Permisos corregidos. Pendiente aclarar con el proveedor del dispositivo por qué el FTP sube con permisos restrictivos.
- 52 archivos huérfanos en la carpeta antigua (`datos_doback/`) consolidados a la carpeta activa (`datosDoback/doback025/`).
- Reingesta completa desde cero en servidor y entorno local para tener una base idéntica y limpia.

### 3.7 Panel de administración

- Los botones de crear y editar usuario/vehículo no hacían nada (el diálogo nunca se abría). Corregido.
- La ruta `/admin` estaba accesible para cualquier usuario autenticado. Ahora sólo ADMIN y GLOBAL_ADMIN entran.
- Añadida página de pruebas HUMS con 11 secciones interactivas del plan de pruebas.

---

## 4. Estado de las tarjetas del tablero

| # | Tarjeta | Estado | % | Próximo paso |
|---|---------|:------:|:-:|-------------|
| 1 | Crear y validar panel de control | En curso | 75 % | Estadísticas admin reales + botones del área de Sistema |
| 2 | Trazabilidad de ingesta de datos | En curso | 65 % | Esperar fin de reingesta + verificación cruzada |
| 3 | Arreglar Login y FTP producción | **HECHO** | 100 % | — |
| 4 | Pruebas Doback Élite | En curso | 40 % | Guardar resultados en BD y cotejo automático |
| 5 | Estructurar módulo Training | En curso | 80 % | Reunión para priorizar (Weetfleet, certificados) |
| 6 | Acceso API Weetfleet | Bloqueado | 0 % | Reunión con Weetfleet |
| 7 | Estructurar proyectos Cosigein | Pendiente | 10 % | Decidir si transferir repositorio |
| 8 | Implementar entregables | En curso | 65 % | Automatizar envío a Trello |
| 9 | Web corporativa dobackhums.com | **HECHO** | 100 % | LIVE con SSL |
| 10 | Informes semanales | En curso | — | Recurrente |
| 11 | Pruebas de eventos | En curso | 55 % | Dataset de referencia + comparación automática |
| 12 | Auditoría técnica v15 | En curso | ~80 % | Trabajos restantes requieren decisión de producto |

---

## 5. Pendientes críticos (por orden de urgencia)

1. **Esperar fin de reingesta** (VPS + Local) — ~1 h restante al cierre del día.
2. **Verificación cruzada** de que servidor y entorno local ven las mismas sesiones por vehículo y día.
3. **Recalcular los 90 últimos días de velocidad media** con la fórmula nueva — obligatorio antes del próximo PDF al cliente.
4. **Revertir la memoria del servidor** a 2 GB tras reingesta.
5. **Activar la revisión diaria automática** de datos (script ya creado, falta programarlo en el cron).
6. **Investigar con proveedor del dispositivo** los permisos FTP restrictivos.

---

## 6. Valoración global

**Madurez del proyecto: 7/10** (subido desde 6,5 tras el cierre masivo de la auditoría técnica y la confirmación — con datos de producción reales — del fallo de velocidad media, que ahora está corregido y protegido por test automático).

**Puntos fuertes consolidados esta semana:**
- Infraestructura de datos sólida una vez configurada (1.782 archivos detectados y en procesamiento).
- Arquitectura multi-cliente verificada y **protegida automáticamente en CI** — cualquier cambio futuro que rompa la separación entre organizaciones bloquea el despliegue.
- Módulo de formación completo (43 endpoints, autenticación separada, sistema de evaluaciones).
- Web corporativa dobackhums.com LIVE.
- Retirada de ~2.700 líneas de código "zombi" que podían devolver a mostrar datos falsos al cliente.

**Puntos débiles persistentes:**
- La ingesta no se autoarregla: archivos con permisos incorrectos o servidor con poca memoria causan pérdida silenciosa. Con el nuevo script automatizado esto dejará de ser silencioso.
- El servidor de producción tiene que vivir con 2 GB en régimen normal; para operaciones pesadas como esta reingesta hace falta ampliar temporalmente.
- La base de datos local no se mantiene sincronizada automáticamente con producción — un *rsync* periódico o export/import mensual resolvería buena parte del problema.
- Los KPIs históricos siguen con la fórmula vieja hasta que se relance el recálculo de los 90 últimos días.

**Recomendación principal para dirección:**

Antes de enviar el próximo PDF organizacional al cliente, **recalcular los últimos 90 días de velocidad media con la fórmula corregida**. El fix ya está en el sistema, sólo hay que relanzar el recálculo sobre el rango histórico. Sin eso, el próximo PDF seguiría mostrando los mismos valores sesgados que hemos detectado esta semana.
