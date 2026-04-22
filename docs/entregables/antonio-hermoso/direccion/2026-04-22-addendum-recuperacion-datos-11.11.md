# Addendum al informe del 11.11 — Recuperación de datos históricos

**Fecha:** 2026-04-22 | **Para:** Dirección | **De:** Antonio Hermoso
**Asunto:** Respuesta a la pregunta de dirección: *"¿Los datos históricos que están mal se pueden arreglar sin inventar nada, o están perdidos?"*

---

## Respuesta en una frase

**Los datos del 11.11 no están todos perdidos.** Hay que separarlos en tres categorías: una parte **está íntegra y no necesita ninguna corrección**, otra parte se puede **recuperar con una corrección matemática estándar** (sin inventar nada), y una parte menor **está irremediablemente perdida** y debe marcarse como tal en los reportes.

---

## Categoría 1 — Datos íntegros (no hay que tocar nada)

El dispositivo del 11.11 contiene **varios sensores distintos**. El que falla es sólo uno de ellos: el **sensor de estabilidad** (acelerómetros y giróscopos). Todos los demás funcionan correctamente. Por eso, los siguientes datos del vehículo **son válidos y pueden entregarse al cliente sin corrección alguna**:

| Dato | Cómo se obtiene | Estado |
|------|-----------------|--------|
| Kilómetros recorridos | Posición GPS | ✅ válido |
| Tiempo total de conducción | Registro de sesiones | ✅ válido |
| **Velocidad y excesos de velocidad** | **GPS** | ✅ válido |
| Estado del rotativo (ON/OFF) | Módulo independiente | ✅ válido |
| Claves operativas (parque/taller/fuera) | GPS + rotativo | ✅ válido |
| Entradas y salidas de geocercas | GPS | ✅ válido |
| Datos del vehículo (CAN) | Bus del propio vehículo | ✅ válido |

**Lo único contaminado** por el fallo del sensor son: el índice de estabilidad del vehículo y las incidencias de estabilidad (las 4.340 que vio el cliente).

---

## Categoría 2 — Datos recuperables sin inventar

### El "sesgo constante" del sensor sí se puede corregir

Cuando el vehículo **arranca**, pasa unos segundos parado en el parque antes de moverse. Durante esos segundos, físicamente sabemos que el vehículo **no tiene ninguna aceleración lateral** (está quieto). Pero el sensor averiado reporta una fuerza lateral constante (1,14 m/s² de media). Esa diferencia entre lo que el sensor dice y lo que físicamente es cero **la podemos medir en cada sesión**.

Una vez medido ese sesgo, basta con **restarlo** de todas las lecturas de esa sesión. Las maniobras reales del vehículo se ven con precisión, pero el sesgo del sensor desaparece. Los índices de estabilidad se recalculan con las lecturas ya corregidas. Las incidencias se regeneran.

**Este método es una práctica estándar en ingeniería de sensores** (se llama *corrección de offset*). No inventamos ningún dato: medimos el error que el propio sensor comete cuando debería estar en cero, y lo compensamos. Es verificable, trazable y explicable al cliente si pregunta.

**Qué esperamos conseguir:**
- Eliminar la **asimetría artificial** hacia la izquierda (las 2.927 lecturas de vuelco izquierdo vs 414 derechas quedarán equilibradas).
- Reducir **significativamente** el número total de incidencias del 11.11, dejando sólo las que son maniobras reales del vehículo.
- Quedará un número **mayor que el de los otros vehículos** (porque el 11.11 probablemente sea también el más activo), pero dentro de un rango razonable, no 16 veces más.

**Limitación honesta:** esta corrección arregla el sesgo, pero **no los otros dos fallos** del sensor (el ruido eléctrico y las desconexiones). Para esos dos hay que recurrir a la categoría 3.

---

## Categoría 3 — Datos perdidos (deben marcarse, no inventarse)

### Los intervalos de desconexión del sensor

Durante los 6 meses analizados, el sensor del 11.11 se "cayó" **3.062 veces** durante entre 30 segundos y 5 minutos (la mayor fue de 27 minutos). En esos intervalos **no existe ninguna medición**. El vehículo estaba circulando, pero el sensor no grababa nada.

Reconstruir lo que pasó en esos intervalos **sería inventar datos**. Lo que haremos es **marcarlos explícitamente como "sin dato"** en el informe. El cliente verá una explicación clara, no una estimación falsa.

### Las sesiones catastróficas del 13-23 de noviembre 2025

En esos 10 días, entre 3 y 8 sesiones tuvieron entre **50 % y 100 % de las lecturas corruptas**. La corrección de offset no ayuda cuando el 100 % es ruido. **Estas sesiones se excluyen** del recálculo con una nota en el informe: *"Periodo excluido por fallo del dispositivo. En proceso de reemplazo."*

---

## Qué proponemos hacer

Tres pasos, en este orden:

1. **Prueba piloto sobre un mes.** Aplicar la corrección de offset a las sesiones del 11.11 de **diciembre 2025** en un entorno paralelo (**sin tocar la base de datos de producción**). Reportar a dirección el antes y el después: cuántas incidencias había, cuántas quedan tras corregir, cuántas se marcan como "sin dato". Eso valida el método sobre un rango real.

2. **Corrección completa del histórico** (si el piloto convence a dirección). Aplicar el mismo método a todo el periodo octubre 2025 – marzo 2026. Regenerar el reporte organizacional. Excluir explícitamente los 10 días de noviembre. Entregar al cliente con la nota explicativa.

3. **Registro formal de lo hecho.** Dejar documentado en el sistema qué sesiones se corrigieron, qué bias se restó a cada una, qué sesiones se excluyeron y por qué. Cualquier auditor externo debe poder reproducir el resultado a partir de los datos originales y la fórmula aplicada.

---

## Qué NO haríamos (para ser claros con dirección)

Para que quede explícito ante el cliente y cualquier auditoría futura, **hay prácticas que descartamos porque serían maquillar los datos**, no corregirlos:

- **No interpolaremos valores** durante los intervalos de desconexión — esos huecos se marcan, no se rellenan.
- **No aplicaremos suavizado agresivo** que esconda ruido real — sólo se resta el sesgo medible.
- **No regeneraremos eventos** de las sesiones con >50 % de datos corruptos — se marcan como no fiables.
- **No tocaremos la base de datos de producción** hasta que la prueba piloto valide el método ante dirección.

---

## Decisión requerida de dirección

Para avanzar con la prueba piloto (paso 1), necesitamos autorización formal. El esfuerzo estimado es **medio día de trabajo** sobre datos en entorno paralelo, sin riesgo para producción ni para el reporte actual del cliente. El resultado será un documento con números concretos antes/después para el 11.11 en diciembre 2025.

Si dirección valida el piloto, ejecutamos el paso 2 (histórico completo) en 1 día más. Con eso el reporte organizacional del cliente quedaría con datos fiables para los cuatro vehículos.

---

*Complemento al informe `2026-04-22-diagnostico-dispositivo-11.11.pdf`. Cualquier cifra es verificable contra los datos originales en la base de datos de producción.*
