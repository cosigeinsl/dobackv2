# Nota de acompañamiento al reporte histórico — CMadrid

**Borrador para firma de dirección.** Acompaña al PDF
`CMadrid-Historico-Sep2025-Abr2026.pdf`.

---

Estimados,

Adjuntamos el reporte organizacional de estabilidad y telemetría del periodo
**octubre 2025 – abril 2026** con los cuatro vehículos activos de vuestra
flota (11.11, 11.30, 41.21 y 41.11). Este reporte sustituye y amplía el
entregado previamente para el mes de marzo: cubre ahora todo el rango de
datos disponibles en nuestros sistemas.

## Investigación sobre el ratio anómalo reportado

Tras vuestra observación sobre la diferencia entre el 11.11 y el resto de la
flota en el reporte anterior, hemos realizado una investigación forense
sobre los datos de producción y hemos determinado lo siguiente:

**El dispositivo de telemetría instalado en el 11.11 presenta tres fallos de
hardware superpuestos** que se han venido acumulando desde al menos septiembre
de 2025:

1. Un sesgo permanente en el sensor de aceleración lateral (+1,14 m/s²
   incluso con el vehículo parado).
2. Más de 3.000 desconexiones de 30 segundos o más en los últimos seis
   meses (un dispositivo sano no tiene ninguna).
3. Un episodio agudo en noviembre de 2025 del que el dispositivo no se
   recuperó por completo.

Ese dispositivo será reemplazado en las próximas semanas. El proveedor
(Cosigein) realizará también un diagnóstico del dispositivo retirado y nos
entregará un protocolo de verificación inicial para garantizar que
cualquier reemplazo futuro se valide antes de entrar en producción.

## Cómo os afecta en el dato histórico

Dado que la mayor parte de la actividad registrada por el 11.11 sí
corresponde a maniobras reales (el dispositivo amplifica y duplica eventos,
no los inventa), hemos desarrollado una **metodología de corroboración
cruzada** que permite separar la señal real del ruido introducido por el
fallo del sensor.

**Cómo funciona, en una línea:** reportamos únicamente los eventos de
estabilidad cuya maniobra física (cambio brusco de velocidad o de
dirección) queda confirmada por los datos GPS en los dos segundos siguientes
al incidente. El GPS es un canal físicamente independiente del sensor
degradado.

**Lo importante para vosotros:**

- La metodología se aplica **de forma homogénea a los cuatro vehículos**, no
  sólo al 11.11. Ningún vehículo se trata de forma especial.
- Los **eventos graves** — los que más importan para la gestión de flota —
  quedan confirmados al 78–83 % en todos los vehículos (cifras prácticamente
  idénticas entre el 11.11 y el resto). La metodología conserva lo que más
  importa.
- La cifra total de eventos reportados es **inferior a la del reporte
  anterior** pero **significativamente más sólida**: cada evento tiene
  evidencia física independiente detrás.

## Resumen de cifras

| Vehículo | Eventos antes | Eventos ahora | Graves confirmados |
|----------|:-------------:|:-------------:|:------------------:|
| 11.11    | 8.198         | **3.252**     | 78 %               |
| 11.30    | 1.076         | 343           | 83 %               |
| 41.11    | 473           | 227           | 79 %               |
| 41.21    | 115           | 58            | —                  |

## Compromiso

A partir de este reporte, la **corroboración GPS pasa a ser el estándar
permanente** con el que generaremos los informes de vuestra flota. La
metodología queda documentada internamente y cualquier auditor puede
reproducirla sobre los mismos datos.

Quedamos a vuestra disposición para cualquier aclaración adicional.

Un cordial saludo,

**Dirección — DobackSoft V3**
Fecha: _________
