# Arquitectura Conceptual

## Objetivo

Diseñar una arquitectura minima y escalable para `World Reveal` que permita pasar de vision a producto sin romper claridad.

---

## Capas

### 1. Ingestion layer

Entrada de:
- carpetas locales
- repos locales
- markdown
- arboles de codigo

### 2. Source index

Indice de fuentes que registra:
- path
- rol
- longitud
- resumen
- estado de lectura

### 3. Extraction layer

Separacion entre:
- extraccion documental
- extraccion de codigo
- extraccion de estructura

### 4. Live memory

Memoria viva del proyecto:
- hechos detectados
- relaciones
- piezas pendientes
- decisiones importantes

### 5. Contradiction layer

Detecta:
- conflicto entre docs y codigo
- claims sin evidencia
- piezas prometidas no presentes
- expansiones prematuras

### 6. Synthesis layer

Produce:
- historia ejecutiva
- mapa del mundo
- acciones recomendadas

### 7. Audit layer

Registra:
- fuente usada
- paso ejecutado
- conclusion derivada
- grado de confianza

---

## Salidas humanas

- `world map`
- `executive story`
- `contradictions`
- `action stack`
- `audit trail`

---

## Regla de crecimiento

Los agentes especializados solo deben añadirse despues de que estas capas basicas entreguen valor claro.

