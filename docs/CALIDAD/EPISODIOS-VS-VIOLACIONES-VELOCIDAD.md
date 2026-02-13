# Episodios vs Violaciones Raw en Velocidad

**Fecha:** 2026-02-13  
**Contexto:** Plan de unificación de datos del dashboard (Fase 3)

## Resumen

Las distintas vistas del sistema muestran excesos de velocidad de formas diferentes. Es normal que los totales no coincidan entre pestañas.

## Dónde se muestra qué

| Vista | Fuente | Qué cuenta | Ejemplo |
|-------|--------|------------|---------|
| **Pestaña Velocidad** | `GET /api/speed/violations` | **Episodios** (excesos cercanos en tiempo agrupados) | 11 episodios |
| **Visor / Timeline** | `speed_violations` (BD) | **Violaciones individuales** (raw) | 41 puntos |
| **Resumen por sesión** | `summary-by-session` | **Violaciones individuales** por sesión | Por sesión |

## Explicación

- **Episodios:** Varios excesos que ocurren cerca en tiempo/espacio se agrupan en un solo episodio. El backend usa `agruparPorEpisodios` para la pestaña Velocidad. El total es menor.
- **Violaciones raw:** Cada punto GPS que supera el límite cuenta como una violación. El mapa del Visor y el resumen por sesión muestran estos totales. El total es mayor.

## UI

En la pestaña Velocidad hay un icono de información (ℹ️) junto a "Total" que explica esta diferencia al pasar el ratón.
