## Resumen de Auditoría DobackSoft – Noviembre 2025

**Fecha:** 12/11/2025  
**Vehículos analizados:** DOBACK023, DOBACK027, DOBACK028  

### 1. Objetivo

Documentar los hallazgos finales de la auditoría “Geocercas + Rotativo + GPS” y dejar constancia de los ajustes técnicos aplicados para que la aplicación y la auditoría independiente entreguen resultados idénticos.

### 2. Metodología Aplicada

- **Parsers unificados:** se reemplazaron los parseadores de GPS y rotativo del generador por las funciones usadas en `auditoria_independiente.ts` (normalización de coordenadas, detección de delimitadores y `readFileWithFallback`).
- **Sincronización consistente:** `computeMetricsFromSamples` y `buildSessionReports` ahora trabajan sobre las muestras sincronizadas (`SyncedSample`), igual que la auditoría independiente.
- **Métricas de huecos alineadas:** las métricas `offlineDurationMaxMin` y `offlineEventsCount` se calculan directamente con los mismos umbrales (5 min para WARN, 15 min para CRIT), garantizando coincidencia exacta.
- **Validación automática:** se regeneraron los scripts `generar-reporte-geocercas-rotativo-gps.ts`, `auditoria_independiente.ts` y `generar_diff_auditoria.ts`; los tres `diff_{vehículo}.md` quedaron en ✅.

### 3. Resumen por Vehículo

| Vehículo   | Cobertura rotativo (`rotativoMeasuredRatio`) | Máx. hueco GPS (`offlineDurationMaxMin`, min) | Eventos >15 min (`offlineEventsCount`) | Observaciones clave |
|------------|----------------------------------------------|----------------------------------------------|----------------------------------------|---------------------|
| DOBACK023  | 20.1 %                                       | 11 522.95 (≈192 h)                            | 20                                     | Huecos prolongados y baja cobertura; aún requiere intervención operativa. |
| DOBACK027  | 18.3 %                                       | 2 881.88 (≈48 h)                              | 63                                     | Cobertura CAN reducida y frecuentes cortes, pero alineado con auditoría. |
| DOBACK028  | 19.2 %                                       | 1 836.02 (≈30.6 h)                            | 110                                    | Caso crítico original; tras ajustes el diff quedó 100 % coincidente. |

### 4. Bloque “sin clasificar” – diagnóstico y plan

- **Estado actual:** 31 289 muestras (758 h, 69.31 km) permanecen en “sin clasificar” porque llegan sin geocerca y con `rotativoConfidence="missing"`. Con los parsers nuevos ya no se ocultan, sino que señalan claramente la pérdida de adquisición real.
- **Acciones inmediatas:**
  - Generar un breakdown por `sessionId` para identificar qué sesiones concentran el volumen.
  - Listar los archivos GPS que aportan más registros con coordenadas nulas o cadenas “sin datos”.
  - Correlacionar con rotativo: verificar si los picos de `rotativoConfidence="missing"` coinciden con huecos GPS.
- **Integración en dashboards:**
  - Añadir una barra gris/violeta en el resumen por clave mostrando el % “sin clasificar”.
  - Disparar alertas si la proporción supera el 10 % de la sesión; objetivo: reducirla de forma sostenida por debajo del 5 %.

#### 4.1 Implementación en la aplicación (Depurador sin clasificar)

- **Nueva sección en el tablero:** la pestaña `Geocercas + Rotativo + GPS` incluye el bloque “Depurador sin clasificar”, alineado con la filosofía “no adivinar, solo revelar”.
- **KPIs dedicados:** se muestran muestras, duración, distancia y ratio global del bloque sin clasificar. Cuando se filtra una sesión, aparece un resumen puntual con el % afectado.
- **Top de sesiones y archivos:** tablas ordenables que listan las 5 sesiones con mayor proporción sin clasificar y los 5 archivos GPS que concentran registros sin coordenadas o “sin datos”.
- **Acciones rápidas:** botón “Filtrar sin clasificar” y checkbox “Solo sin clasificar en detalle” sincronizan el filtro de claves, el modal de muestras y las tablas de GPS/rotativo.
- **Detalle enriquecido:** el modal ahora resalta coordenadas nulas, conserva el total de registros y facilita el cruce con `rotativoConfidence` sin estimaciones.
- **Compatibilidad gradual:** `kpiService` admite la nueva estructura `unclassifiedDiagnostics`, permitiendo que el backend active la métrica sin romper contratos previos.

### 5. Conclusiones

1. La aplicación y la auditoría independiente ahora comparten exactamente el mismo dataset base y el mismo cómputo de métricas.  
2. Todos los diffs (`diff_doback023.md`, `diff_doback027.md`, `diff_doback028.md`) presentan coincidencia total dentro de la tolerancia establecida (0.5 p.p., ±1 s, ±0.001 km).  
3. Los valores de cobertura y huecos revelan problemas operativos que deben tratarse fuera del pipeline (sensores desconectados, periodos sin telemetría).  
4. Este documento sirve como referencia rápida para futuras auditorías y como checklist de los ajustes técnicos necesarios para mantener la paridad entre sistemas.

