# SDD: Telemetria en Tiempo Real via WebSocket

## Exploration

### Estado Actual

```
RPi → archivo .txt cada 30s → FTPS → VPS disco → sync_ftp.sh (5min) → datosDoback/ → cron IngestionProcessor → BD
                                                                                                    ↓
Frontend ← WSS /ws/command-center ← Redis pub/sub ← CommandCenterService ← RealTimeGPSServiceV2 (poll disco 10s)
```

**Latencia total: 30s (upload) + 5 min (sync) + 10s (poll) = hasta 5.5 min**

La infraestructura de WebSocket ya existe y es robusta:
- `/ws/command-center` con auth T3-03 (tickets 10s), multi-tenant, 5 canales
- `/ws/alerts` con broadcast scoped por org
- Redis pub/sub con fallback a EventEmitter
- `CommandCenterService` con listeners para posicion, alertas, estabilidad, vehicle state
- `VehiclePosition` interface completa
- Rate limiting, heartbeat 30s, max payload 64KB

### Diseño: /ws/vehicle

**Nuevo endpoint para que los vehiculos envien telemetria directamente por WebSocket.**

```
RPi → WSS /ws/vehicle (JSON packets) → VehicleIngestGateway → Redis pub/sub → CommandCenter → Frontend
                                              ↓
                                    SessionBuffer (memoria)
                                              ↓
                                    Flush a BD cada 30s
                                              ↓
                                    Session + Measurements (Prisma)
```

**Latencia: < 2 segundos** (RPi → Backend → Redis → Frontend)

### Componentes Nuevos

#### 1. VehicleWebSocket (`websocket/vehicleWebSocket.ts`)

```typescript
// Path: /ws/vehicle
// Auth: device token (JWT con vehicleId + orgId, sin expirar o long-lived)

interface VehicleAuthPayload {
    vehicleId: string;
    organizationId: string;
    deviceIdentifier: string;  // DOBACK024
}

// Mensajes RPi → Backend
interface VehicleTelemetryMessage {
    type: 'GPS' | 'STABILITY' | 'ROTATIVO' | 'CAN' | 'STATUS' | 'HEARTBEAT';
    timestamp: string;  // ISO 8601
    data: GPSPacket | StabilityPacket | RotativoPacket | CANPacket | StatusPacket;
}

interface GPSPacket {
    lat: number;
    lon: number;
    alt: number;
    speed: number;
    hdop: number;
    satellites: number;
    fix: number;
}

interface StabilityPacket {
    ax: number; ay: number; az: number;
    gx: number; gy: number; gz: number;
    roll: number; pitch: number; yaw: number;
    si: number; accmag: number;
}

interface RotativoPacket {
    status: 0 | 1;
}

// Mensajes Backend → RPi (comandos)
interface VehicleCommandMessage {
    type: 'DIAGNOSTIC' | 'CONFIG_UPDATE' | 'REBOOT' | 'PING';
    data?: Record<string, unknown>;
}
```

#### 2. SessionBuffer (`services/realtime/SessionBuffer.ts`)

Buffer en memoria que acumula paquetes y los persiste periodicamente:

```
Paquete GPS llega
  → SessionBuffer.push(vehicleId, packet)
  → Si primer paquete: crear nueva sesion temporal
  → Actualizar RealtimePosition en Redis (inmediato)
  → Publicar a cc:org:{orgId}:positions (inmediato)
  → Acumular en buffer de memoria

Cada 30 segundos:
  → Flush buffer a BD (batch INSERT)
  → StabilityMeasurement, GpsMeasurement, RotativoMeasurement

Gap de 5 minutos sin datos:
  → Cerrar sesion actual
  → Calcular KPIs de la sesion
  → Marcar como COMPLETED
```

#### 3. DeviceTokenService (`services/auth/DeviceTokenService.ts`)

Tokens de larga duracion para dispositivos:

```typescript
// Generacion (admin crea token para vehiculo)
POST /api/admin/devices/:vehicleId/token
  → { token: "dbt_...", expiresAt: null }  // no expira

// Validacion (vehiculo conecta)
VehicleWebSocket.authenticate(request):
  → Extrae token de ?token= o Authorization header
  → Valida contra Device.authToken (hash)
  → Retorna { vehicleId, organizationId }
```

### Cambios en Firmware

```python
# Nuevo: src/transmitters/ws_transmitter.py
class WebSocketTransmitter(threading.Thread):
    def __init__(self, config, data_queue, shutdown_event):
        self.ws_url = config.get('websocket', {}).get('url')
        self.token = config.get('websocket', {}).get('token')
        self.connected = False
    
    def run(self):
        while not self.shutdown_event.is_set():
            try:
                ws = websocket.create_connection(
                    f"{self.ws_url}?token={self.token}",
                    timeout=10
                )
                self.connected = True
                log.info("WebSocket conectado")
                
                while not self.shutdown_event.is_set():
                    packet = self.data_queue.get(timeout=1)
                    ws.send(json.dumps(packet))
                    
            except Exception as e:
                self.connected = False
                log.warning(f"WS desconectado: {e}. Reintentando en 5s...")
                self.shutdown_event.wait(5)
    
    def is_connected(self):
        return self.connected
```

```yaml
# config.yaml
websocket:
  enabled: true
  url: "wss://dobackhums.com/ws/vehicle"
  token: "CHANGE_ME_DEVICE_TOKEN"
  fallback_to_ftp: true  # si WS falla, FTP sigue
```

### Integracion con Pipeline Existente

```
                    ┌─── WebSocket (nuevo) ──→ SessionBuffer → BD
                    │
Vehiculo (RPi) ────┤
                    │
                    └─── FTP (fallback) ──→ sync_ftp.sh → IngestionProcessor → BD
```

**Ambos paths producen el mismo resultado** en la BD: Session + Measurements. La diferencia es la latencia.

El `SessionBuffer` usa el mismo `StabilityProcessor`, `SpeedAnalyzer`, y `EventDetector` que el pipeline de archivos. No se duplica logica.

### Canales Redis (nuevos)

```typescript
// Ademas de los existentes cc:org:{orgId}:*
'cc:vehicle:{vehicleId}:telemetry'     // Stream de todos los paquetes (debug)
'cc:vehicle:{vehicleId}:connected'     // Estado de conexion WS
```

### Seguridad

| Aspecto | Implementacion |
|---------|---------------|
| Auth | Device token (hash en BD, long-lived) |
| Multi-tenant | vehicleId → organizationId validation |
| Rate limit | Max 20 paquetes/segundo por vehiculo |
| Payload | Max 4KB por mensaje (un paquete de telemetria) |
| TLS | WSS obligatorio (Nginx termina TLS) |
| Reconnect | Backoff exponencial 5s, 10s, 20s, 60s max |

### Fases de Implementacion

| Fase | Que | Esfuerzo | Dependencias |
|------|-----|----------|-------------|
| **F1** | DeviceTokenService + VehicleWebSocket (solo GPS) | 3 dias | Ninguna |
| **F2** | SessionBuffer + flush a BD | 3 dias | F1 |
| **F3** | Firmware WebSocketTransmitter (solo GPS) | 2 dias | F1 deployed |
| **F4** | Stability + Rotativo por WS | 2 dias | F2 |
| **F5** | Comandos backend → vehiculo | 2 dias | F3 |
| **F6** | Training live (instructor ve alumno en tiempo real) | 3 dias | F4 |
| **Total** | | **~15 dias** | |

### Riesgos

| Riesgo | Mitigacion |
|--------|-----------|
| Vehiculos sin internet estable | FTP como fallback automatico |
| Memoria del RPi con buffer WS | Max 1000 paquetes en buffer, despues descarta |
| Backend overload con muchos vehiculos | Rate limit + Redis buffer, no procesar inline |
| Desconexion frecuente (tuneles, cobertura) | Reconnect automatico, SessionBuffer tolera gaps |
| Datos duplicados (WS + FTP simultaneo) | Deduplicacion por timestamp + vehicleId |

### Comparativa con Estado Actual

| Metrica | FTP actual | WebSocket objetivo |
|---------|-----------|-------------------|
| Latencia GPS | 5.5 min | < 2s |
| Alertas | Post-procesamiento | Inmediatas |
| Bidireccional | No | Si (comandos) |
| Training live | No | Si |
| Archivos en disco | Miles por dia | 0 (stream directo) |
| Fallback | Unico canal | FTP como backup |
| Complejidad firmware | Baja (FTP) | Media (WS + reconnect) |

### Recomendacion

Implementar en fases empezando por F1+F2 (backend) antes de tocar firmware. Asi se puede testear el endpoint con un script Python antes de desplegar a vehiculos reales.

**Ready for Proposal: SI**
