# 📄 Resumen amigable del Analizador Diario

## ¿Qué muestra el resumen?
- **Distancia y velocidad**: km totales, velocidad máxima y media.
- **Tiempos**: minutos en movimiento vs parado.
- **Claves operativas**: minutos y porcentaje por clave (TALLER, PARQUE, EMERGENCIA, INCENDIO, REGRESO).
- **Excesos de velocidad**: total y desglosados (leve/moderado/grave) + top 5 con hora, velocidad, límite y ubicación.
- **Estabilidad**: total de eventos y severidad (grave/moderada/leve) + top 5 eventos con hora, tipo y SI% si está disponible.
- **Narrativa breve**: frases cortas sobre salidas, intervenciones y tiempos.

## Cómo leerlo (modo bomberos)
1) **Empezar por claves**: minutos en EMERGENCIA/INCENDIO indican actividad operativa; PARQUE/REGRESO muestran tiempos de desplazamiento o espera.
2) **Excesos**: revisar primero los graves; si solo hay leves y de +1 km/h, suelen ser marginales.
3) **Estabilidad**: fijarse en GRAVE/MODERADA; los LEVE son información contextual.
4) **Narrativa**: confirma rangos de horas, distancias y dónde encendieron/apagaron el rotativo.

## Buenas prácticas
- Top eventos: se muestran los 5 más representativos, pero se conserva el total para diagnóstico.
- Geocodificación: opcional; si está desactivada se muestran coordenadas.
- “Calidad” proviene del resumen técnico (EXCELENTE/BUENA/REGULAR/MALA/ERROR).

## Archivos de referencia
- Backend: `backend/src/routes/debug.ts` (campo `resumenBomberos`)
- Frontend: `frontend/src/pages/DebugDailyAnalysis.tsx` (sección “Resumen amigable”)

