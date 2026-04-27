# Referencia rápida: Landing de `Gentleman-Programming/engram`

Fecha de revisión: 2026-04-11.

## Hallazgos

- El repositorio `engram` está orientado a un binario Go + documentación técnica (CLI/MCP/TUI), no a una landing web con stack frontend tradicional (por ejemplo `src/`, `public/`, `next.config`, `vite.config`, etc.).
- El contenido “tipo landing” vive principalmente en el `README.md` (hero, propuesta de valor, quick start, tabla de features).
- En `assets/` hay imágenes para documentación (capturas TUI), útiles para secciones visuales de una landing.

## Estructura útil para replicar en tu GH Pages

1. **Hero fuerte y directo**
   - Frase corta de valor.
   - Subtítulo con problema + solución.
   - CTA principal (instalar/probar) y secundario (docs/demo).

2. **Sección de compatibilidad / ecosistema**
   - Lista de plataformas/herramientas soportadas.
   - Mensaje “agnóstico” (funciona con X, Y, Z).

3. **Cómo funciona (4 pasos)**
   - Flujo de uso resumido en pasos numerados.

4. **Tabla de capacidades**
   - Bloque claro de “feature -> beneficio”.

5. **Prueba social y visuales**
   - Capturas del producto.
   - Indicadores (stars, adopción, etc.).

## Recomendación para tu adaptación

- Mantener la estructura narrativa de `README` (hero → prueba → funcionamiento → features → docs/CTA final).
- Rediseñar el estilo visual a tu marca para GitHub Pages (colores, tipografía, screenshots propias, copy personal).
- Si quieres, en el siguiente paso preparo una **landing completa** (HTML/CSS/JS o React/Vite) basada en esta estructura y lista para publicar en `gh-pages`.

## Nota técnica

Por restricciones de red en este entorno no fue posible clonar el repositorio por `git clone`, así que la revisión se hizo desde el contenido público web/raw.
