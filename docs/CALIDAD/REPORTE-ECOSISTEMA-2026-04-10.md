# Reporte de Salud del Ecosistema DobackSoft

**Fecha:** 2026-04-10
**Tipo:** Reconstruccion desde cero (purge + reprocess)
**Alcance:** Todos los datos historicos de los 7 vehiculos de Bomberos de Comunidad de Madrid

---

## 1. Resumen Ejecutivo

Se purgo la base de datos de produccion y se reprocesaron TODOS los datos historicos desde cero con las nuevas reglas de validacion. Esto permite evaluar el estado real del ecosistema: vehiculos, sensores, firmware, pipeline y reglas de negocio.

| Metrica | Valor |
|---------|-------|
| **Sesiones procesadas** | 1,107 |
| **Sesiones completas** (3 sensores) | 709 (64%) |
| **Mediciones estabilidad** | 23.5 millones |
| **Mediciones GPS** | 1.6 millones |
| **Mediciones rotativo** | 1.4 millones |
| **Horas de conduccion registradas** | 808.9 horas |
| **Periodo cubierto** | Sep 2025 — Abr 2026 |

---

## 2. Estado de la Flota

| Vehiculo | Sesiones | Primera | Ultima | Horas | Estado |
|----------|---------|---------|--------|-------|--------|
| DOBACK022 | 0 | — | — | 0 | SIN DATOS — firmware no sube o no instalado |
| DOBACK023 | 55 | 30 sep 2025 | 24 mar 2026 | 21.5h | ACTIVO — baja actividad |
| DOBACK024 | 472 | 29 sep 2025 | 13 ene 2026 | 381.8h | INACTIVO DESDE ENE — fue el mas activo |
| DOBACK025 | 0 | — | — | 0 | SIN DATOS — firmware no sube o no instalado |
| DOBACK026 | 0 | — | — | 0 | SIN DATOS — firmware no sube o no instalado |
| DOBACK027 | 354 | 29 sep 2025 | 1 abr 2026 | 247.3h | ACTIVO — segundo mas activo |
| DOBACK028 | 224+ | 1 oct 2025 | 29 nov 2025 | 158.3h+ | INACTIVO DESDE NOV — procesando |

### Hallazgos de flota

- **3 vehiculos sin datos** (022, 025, 026): firmware no instalado, no funcional, o no sube archivos
- **DOBACK024** dejo de subir datos en enero 2026 — probable fallo de firmware o desinstalacion
- **DOBACK028** dejo de subir en noviembre 2025 — misma situacion
- **Solo 2 vehiculos activos** en abril 2026: DOBACK023 y DOBACK027

---

## 3. Salud de Sensores por Vehiculo

| Vehiculo | GPS OK (>=12 pts) | Sin GPS | Rotativo | Diagnostico |
|----------|-------------------|---------|----------|-------------|
| DOBACK023 | 82% | 4% | 67% | GPS BUENO, rotativo intermitente |
| DOBACK024 | 84% | 6% | 85% | GPS BUENO, rotativo bueno |
| DOBACK027 | **60%** | **25%** | 67% | **GPS DEGRADADO** — 1 de cada 4 sesiones sin GPS |
| DOBACK028 | 85% | 8% | 70% | GPS BUENO, rotativo intermitente |

### Diagnostico de sensores

**GPS:**
- DOBACK027 tiene el peor GPS de la flota (60% OK vs 82-85% de los demas)
- 25% de sus sesiones no tienen ningun punto GPS — modulo GPS con problemas de cold start o hardware degradado
- Tiempo de cold start GPS observado: 7-17 minutos (todos los vehiculos)
- Recomendacion: revisar fisicamente el modulo GPS de DOBACK027

**Rotativo:**
- Ninguno llega al 100% — el sensor rotativo no se instalo en todos los vehiculos o falla intermitentemente
- DOBACK024 tiene el mejor (85%), los demas estan en 67-70%
- El rotativo es OPCIONAL en las nuevas reglas — correcto dada esta realidad

**Fechas GPS corruptas:**
- ~3,200 lineas con fecha `XX/32/206` detectadas en produccion
- Causa: modulo GPS envia tramas NMEA corruptas durante arranque frio
- Fix: validacion de rangos en firmware v2.0 (rama lista, pendiente deploy)

---

## 4. Calidad de Datos

| Tipo | Sesiones | % del total |
|------|---------|-------------|
| **Completas** (estabilidad + GPS + rotativo) | 709 | 64% |
| **Sin rotativo** (estabilidad + GPS) | 138 | 12% |
| **GPS parcial** (1-11 puntos, arranque frio) | 124 | 11% |
| **Sin GPS** (solo estabilidad, archivo GPS vacio) | 136 | 12% |
| **TOTAL** | 1,107 | 100% |

### Volumenes de datos

| Sensor | Mediciones totales | Por sesion (promedio) |
|--------|-------------------|---------------------|
| Estabilidad (IMU) | 23,528,931 | ~21,254 (~35 min a 10Hz) |
| GPS | 1,635,209 | ~1,477 (~2h a 5s/muestra) |
| Rotativo | 1,399,892 | ~1,265 (~21 min a 1s/muestra) |

---

## 5. Validacion de Reglas del Pipeline

### Reglas verificadas (desde cero)

| Regla | Umbral | Sesiones que la violan | Resultado |
|-------|--------|----------------------|-----------|
| Estabilidad obligatoria | Debe existir | 0 violaciones | CORRECTO |
| Min 100 mediciones estabilidad | >=100 | 0 violaciones | CORRECTO |
| Min 120 segundos duracion | >=120s | 0 violaciones | CORRECTO |
| GPS obligatorio como archivo | Archivo debe existir | 136 sesiones "GPS sin datos" (aceptadas) | CORRECTO |
| Distancia minima | >=100m | Rechaza correctamente vehiculos estaticos | CORRECTO |
| Velocidad minima | >=3 km/h | Rechaza correctamente motor encendido sin movimiento | CORRECTO |
| Deteccion duplicados | Hash de sesion | Funciona correctamente | CORRECTO |

### Rechazos del pipeline

| Razon | Cantidad | Veredicto |
|-------|---------|-----------|
| Duplicada (cron automatico ya proceso) | ~65 | Correcto — doble procesamiento detectado |
| Distancia < 100m | 3 | Correcto — vehiculo estacionado (29m, 42m, 83m) |
| Duracion < 120s | 2 | Correcto — sesiones de 107s y 116s |
| Archivos muy pequenos (<100 mediciones) | 5 | Correcto — ruido, no conduccion |
| Timeout (archivos >50MB) | 2 | Reintentable — necesita mas tiempo de procesamiento |

**0 rechazos incorrectos. Todas las decisiones del pipeline son verificablemente correctas.**

---

## 6. Limites de Velocidad (DGT)

| Tipo de via | Limite base | Bonus emergencia | Efectivo con rotativo |
|------------|------------|-----------------|----------------------|
| Urbana | 50 km/h | +20 km/h | 70 km/h |
| Interurbana | 80 km/h | +20 km/h | 100 km/h |
| Autopista | 90 km/h | +20 km/h | 110 km/h |

Corregidos el 2026-04-09 (antes: 80/100/120 — incorrectos).

---

## 7. Infraestructura

| Componente | Estado |
|-----------|--------|
| Backend | healthy (DB ok, Redis ok) |
| Memoria | 300-560 MB (15-28% de 2GB limit) — estable |
| BD | 1,107 sesiones, 26.5M mediciones, sin fantasmas |
| FTP | TLS activo, PASV con IP real |
| SSH | PasswordAuth OFF, fail2ban activo |
| Firewall | 6 reglas (limpio) |

---

## 8. Problemas Abiertos

| # | Problema | Impacto | Accion |
|---|---------|---------|--------|
| 1 | 3 vehiculos sin datos (022, 025, 026) | No se monitorean | Verificar instalacion firmware |
| 2 | DOBACK024 inactivo desde enero | Flota reducida | Verificar dispositivo |
| 3 | DOBACK028 inactivo desde noviembre | Flota reducida | Verificar dispositivo |
| 4 | DOBACK027 GPS degradado (60%) | 25% sesiones sin ubicacion | Revisar modulo GPS fisico |
| 5 | 2 archivos timeout (>50MB) | 2 dias sin procesar | Reprocessar con mas tiempo |
| 6 | 12 sesiones sin distancia calculada | KPIs incompletos | Reprocesar post-procesamiento |
| 7 | Firmware v2.0 pendiente de deploy | Fixes no llegan a campo | Merge PR + deploy a vehiculos |
| 8 | Mensaje "Sin detalle de validacion" | Trazabilidad pobre | Mejorar mensaje de rechazo |

---

## 9. Conclusion

El reprocesamiento desde cero demuestra que:

1. **El pipeline funciona correctamente** — 0 rechazos incorrectos, todas las reglas se aplican coherentemente
2. **La flota esta degradada** — solo 2 de 7 vehiculos activos, 3 sin datos historicos
3. **DOBACK027 necesita atencion** — GPS al 60% es insuficiente para velocidad/distancia
4. **Los datos existentes son de alta calidad** — 64% sesiones completas, 23.5M mediciones de estabilidad
5. **La normativa se cumple** — umbrales de duracion, mediciones, velocidad y distancia verificados

*Reporte generado automaticamente durante el reprocesamiento from-scratch del 10 de abril de 2026.*
