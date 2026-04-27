# Normativa DobackSoft V3

## Reglamento Tecnico de la Plataforma de Telemetria y Formacion Vehicular

**Organizacion:** Bomberos de Comunidad de Madrid
**Version:** 3.0.0
**Fecha de vigencia:** Abril 2026
**Clasificacion:** Reglamentacion Operativa — Documento Auditable

---

> Este documento define TODAS las reglas, umbrales, limites y criterios que gobiernan
> el funcionamiento de la plataforma DobackSoft: desde la adquisicion de datos en el
> vehiculo hasta la evaluacion de un conductor en formacion. Cada regla esta vinculada
> a su ubicacion exacta en el codigo fuente para verificacion independiente.

---

## PARTE I — ADQUISICION DE DATOS (Firmware)

### Art. 1. Dispositivo de Telemetria

El sistema de adquisicion de datos (fire-truck-app) se ejecuta en un computador embebido Raspberry Pi instalado permanentemente en cada vehiculo. Opera sin intervencion humana desde el encendido hasta el apagado del vehiculo.

#### 1.1 Sensores y Frecuencias de Muestreo

| Sensor | Protocolo | Frecuencia | Configurable | Referencia |
|--------|----------|-----------|--------------|-----------|
| Bus CAN (J1939) | socketcan, 250kbps | Registro cada 10s | Si (`log_interval_sec`) | `can_acquirer.py:32` |
| GPS | NMEA via I2C (bus 1, addr 0x42) | Continuo (~20Hz lectura, ~0.2Hz datos validos) | No | `gps_acquirer.py:332` |
| IMU/Estabilometro | UART Serial 115200 baud | Continuo (~10Hz) | No | `imu_acquirer.py:28` |
| Rotativo (sirena/luces) | GPIO digital BCM pin 22 | Cada 1 segundo | Si (`log_period_sec`) | `gpio_acquirer.py:16` |

#### 1.2 Datos CAN Monitorizados

| PGN | Nombre | Unidad | Calculo |
|-----|--------|--------|---------|
| 61444 (0xF004) | Velocidad del Motor | RPM | `raw_val * 0.125` (bytes [3:5], little-endian) |
| 65265 (0xFEF1) | Velocidad del Vehiculo | km/h | `raw_val / 256.0` (bytes [1:3], little-endian) |

*Referencia: `can_acquirer.py:210-219`*

#### 1.3 Datos IMU (19 campos por muestra)

```
ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi;
usciclo1; usciclo2; usciclo3; usciclo4; usciclo5; si; accmag; microsds; k3
```

Cada 10 lineas de datos se inserta una marca temporal `HH:MM:SS`.

*Referencia: `imu_acquirer.py:12-17`, `app_controller.py:374-385`*

#### 1.4 Validacion GPS en Dispositivo

| Regla | Valor | Accion si falla |
|-------|-------|-----------------|
| Latitud solo hemisferio Norte | direction = 'N' | Trama descartada |
| Rango latitud | 35.0 < lat < 45.0 | Trama descartada |
| Rango longitud | -19.0 < lon < 5.0 | Trama descartada |
| Velocidad maxima | 120 km/h | Velocidad descartada (dato GPS, no CAN) |
| Altitud valida | -500m a 5000m | Campo vaciado |
| HDOP valido | 0.0 a 50.0 | Campo vaciado |
| Satelites validos | 0 a 50 | Trama descartada si invalido |
| Campos criticos minimos | 2 de 4 (hora, fecha, altitud, HDOP) | Trama descartada |

*Referencia: `gps_acquirer.py:161-320`*

**Nota:** El limite de velocidad GPS de 120 km/h esta pendiente de revision (vehiculos de emergencia pueden superar legalmente este limite).

---

### Art. 2. Transmision de Datos

#### 2.1 Protocolo de Transmision

| Parametro | Valor |
|-----------|-------|
| Protocolo | FTPS (FTP sobre TLS) |
| Puerto | 21 (con upgrade TLS) |
| Cifrado canal de datos | Activo (`prot_p()`) |
| Autenticacion | Usuario + contrasena (por dispositivo) |

*Referencia: `ftp_transmitter.py:144-155`*

#### 2.2 Intervalos de Subida

| Tipo de archivo | Intervalo | Configurable |
|----------------|----------|--------------|
| Logs historicos (dias anteriores) | Cada 300 segundos (5 min) | Si (`log_upload_interval_sec`) |
| Archivos tiempo real | Cada 30 segundos | Si (`realtime_upload_interval_sec`) |
| Logs de sistema (al apagar) | Una vez al apagar | No |

#### 2.3 Estructura de Archivos en Servidor

```
/datos_doback/
  doback{NNN}/                    ← Nombre del dispositivo (minusculas)
    can/
      CAN_DOBACK{NNN}_{YYYYMMDD}.txt
    gps/
      GPS_DOBACK{NNN}_{YYYYMMDD}.txt
    estabilidad/
      ESTABILIDAD_DOBACK{NNN}_{YYYYMMDD}.txt
    rotativo/
      ROTATIVO_DOBACK{NNN}_{YYYYMMDD}.txt
    system_logs/
      fire-truck-app_app.log
```

#### 2.4 Cabecera de Sesion (en cada archivo)

```
{TIPO};{DD/MM/YYYY HH:MM:SS};{DOBACK_NNN};Sesion:{ID};
```

---

### Art. 3. Gestion de Sesiones en Dispositivo

| Regla | Valor |
|-------|-------|
| Nueva sesion | Se crea al arrancar el dispositivo |
| Numeracion | Auto-incremental por dia (Sesion:1, Sesion:2...) |
| Persistencia del contador | `fire-truck-app_session_data.json` |
| Deteccion de apagado brusco | Si no existe `shutdown_state.json` → apagado brusco |

---

### Art. 4. Gestion de Energia

| Evento | Pin GPIO | Accion |
|--------|---------|--------|
| Motor apagado | BCM 16 → LOW | Subida final de logs + `sudo shutdown now` |
| Alarma fuente alimentacion | BCM 26 → HIGH | Apagado de emergencia |
| Handshake arranque OK | BCM 12 → HIGH | Senal a fuente: RPi arranco correctamente |

**Secuencia de apagado ordenado:**
1. Detectar senal GPIO
2. Marcar `shutdown_event`
3. Subir logs finales por FTP
4. Esperar finalizacion de hilos (timeout: 60s)
5. Escribir `shutdown_state.json` con motivo
6. `sudo shutdown now`

*Referencia: `power_monitor.py:56-76`*

---

## PARTE II — PROCESAMIENTO DE DATOS (Backend)

### Art. 5. Ingesta y Validacion

#### 5.1 Correlacion de Archivos en Sesion

Dos archivos de diferente tipo pertenecen a la MISMA sesion si:

```
|timestamp_inicio_A - timestamp_inicio_B| <= 300 segundos
```

*Valor: `CORRELATION_TIME_THRESHOLD_SECONDS = 300`*
*Referencia: `SessionCorrelationRules.ts:37`*

#### 5.2 Deteccion de Nueva Sesion dentro de Archivo

Un gap temporal > 300 segundos entre mediciones consecutivas indica nueva sesion.

#### 5.3 Archivos Requeridos por Sesion

| Tipo | Obligatorio | Si falta |
|------|------------|---------|
| ESTABILIDAD | SI | Sesion INVALIDA |
| GPS | SI (como archivo) | Sin archivo → INVALIDA. Archivo sin datos (sin fix satelital) → VALIDA con warning "GPS sin datos" |
| ROTATIVO | NO | Sesion valida (no todos los vehiculos lo tienen instalado) |

#### 5.3.1 Formatos de archivo soportados

El sistema soporta DOS formatos de firmware:

| Aspecto | Formato viejo (sep-nov 2025) | Formato nuevo (dic 2025+) |
|---------|------------------------------|---------------------------|
| Separador fecha/hora header | guion (`04/10/2025-09:54:23`) | espacio (`23/03/2026 09:02:43`) |
| Separador columnas GPS | coma (`,`) | punto y coma (`;`) |
| Header GPS | `HoraRaspberry,Fecha,Hora(GPS),...` | `Timestamp;FechaGPS;HoraGPS;...` |
| GPS sin datos | texto `sin datos GPS` | campos vacios `;;;;;;;;;;` |
| Header ROTATIVO | `Fecha-Hora;Estado` | `Timestamp;Estado` |
| Intervalo ROTATIVO | 15 segundos | 1 segundo |

Ambos formatos se parsean automaticamente. El detector de sesiones aplica minimos de mediciones por tipo de sensor:

| Sensor | Frecuencia | Min mediciones por sesion |
|--------|-----------|-------------------------|
| ESTABILIDAD | 10 Hz | 100 (~10 segundos) |
| GPS | 0.2 Hz | 2 (~10 segundos) |
| ROTATIVO | 0.067-1 Hz | 2 |

*Referencia: `SessionCorrelationRules.ts:63-74`*

#### 5.4 Fecha Minima de Procesamiento

Archivos con fecha anterior a **2025-11-27** son ignorados.

*Referencia: `IngestionService.ts:29`*

---

### Art. 6. Limites de Velocidad

#### 6.1 Tabla de Limites (DGT Espana — Vehiculos Pesados/Bomberos)

| Tipo de Via | Limite (km/h) | Base Legal |
|------------|--------------|-----------|
| Autopista / Autovia | 90 | RGC Art. 48 |
| Carretera Convencional | 80 | RGC Art. 48 |
| Via Urbana (>=2 carriles/sentido) | 50 | RGC Art. 50 |
| Via Urbana (1 carril/sentido) | 30 | RGC Art. 50 |
| Plataforma Unica | 20 | RGC Art. 50 |
| Via No Pavimentada | 30 | RGC |

*Referencia: `config/speedLimits.ts`*

#### 6.2 Clasificacion de Excesos

| Severidad | Exceso sobre limite | Consecuencia |
|-----------|-------------------|-------------|
| **LEVE** | <= 10 km/h | Registro |
| **MODERADA** | > 10 y <= 20 km/h | Registro + Notificacion |
| **GRAVE** | > 20 km/h | Registro + Alerta escalada |

*Referencia: `speedAnalyzer.ts:2094-2102`*

#### 6.3 Duracion Minima de Episodio

Un exceso de velocidad se registra como evento SOLO si:
- Duracion >= **8 segundos** consecutivos
- Al menos **5 puntos GPS** con exceso detectado

*Referencia: `speedAnalyzer.ts:1970-1971`*

---

### Art. 7. Estabilidad Vehicular

#### 7.1 Indice de Estabilidad (SI)

| Rango SI | Severidad | Significado |
|----------|----------|------------|
| SI < 0.20 | GRAVE | Riesgo critico de vuelco |
| 0.20 <= SI < 0.35 | MODERADA | Inestabilidad significativa |
| 0.35 <= SI < 0.50 | LEVE | Leve desequilibrio |
| SI >= 0.50 | NINGUNA | Conduccion estable |

*Referencia: `config/thresholds.ts:24-39`*

#### 7.2 Riesgo de Vuelco Frontal (SIF)

| SIF | Interpretacion |
|-----|---------------|
| < 0.17 | RIESGO INMINENTE de vuelco frontal |
| >= 0.83 | Conduccion completamente estable |

*Referencia: `config/thresholds.ts:12-17`*

#### 7.3 Parametros Fisicos del Vehiculo (Defaults)

| Parametro | Valor | Unidad |
|-----------|-------|--------|
| Factor inclinacion frontal (K1) | 1.15 | - |
| Distancia entre ejes (K4) | 1.1 | metros |
| Altura centro de gravedad (H) | 1.3 | metros |
| AccMag valido | 980 — 1030 | mg |

*Referencia: `config/thresholds.ts:130-146`*

#### 7.4 Metricas Calculadas

1. **LTR** (Load Transfer Ratio): `|rightLoad - leftLoad| / totalLoad` → [0, 1]
2. **SSF** (Static Stability Factor): `trackWidth / (2 * cgHeight)`
3. **DRS** (Dynamic Rollover Stability): `1 - |lateralAcc / (SSF * g)|` → [0, 1]
4. **RSC** (Rollover Stability Coefficient): `SSF * (1 - |LTR|)`

*Referencia: `StabilityProcessor.ts`*

#### 7.5 Ventana de Calculo

| Parametro | Valor |
|-----------|-------|
| Tamano de ventana | 10 muestras (~1 segundo a 10Hz) |
| Funcion estadistica | Mediana (robusto a outliers) |

*Referencia: `StabilityProcessor.ts:74`*

---

### Art. 8. Deteccion de Impactos (Baches)

| Severidad | Aceleracion Vertical | Equivalencia |
|-----------|---------------------|-------------|
| LEVE | >= 14.7 m/s² | >= 1.5g |
| MODERADO | >= 19.6 m/s² | >= 2.0g |
| SEVERO | >= 24.5 m/s² | >= 2.5g |

**Condiciones:** Velocidad >= 5 km/h. Ventana de deduplicacion: 1 segundo.

*Referencia: `ImpactDetector.ts`, `unitsConfig.ts`*

---

### Art. 9. Deteccion de Pendientes

| Evento | Umbral Pitch | Severidad |
|--------|-------------|----------|
| Subida pronunciada | >= 12 grados | LEVE/MODERADA |
| Subida extrema | >= 18 grados | GRAVE |
| Bajada pronunciada | <= -8 grados | LEVE/MODERADA |
| Bajada extrema | <= -12 grados | GRAVE |

**Frenada en bajada peligrosa:** Pitch <= -8 grados Y aceleracion longitudinal < -3.0 m/s²
**Aceleracion en subida excesiva:** Pitch >= 12 grados Y aceleracion longitudinal > 3.0 m/s²
**Velocidad minima de deteccion:** 10 km/h

*Referencia: `SlopeDetector.ts`, `unitsConfig.ts`*

---

### Art. 10. Procesamiento GPS

#### 10.1 Validez de Punto GPS

| Criterio | Valor | Accion |
|----------|-------|--------|
| Minimo satelites | 4 | Punto rechazado |
| HDOP Excelente | < 1.0 | Maxima precision |
| HDOP Bueno | < 2.0 | Aceptable |
| HDOP Aceptable | < 3.0 | Minimo permitido |
| HDOP Pobre | >= 5.0 | Punto degradado |
| Cobertura minima sesion | 50% | Alerta GPS_BAJO |
| Cobertura critica sesion | 30% | Alerta GPS_CRITICO |

*Referencia: `config/thresholds.ts:88-109`*

#### 10.2 Limites de Salto GPS

| Parametro | Valor |
|-----------|-------|
| Velocidad maxima valida | 200 km/h (dato corrupto si mayor) |
| Distancia maxima entre puntos | 100 metros |
| Distancia maxima interpolacion | 1000 metros |
| Gap temporal interpolacion | 30 segundos |

*Referencia: `config/thresholds.ts:49-63`*

---

### Art. 11. Deteccion de Anomalias de Sensor

El sistema detecta automaticamente sensores defectuosos:

| Condicion | Umbral | Accion |
|-----------|--------|--------|
| Variabilidad SI extrema | desviacion > 0.12 | Activa reconstruccion SI |
| Roll fisicamente imposible | > 1000 grados | Medicion filtrada |
| Roll extremo acumulado | > 1500 muestras con abs(roll) > 10000 | Alerta anomalia |

**Reconstruccion SI desde acelerometros:**
```
SI_reconstruido = 0.94002 - 0.001108*|ax| + 0.0000037*|ay| + 0.0000614*az
```

Calibrado sobre 332,232 muestras limpias del vehiculo DOBACK028 (referencia CMadrid).
RMSE de validacion: 0.00373. Correlacion Pearson (SI, |ax|): -0.995.

*Referencia: `EventDetectorWithGPS.ts:48-139`*

---

### Art. 12. KPIs Operativos

#### 12.1 Calificacion de Estabilidad

| Calificacion | SI Promedio | Estrellas |
|-------------|------------|----------|
| EXCELENTE | >= 0.90 | 3 |
| BUENA | >= 0.88 | 2 |
| ACEPTABLE | >= 0.85 | 1 |
| MEJORABLE | < 0.85 | 0 |

*Referencia: `config/thresholds.ts:150-195`*

#### 12.2 Tiempo con Rotativo

| Parametro | Valor |
|-----------|-------|
| Intervalo muestra | 15 segundos |
| Estado activado | valor '1' o '2' |
| Calculo | `(muestras_ON * 15) / 60` minutos |

*Referencia: `kpiCalculator.ts:77-112`*

#### 12.3 Distancia Recorrida

Calculo por formula Haversine (radio Tierra: 6,371,000 m) entre puntos GPS consecutivos validos.

*Referencia: `kpiCalculator.ts:118-145`*

---

## PARTE III — FORMACION Y EVALUACION

### Art. 13. Sistema de Formacion

El modulo de Formacion funciona como una autoescuela profesional para bomberos: permite evaluar objetivamente la conduccion de vehiculos de emergencia, certificar competencias, y documentar el progreso de cada conductor.

#### 13.1 Roles

| Rol | Permisos |
|-----|---------|
| ALUMNO | Ver rutas asignadas, iniciar/terminar sesion, ver resultados |
| INSTRUCTOR | Todo de ALUMNO + ver todos los alumnos, invalidar sesiones, sobreescribir evaluaciones, generar PDF |
| ADMIN_TRAINING | Todo de INSTRUCTOR + gestionar kioscos/rutas/usuarios/RFID, configurar examenes, reprocesar sesiones |

#### 13.2 Autenticacion

| Parametro | Valor |
|-----------|-------|
| Metodo primario | Tarjeta RFID (UID unico global) |
| Token de acceso | JWT separado del principal (training_token) |
| Expiracion token | 2 horas |
| Expiracion refresh | 24 horas |
| Secret | Independiente (`TRAINING_JWT_SECRET`) |

*Referencia: `trainingAuth.ts:71-109`*

---

### Art. 14. Evaluacion de Sesiones de Formacion

#### 14.1 Umbrales de Examen (Defaults)

| Metrica | Maximo Permitido para APTO |
|---------|--------------------------|
| Eventos estabilidad LEVE | 10 |
| Eventos estabilidad MODERADA | 3 |
| Eventos estabilidad GRAVE | 1 |
| Tiempo exceso velocidad LEVE | 60 segundos |
| Tiempo exceso velocidad MODERADA | 30 segundos |
| Tiempo exceso velocidad GRAVE | 10 segundos |

*Referencia: `TrainingExamService.ts:44-51`*

#### 14.2 Resultado

- **APTO**: No se excede NINGUNO de los umbrales
- **SUSPENSO**: Se excede al menos 1 umbral

#### 14.3 Jerarquia de Configuracion

1. Configuracion especifica de ruta (si existe)
2. Configuracion global de la organizacion (si existe)
3. Valores por defecto del sistema (hardcoded)

*Referencia: `TrainingExamService.ts:40-87`*

#### 14.4 Agrupacion de Violaciones de Velocidad

Violaciones dentro de **30 segundos** se agrupan como un unico episodio.

*Referencia: `TrainingExamService.ts:9`*

#### 14.5 Versionado de Reglas

Cada cambio en los umbrales de examen crea una nueva version inmutable:

| Campo | Descripcion |
|-------|------------|
| `version` | Auto-incremental por (org, ruta) |
| `effectiveDate` | Cuando entra en vigor |
| `expiryDate` | Cuando se reemplaza |
| `deprecated` | Marca de reemplazo |
| `createdBy` | Quien hizo el cambio |

*Referencia: `TrainingExamService.ts:183-222`, `schema.prisma:2548-2577`*

#### 14.6 Snapshot de Evaluacion

Cada evaluacion captura una foto inmutable de:
- Los umbrales que se aplicaron (`rulesSnapshot`)
- Los datos de entrada (`inputSnapshot`: faltas por tipo y severidad)
- El resultado (`APTO` / `SUSPENSO`)
- Quien evaluo (`AUTOMATIC`, `MANUAL_OVERRIDE`, `BACKFILL`)

Esto permite auditar cualquier evaluacion pasada incluso si los umbrales cambian.

*Referencia: `schema.prisma:2507-2531`*

---

### Art. 15. Estados de Sesion de Formacion

```
RUNNING → FINISHED → PROCESSED → [EVALUATED]
    |         |          |
    |         |          └→ INVALIDATED (por instructor/admin con razon)
    |         └→ ERROR → REPROCESSED → PROCESSED
    └→ INVALIDATED
```

| Transicion | Quien | Condicion |
|-----------|-------|-----------|
| START → RUNNING | Alumno | Vehiculo no en sesion activa |
| RUNNING → FINISHED | Alumno/Sistema | Motor apagado o finalizacion manual |
| FINISHED → PROCESSED | Sistema | Post-procesamiento automatico |
| PROCESSED → EVALUATED | Sistema | Evaluacion contra umbrales |
| Cualquiera → INVALIDATED | Instructor/Admin | Razon obligatoria (min 5 chars) + confirmacion literal "ENTENDIDO" |
| ERROR → REPROCESSED | Admin | Reprocesamiento manual |

*Referencia: `TrainingService.ts:197-395`, `instructorController.ts:308-370`*

### Art. 16. Sobreescritura de Evaluacion

Un INSTRUCTOR puede cambiar el resultado de una evaluacion automatica:

| Requisito | Valor |
|-----------|-------|
| Estado de sesion | Debe ser PROCESSED |
| Resultado | APTO o SUSPENSO |
| Razon | Obligatoria (10-500 caracteres) |
| Registro | Nueva fila en SessionEvaluation (nunca se modifica la anterior) |
| Trazabilidad | `evaluatedBy: MANUAL_OVERRIDE`, `overriddenBy: userId`, `overrideReason: texto` |

*Referencia: `instructorController.ts:231-306`*

---

### Art. 17. Registro de Auditoria (Audit Trail)

TODA accion significativa en el sistema se registra en `TrainingAuditLog`:

| Accion | Cuando |
|--------|--------|
| RFID_LOGIN_OK / RFID_LOGIN_FAIL | Cada intento de autenticacion |
| SESSION_START / SESSION_FINISH | Inicio y fin de sesion |
| SESSION_PROCESSED | Post-procesamiento completado |
| SESSION_INVALIDATED | Sesion marcada como invalida |
| SESSION_EVALUATION_OVERRIDDEN | Evaluacion sobreescrita por instructor |
| REPROCESS_REQUESTED / REPROCESS_FAILED | Reprocesamiento solicitado |
| PDF_GENERATED | Generacion de informe |
| KIOSK_REPAIRED | Kiosco reparado |

Cada registro incluye: timestamp, usuario, organizacion, metadata JSON detallada.

*Referencia: `schema.prisma:2406-2431`*

---

## PARTE IV — GEOCERCAS Y ALERTAS

### Art. 18. Reglas de Geocerca

Las geocercas definen zonas geograficas con reglas asociadas:

| Tipo de Condicion | Ejemplo |
|-------------------|---------|
| TIME_WINDOW | Lunes-Viernes 08:00-20:00 |
| VEHICLE_TYPE | Solo vehiculos de emergencia |
| SPEED_LIMIT | Maximo 60 km/h dentro de la zona |
| DURATION | Alerta si permanece > 30 minutos |
| FREQUENCY | Alerta si > 5 entradas/dia |

| Tipo de Accion | Descripcion |
|---------------|------------|
| NOTIFICATION | Notificacion in-app |
| ALERT | Alerta escalable |
| LOG | Registro permanente |
| EMAIL | Correo electronico |

*Referencia: `GeofenceRuleEngine.ts`*

---

### Art. 19. Escalamiento de Alertas

#### 19.1 Tiempos de Escalamiento

| Severidad | Tiempo antes de escalar |
|-----------|------------------------|
| CRITICAL | 2 minutos |
| HIGH | 5 minutos |

#### 19.2 Niveles de Escalamiento

| Nivel | Destinatario | Reintentos |
|-------|-------------|-----------|
| Level 1 | OPERATOR + SUPERVISOR | 3 intentos cada 30 segundos |

*Referencia: `alertEscalationService.ts`*

---

## PARTE V — COMUNICACION EN TIEMPO REAL

### Art. 20. Estado Actual

| Canal | Protocolo | Latencia |
|-------|----------|---------|
| Firmware → Servidor | FTPS (archivo RealTime.txt cada 30s) | ~30-35 segundos |
| Servidor → Frontend | WebSocket (`/ws/command-center`) | < 1 segundo |
| Servidor → Frontend | WebSocket (`/ws/alerts`) | < 1 segundo |

**Limitacion actual:** La comunicacion firmware → servidor NO es tiempo real. Es un archivo que se reescribe cada 30 segundos y se sube por FTPS. El frontend solo puede mostrar datos con 30-35 segundos de retraso.

### Art. 21. Arquitectura Objetivo (Tiempo Real)

```
VEHICULO                         SERVIDOR                      CLIENTE
┌──────────┐     WebSocket      ┌──────────────┐    WSS      ┌──────────┐
│ RPi      │ ──── wss:443 ───> │ WS Gateway   │ ────────>   │ Frontend │
│ Firmware │     (TLS, JWT)     │ + Redis PubSub│             │ React    │
│          │ <── commands ───── │              │             │          │
└──────────┘                    └──────────────┘             └──────────┘
```

**Cambios necesarios:**

| Componente | De | A |
|-----------|-----|---|
| Firmware transmision | FTP file upload cada 30s | WebSocket persistente + FTP como fallback |
| Protocolo | FTPS (archivo) | WSS (stream JSON) |
| Latencia | ~30-35 segundos | < 2 segundos |
| Bidireccional | No (solo upload) | Si (comandos al vehiculo) |
| Fallback | Ninguno | Si no hay WS, FTP como antes |

**Beneficios:**
- Tracking GPS en tiempo real (no cada 30s)
- Comandos al vehiculo (activar modo emergencia, solicitar diagnostico)
- Telemetria de estabilidad en vivo para formacion
- Alertas inmediatas (no con 30s de retraso)

---

## PARTE VI — SEGURIDAD Y MULTI-TENANCY

### Art. 22. Aislamiento de Datos

| Regla | Implementacion |
|-------|---------------|
| Cada organizacion ve SOLO sus datos | `WHERE organizationId = req.orgId` en toda query |
| orgId viene del token JWT, NUNCA del request body/query | Middleware `requireOrg.ts` |
| Acceso cross-org (solo GLOBAL_ADMIN) | Registrado en AuditLog |
| WebSocket scoped por org | Posiciones/alertas filtradas por organizationId |

### Art. 23. Autenticacion

| Capa | Metodo |
|------|--------|
| Frontend → Backend | JWT (HS256) + CSRF token |
| WebSocket | JWT via query param o header + tickets uso unico (10s TTL) |
| Training kiosco | RFID → JWT independiente (training_token) |
| API externa | API Key (hash validado contra DB) |

### Art. 24. Cifrado

| Conexion | Protocolo |
|----------|----------|
| Cliente → Servidor | HTTPS (TLS 1.2+, Certbot/Let's Encrypt) |
| WebSocket | WSS (TLS) |
| Firmware → Servidor | FTPS (TLS) — objetivo: WSS |
| Backend → Base de datos | TCP local (red Docker aislada) |
| Backend → Redis | TCP local con requirepass |

---

## APENDICES

### A. Formulas de Referencia

**Haversine (distancia entre 2 puntos GPS):**
```
d = 6371000 * 2 * atan2(sqrt(a), sqrt(1-a))
donde a = sin²(dlat/2) + cos(lat1)*cos(lat2)*sin²(dlon/2)
```

**Load Transfer Ratio:** `LTR = |Fderecha - Fizquierda| / Ftotal`

**Dynamic Rollover Stability:** `DRS = 1 - |ay / (SSF * 9.81)|`

### B. Constantes Fisicas

| Constante | Valor |
|-----------|-------|
| Gravedad estandar (g) | 9.81 m/s² |
| Radio Tierra | 6,371,000 m |

### C. Base Legal

- Reglamento General de Circulacion (DGT) — Decreto 1812/1974
- Ley de Trafico y Seguridad Vial — Real Decreto Legislativo 6/2015
- ISO 13623 (Vehicle Stability Assessment)

### D. Historial de Versiones

| Version | Fecha | Cambios |
|---------|-------|---------|
| 3.0.0 | Abril 2026 | Normativa integral, TLS, Training completo |
| 2.0.0 | Febrero 2026 | StabilityProcessor v2, reconstruccion SI |
| 1.0.0 | Octubre 2025 | Version inicial |

---

*Documento verificable. Cada regla incluye referencia al archivo fuente para auditoria independiente.*
*Ultima verificacion contra codigo: 2026-04-09*
