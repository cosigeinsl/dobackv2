# Informe de diagnóstico — Dispositivo del vehículo 11.11 (CMadrid)

**Fecha:** 2026-04-22 | **Para:** Dirección | **De:** Antonio Hermoso
**Asunto:** Dispositivo de telemetría del vehículo 11.11 en fallo de hardware — efecto directo en los reportes entregados al cliente

---

## 1. En una frase

El dispositivo instalado en el vehículo **11.11** está averiado desde al menos septiembre 2025 y **entre el 70 % y el 90 % de las incidencias de estabilidad que aparecen en los informes del cliente para ese vehículo no son conducción real, son fallos del sensor**.

---

## 2. Qué observamos (el síntoma que detectó el cliente)

En el informe organizacional entregado al cliente para el periodo **octubre 2025 – marzo 2026**:

| Vehículo | Incidencias de estabilidad |
|----------|:--------------------------:|
| 11.11 | **4.340** |
| 11.30 | 711 |
| 41.11 | 263 |
| 41.21 | 83 |

El 11.11 presenta **16 veces más incidencias que el 41.11** y 5 veces más que el 11.30. El cliente lo señaló. No se sostiene con el uso operativo real del vehículo (sólo tiene un 18 % más horas de conducción que el 41.11, no justifica 16 veces más incidencias).

---

## 3. Qué certeza tenemos tras investigación forense

Hemos verificado el dispositivo en varios planos y **hay tres fallos de hardware distintos superpuestos**, todos medibles:

### A. El sensor no lee el cero correctamente (sesgo permanente)

Con el vehículo **completamente parado** (sin aceleración, sin giros, en el parque), el sensor de aceleración lateral del 11.11 **siempre reporta una fuerza lateral constante hacia la izquierda de 1,14 m/s²** — equivalente a estar inclinado 6,6° de forma permanente. Los otros dispositivos reportan valores cercanos a cero (entre -0,27 y +0,34). Ese sesgo se suma a cada maniobra real del vehículo y **amplifica sistemáticamente las lecturas**, explicando por qué las incidencias aparecen 7 veces más hacia la izquierda que hacia la derecha (2.927 vuelcos izquierda vs 414 derecha — físicamente imposible).

### B. El sensor se "cae" constantemente

En los 6 meses analizados, el dispositivo ha sufrido **3.062 desconexiones** de entre 30 segundos y 5 minutos, y **4.329 pérdidas de señal** de entre 5 y 30 segundos. **El 75 % de los días** tiene al menos una desconexión grave. Un dispositivo sano no tiene ninguna. El más largo fue de **27 minutos seguidos** sin datos.

### C. Episodio agudo no recuperado (noviembre 2025)

Entre el **13 y el 23 de noviembre 2025**, el sensor entró en fallo severo. Durante esos 10 días hubo sesiones completas con el **100 % de las lecturas corruptas** (la del 14-nov, por ejemplo: 490 de 490 muestras inválidas). El dispositivo se recuperó parcialmente pero **nunca volvió al estado previo**: después de noviembre, los fallos persisten a un nivel tres veces superior al que tenía antes.

**Además:** el dispositivo **no reporta temperatura** (canal térmico del chip también dañado), mientras que otros sí lo hacen.

---

## 4. Qué hemos descartado (con datos)

- **No es la sirena / rotativo**: el 51 % de los fallos ocurren con el rotativo apagado. No es interferencia electromagnética de la emergencia.
- **No es temperatura / hora del día**: el sesgo es igual de alto a las 6 AM que a las 9 AM. No es frío ni calor.
- **No es conducción agresiva**: los fallos del sensor aparecen también estando el vehículo parado, cuando no hay maniobra posible.
- **No es calibración mecánica** (dispositivo torcido en su montaje): si lo fuera, el sesgo sería constante; en realidad varía entre sesiones (entre 0,3 y 2,1 m/s²), lo que indica deriva electrónica del chip, no inclinación física.

---

## 5. Impacto en el cliente

- El reporte organizacional entregado hasta ahora **sobredimensiona la peligrosidad del 11.11**. Si el cliente interpreta los números literalmente, podría concluir que ese vehículo es peligroso o que su conductor es imprudente — **ninguna de las dos cosas está respaldada por los datos reales del vehículo**.
- El cliente ha preguntado por el 11.11. Nuestra respuesta debe ser **técnicamente honesta**: el dispositivo tiene un fallo documentado que invalida las estadísticas de este vehículo para el periodo.
- Los otros tres vehículos (11.30, 41.11, 41.21) tienen datos razonables, aunque el 41.11 presenta también un sesgo moderado que conviene vigilar.

---

## 6. Qué proponemos

1. **Reemplazar el dispositivo del 11.11** (no el vehículo, sólo la caja de telemetría). El fallo es múltiple y no se puede corregir por software con fiabilidad.
2. **Retirar o marcar como "no fiable" los datos del 11.11** en el reporte organizacional de octubre-marzo antes de entregarlo al cliente. Entregarlo con los tres vehículos restantes y una nota explicativa.
3. **Pedir a Cosigein** (proveedor del hardware): un diagnóstico del dispositivo retirado y, sobre todo, un **protocolo de verificación inicial** para que, al instalar cualquier dispositivo nuevo, se detecte de inmediato un sesgo o una desconexión excesiva antes de que contamine los datos del cliente.
4. **Implementar una alerta automática en nuestra plataforma**: si cualquier dispositivo muestra sesgo > 0,5 m/s² estando parado o más de 100 desconexiones al mes, se avisa al equipo de operaciones antes de generar reportes con datos contaminados.

---

## 7. Evidencia cuantificada (por si la dirección la necesita)

| Medición | 11.11 | 11.30 | 41.11 | 41.21 | Lo que indica |
|----------|:-----:|:-----:|:-----:|:-----:|---------------|
| Sesgo lateral parado (m/s²) | **+1,14** | +0,16 | +1,95 | -0,27 | Un dispositivo sano debe estar cerca de cero |
| Lecturas imposibles de inclinación | **13.598** | 1.507 | 1.797 | 0 | Un dispositivo sano no debe tener ninguna |
| Desconexiones > 30 s (en 6 meses) | **3.062** | baja | baja | baja | Un dispositivo sano tiene 0 o muy pocas |
| Incidencias a la izquierda / a la derecha | **7× más izq** | equilibrado | más der | equilibrado | En conducción real debería estar equilibrado |
| Temperatura reportada | **Nunca** | Sí | Sí | Sí | Canal térmico del chip dañado |

---

## 8. Conclusión

Hay evidencia suficiente y cuantificada para afirmar que el dispositivo del 11.11 **no es una fuente de datos fiable** sobre el comportamiento real del vehículo. La acción honesta con el cliente y la correcta con el producto es **reemplazar el dispositivo**, **rectificar el reporte pendiente** y **poner un control automático** que evite que un caso así vuelva a pasar sin que lo detectemos antes del cliente.

Necesitamos decisión de dirección sobre los puntos 1, 2 y 3 del apartado anterior para avanzar.

---

*Documento basado en evidencia directa de base de datos de producción y sistema de ficheros del servidor. Cualquier cifra es verificable.*
