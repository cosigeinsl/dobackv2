# Cierre de auditoría técnica v15 — 17 abril 2026

**Proyecto:** DobackSoft V3 | **Responsable:** Antonio Hermoso
**Periodo:** 17 abril 2026 (sesión intensiva en paralelo con la reingesta de datos)
**Destinatario:** Dirección (resumen no técnico)

---

## 1. Qué es esta auditoría

La auditoría v15 es una revisión interna completa del sistema, hecha por mí, orientada a detectar **datos falsos**, **fallos de seguridad entre clientes** y **código zombi** — partes del sistema que, por diseño o por accidente, podían mostrar al cliente información que no era real o dejar expuesta información de un cliente a otro.

Se revisaron unos **57 puntos** clasificados por gravedad. Al final de esta semana quedan **45 cerrados (unos 80 %)**.

---

## 2. Lo cerrado esta sesión — 8 puntos críticos

### 2.1 Velocidad media divergente (el más importante)

**Hallazgo.** La velocidad media que aparece en informes y panel no coincidía con la velocidad real del GPS. Medición sobre 23 días representativos de los últimos 3 meses en producción: diferencia mediana del 17,9 %, y en 8 de 23 días la diferencia superaba el 100 %. Caso extremo: vehículo 11.30 el 24 de marzo — informe 32 km/h, GPS 0,48 km/h (diferencia de 66 veces).

**Hipótesis inicial** (planteada en la auditoría): el cálculo era una fórmula "ponderada especial" llamada EWMA. **Descartada** tras revisar el historial del código: siempre fue un promedio aritmético simple.

**Causa real confirmada:** dos decisiones sin documentar se combinaban para producir el sesgo:
1. El sistema **reconstruía la velocidad** a partir de la distancia entre puntos GPS consecutivos. Cuando el GPS toma pocas muestras al día, esta reconstrucción sobreestima la velocidad.
2. **Todos los tramos pesaban igual** en el promedio (un intervalo de 10 segundos valía lo mismo que uno de 20 minutos), lo que favorecía tramos con muestreo denso y desvirtuaba la media.

**Solución.** Fórmula corregida — la media ahora pondera cada tramo por su duración real. **Test automático** añadido para que este fallo no pueda reintroducirse. **Decisión formal** documentada como estándar del producto (para que en el futuro nadie vuelva a cambiar la fórmula sin saber por qué era así).

**Pendiente.** Recalcular los 90 últimos días con la fórmula nueva **antes del próximo PDF al cliente**. El código ya está en el sistema; sólo hay que relanzar el recálculo sobre el rango histórico.

### 2.2 Panel de operaciones mostraba datos inventados

Tres pantallas del panel (estadísticas de tiempo por zona, estadísticas de velocidad, estadísticas de geocercas) devolvían números generados al azar. Nunca se había implementado la lógica real; quedaron restos de "demo".

**Solución.** Los tres endpoints ahora responden explícitamente "no implementado". El frontend detecta la respuesta y deja de mostrar números falsos. **Test automático** añadido para que alguien no "rellene" estos huecos con datos falsos en el futuro sin darse cuenta.

### 2.3 Sesiones de formación contaminaban los KPIs operativos

Los resúmenes diarios, el panel y los KPIs de flota incluían las sesiones del módulo de formación (DobackElite) mezcladas con las sesiones reales de flota. Una sesión de formación típicamente es un vehículo parado en un simulador; mezclarlas bajaba los indicadores operativos.

**Solución.** Cuatro puntos de entrada de datos de flota filtran ahora las sesiones de formación. El módulo de formación mantiene su propia vista independiente. **Test automático** añadido para que el filtro no se caiga en un cambio futuro.

### 2.4 Módulo "Reportes de Emergencia" — código zombi

El módulo estaba marcado como "deshabilitado" desde una auditoría anterior (meses atrás), pero bajo el capó seguía generando **datos completamente inventados** con valores de "incidentes", "tiempo de respuesta", "coste" y "víctimas" todos al azar. Si alguien reactivaba sin querer la ruta, el cliente recibía información falsa presentada como real.

**Solución.** Retirado completamente: ~1.000 líneas de código eliminadas del servidor. El frontend detecta la retirada y marca el módulo como "inactivo" (que es la realidad). **Ya no puede reactivarse por accidente.**

### 2.5 Servicio de "Análisis de Zonas de Riesgo" — también zombi

Servicio de ~700 líneas que generaba "incidentes históricos", "víctimas" y predicciones de riesgo a 12 meses todo con números al azar. La auditoría sospechaba que no estaba conectado a ningún panel. **Confirmado:** no lo estaba. Retirado.

### 2.6 Lectura de KPIs históricos sin filtro por cliente

Una función del sistema leía KPIs históricos usando un identificador de cliente guardado en un campo interno que podía quedar vacío en determinadas condiciones. En la práctica nunca se llamaba desde ningún sitio, pero era una puerta lateral peligrosa.

**Solución.** Función eliminada (no tenía usuarios). Si en el futuro se necesita, hay una alternativa que ya pide el cliente como parámetro obligatorio.

### 2.7 Gate de seguridad automática en despliegue

El sistema tiene un escáner automatizado que detecta cambios que puedan saltarse el aislamiento entre clientes. Hasta esta semana ese escáner era **informativo** (avisaba pero no bloqueaba). Cualquier cambio futuro podía saltarse la separación entre clientes sin que nadie se diera cuenta.

**Solución aplicada en dos partes:**
- El escáner se afinó con reglas más precisas y bajó la cuenta de "sospechas" de 132 a 62 (53 % de reducción — muchas no eran problemas reales).
- Se añadió un **candado** al sistema de despliegue: si un cambio futuro introduce una 63.ª sospecha nueva, el despliegue **se bloquea automáticamente**. La deuda preexistente se tolera, pero ninguna deuda nueva entra al sistema en silencio.

---

## 3. Magnitud de lo retirado

- **~2.720 líneas de código zombi eliminadas** (servicios que generaban números falsos detrás de señales inconsistentes de "deshabilitado").
- **12 casos de prueba automáticos** añadidos en 3 tests nuevos. Todos verdes.
- **Decisión formal (ADR)** documentando la fórmula correcta de velocidad media.
- **10 commits** aplicados en dos ramas del código (rama de trabajo + rama de producción).

---

## 4. Qué queda abierto

- **1 trabajo de refactor grande** relacionado con cómo el frontend pide datos al backend (funciona bien, pero hay duplicación). Requiere decisión de producto.
- **Varios trabajos de responsive y consolidación de navegación** que son decisiones de UX, no bugs.
- **Documentación OpenAPI** de los endpoints más usados.
- **Tests con archivos raw de ejemplo** — requiere que el cliente nos envíe un set representativo de archivos crudos para el parser.

Ningún trabajo restante es urgente ni bloqueante para el cliente. Todos son mejoras incrementales.

---

## 5. Valoración

**Antes de esta sesión:** la plataforma tenía varios puntos donde, si alguien reactivaba un módulo por accidente o cambiaba la fórmula correcta, podía terminar mostrando al cliente datos completamente inventados. Algunos de estos riesgos llevaban meses "dormidos" tras señales de "deshabilitado" que no eran verdad del todo.

**Después de esta sesión:**
- El código zombi está **físicamente retirado del servidor**.
- El cálculo principal de velocidad está **corregido y protegido por test**.
- El filtro entre clientes está **protegido por un gate automático** en el despliegue — nadie puede saltárselo sin que el CI se lo diga.
- Las decisiones importantes están **documentadas formalmente** (ADR) para que el próximo desarrollador no vuelva a "arreglarlas" por error.

**Recomendación para dirección:** antes de enviar el próximo PDF al cliente, asegurarse de recalcular los 90 últimos días con la fórmula nueva. Es la única consecuencia externa pendiente de esta semana.

---

## 6. Próximos pasos

1. Recalcular 90 días de velocidad media (una única operación manual).
2. Enchufar el script de revisión diaria al cron (automatización).
3. Decidir con producto si se abordan los refactors grandes restantes (T6-02, T11).
4. Revisar con el proveedor del dispositivo por qué el FTP sube con permisos restrictivos.

---

*Documento preparado 2026-04-17 tras la sesión intensiva de cierre. Listo para revisión con dirección o para pegar en Trello.*
