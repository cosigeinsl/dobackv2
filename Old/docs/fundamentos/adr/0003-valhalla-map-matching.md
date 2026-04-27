# ADR-0003: Valhalla para map-matching

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El pipeline de análisis de estabilidad requiere alinear trazas GPS con el grafo vial real (**map-matching**) para:

1. Obtener la calle concreta por la que pasó el vehículo en cada instante
2. Consultar el límite de velocidad vial aplicable en cada tramo
3. Enriquecer los eventos detectados con el contexto vial (tipo de vía, curvatura, cruces)

Sin map-matching, solo disponemos de coordenadas latitud/longitud y velocidad calculada — insuficiente para detectar "excesos de velocidad contextuales" o asociar eventos a tramos viales concretos.

## Decisión

Adoptar **Valhalla** (open-source, mantenido por Mapbox/community) como motor de map-matching. Desplegado como contenedor dedicado dentro del mismo stack Docker del sistema (`valhalla` en `docker-compose.yml`), inicialmente con tiles de OpenStreetMap del área metropolitana de Madrid.

Arquitectura de contingencia: ante indisponibilidad de Valhalla, el sistema recurre a un **motor local de límites de velocidad** basado en datos OpenStreetMap preimportados mediante `osm-pbf-parser` (tabla `road_speed_limits`).

## Alternativas consideradas

- **Google Maps Roads API / Snap to Roads**: Precisión alta, API estable, SLA comercial. Contras: coste por petición que escala con el volumen de procesamiento; dependencia de proveedor cerrado; latencia de red en cada petición.
- **Mapbox Map Matching API**: Similar al anterior, menos costoso. Contras: mismos problemas de dependencia externa y coste recurrente.
- **OSRM**: Alternativa open-source. Contras (al momento de la decisión): menos maduro en map-matching puro que Valhalla, con menor comunidad activa alrededor.
- **Implementación propia**: Control total. Contras: map-matching de calidad es un problema no trivial (Hidden Markov Models sobre grafo vial); reinventar la rueda con alto riesgo de resultados inferiores.

## Consecuencias

### Positivas

- **Sin coste por petición**: procesamos libremente, sin facturación externa
- **Control sobre los tiles**: podemos elegir qué regiones cargar y cuándo actualizar
- **Sin dependencia de conectividad externa** del backend — Valhalla vive en localhost del stack
- Algoritmo de map-matching robusto con comunidad activa

### Negativas

- **Arranque en frío lento**: Valhalla tarda hasta 10 minutos en estar listo al arrancar un contenedor con tiles grandes. Mitigado con `start_period: 600s` en el healthcheck
- **Memoria considerable**: 4 GB asignados al contenedor (suficiente para tiles de Madrid; escalaría con regiones más grandes)
- **Mantenimiento del contenedor**: si el proyecto upstream cambia formato de tiles o API, tenemos que adaptarnos
- **Cobertura geográfica limitada a los tiles cargados**: actualmente solo Madrid (ver ADR futuro si se amplía)

### Seguimiento

- Monitorizar disponibilidad del healthcheck de Valhalla: si falla más del 1% del tiempo, evaluar redundancia o sustitución
- Observar rendimiento del motor local de contingencia: si se activa con frecuencia, investigar causas
- Si el alcance geográfico se amplía más allá de España, reconsiderar si Valhalla embebido sigue siendo viable o conviene externalizar

## Referencias

- Configuración: [`docker-compose.yml`](../../../docker-compose.yml) (servicio `valhalla`)
- Motor local contingencia: `backend/src/services/LocalSpeedLimitService.ts`
- Test de integración (incluyendo degradación): `backend/src/__tests__/integration/valhallaSpeedLimit.test.ts`
- Documentación Valhalla: https://valhalla.github.io/valhalla/
