# Solicitud formal a Cosigein — reemplazo dispositivo 11.11 y diagnóstico de flota

**Borrador para envío por dirección.** Fecha: 2026-04-23.

---

Buenas,

Tras la investigación forense que hemos realizado sobre los datos de
producción de la flota de CMadrid, os trasladamos formalmente tres
solicitudes relacionadas con los dispositivos de telemetría instalados:

## 1. Reemplazo del dispositivo del vehículo 11.11

El dispositivo instalado en el 11.11 (identificador interno DOBACK024) debe
reemplazarse. Presenta tres fallos de hardware superpuestos documentados con
evidencia directa de base de datos:

- **Sesgo lateral permanente** de +1,14 m/s² con el vehículo parado. Los
  dispositivos sanos de la misma flota reportan valores cercanos a cero.
- **3.062 desconexiones superiores a 30 segundos** en los últimos seis
  meses, con un pico de 27 minutos. Los otros dispositivos no registran
  ninguna.
- **Episodio agudo no recuperado** entre el 13 y el 23 de noviembre de 2025:
  sesiones completas con hasta el 100 % de lecturas corruptas. El dispositivo
  se recuperó parcialmente pero nunca volvió al estado previo.

Pedimos que se reemplace la caja de telemetría (no el vehículo) a la mayor
brevedad.

## 2. Diagnóstico del dispositivo retirado

Tras el reemplazo, solicitamos que realicéis un **diagnóstico del
dispositivo retirado** y nos entreguéis un informe con la causa raíz de los
tres fallos descritos. Esta información es clave para entender si se trata
de una degradación puntual de esta unidad o de un patrón que puede
reproducirse en el resto de la flota.

## 3. Protocolo de verificación inicial

A partir del reemplazo, solicitamos que defináis y apliquéis un **protocolo
de verificación inicial** que se ejecute en cualquier dispositivo nuevo
antes de entrar en producción, con al menos tres comprobaciones:

- Sesgo del sensor con el vehículo parado (debe ser < 0,5 m/s²).
- Tasa de desconexiones en las primeras 24 h de operación (debe ser 0).
- Presencia del canal de temperatura (algunos de los dispositivos actuales
  no lo reportan, síntoma de chip térmico dañado).

## 4. Revisión in-situ de 11.11 y 11.30 (nueva observación del 2026-04-23)

Al revisar los últimos archivos subidos por los dispositivos del 11.11 y el
11.30, hemos constatado lo siguiente: ambos dispositivos **se conectan al
servidor FTP** y abren sesiones CAN nuevas, pero los archivos que suben
están vacíos (sólo cabecera con mensaje "Esperando datos..."). Esto indica
que el bus CAN del vehículo no está entregando lecturas al dispositivo.

Las causas probables son tres y no se pueden descartar desde remoto:
vehículo apagado cuando el dispositivo abre sesión, cableado CAN
desconectado o defectuoso, o alteración reciente del módulo electrónico del
propio vehículo.

Solicitamos una revisión in-situ de ambos vehículos para descartar esas tres
causas.

## Conclusión

Los tres primeros puntos son autorizados por dirección de CMadrid con fecha
2026-04-23. El cuarto punto es una observación nueva del mismo día, para la
que pedimos respuesta vuestra con un plazo estimado.

Quedamos a la espera.

Un cordial saludo,

**Dirección — DobackSoft V3**
