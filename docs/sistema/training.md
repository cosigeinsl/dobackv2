---
title: Modulo Training
---

# Sistema de Formacion Profesional

Funciona como una autoescuela para bomberos. Evalua objetivamente la conduccion de vehiculos de emergencia, certifica competencias y documenta el progreso.

## Flujo completo

```
Conductor toca tarjeta RFID en kiosco del vehiculo
  ↓
Autenticacion (JWT independiente, 2h)
  ↓
Selecciona ruta de entrenamiento
  ↓
Sesion de conduccion (monitoreo GPS + estabilidad + velocidad)
  ↓
Motor apagado → sesion finalizada
  ↓
Evaluacion automatica contra umbrales
  ↓
Resultado: APTO o SUSPENSO
  ↓
Instructor puede sobreescribir (con razon obligatoria)
  ↓
PDF del informe generado
```

## Roles

| Rol | Capacidades |
|-----|------------|
| **ALUMNO** | Ver rutas, iniciar/terminar sesion, ver resultados |
| **INSTRUCTOR** | + ver alumnos, invalidar sesiones, sobreescribir evaluaciones, PDF |
| **ADMIN_TRAINING** | + gestionar kioscos/rutas/usuarios/RFID, configurar examenes, reprocesar |

## Umbrales de examen

!!! note "Configurables por ruta y por organizacion"
    Jerarquia: ruta especifica → org global → defaults del sistema.
    Cada cambio genera version inmutable con trazabilidad.

| Metrica | Maximo para APTO |
|---------|-----------------|
| Eventos estabilidad LEVE | 10 |
| Eventos estabilidad MODERADA | 3 |
| Eventos estabilidad GRAVE | 1 |
| Exceso velocidad leve (acumulado) | 60 segundos |
| Exceso velocidad moderado | 30 segundos |
| Exceso velocidad grave | 10 segundos |

## Trazabilidad

Cada evaluacion captura un **snapshot inmutable**:

- Umbrales aplicados (rulesSnapshot)
- Datos de entrada (stabilityFaltas + speedFaltas)
- Resultado (APTO/SUSPENSO)
- Quien evaluo (AUTOMATIC / MANUAL_OVERRIDE / BACKFILL)
- Version de reglas aplicada

Esto permite auditar CUALQUIER evaluacion pasada, incluso si los umbrales cambian.

## Audit trail

Todas las acciones se registran en `TrainingAuditLog`:

- RFID_LOGIN_OK / RFID_LOGIN_FAIL
- SESSION_START / SESSION_FINISH / SESSION_PROCESSED
- SESSION_INVALIDATED / SESSION_EVALUATION_OVERRIDDEN
- REPROCESS_REQUESTED / PDF_GENERATED

Cada registro incluye: timestamp, usuario, organizacion, metadata JSON.

## Seguridad

- JWT independiente del sistema principal (`TRAINING_JWT_SECRET`)
- RFID como metodo primario de autenticacion
- Rate limiting en endpoints de auth
- Multi-tenant: todo filtrado por organizationId
- Broadcast sin scope **bloqueado en produccion**
