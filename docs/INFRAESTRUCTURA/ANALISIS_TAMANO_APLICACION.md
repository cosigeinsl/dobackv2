# Análisis de tamaño de la aplicación DobackSoft

Resumen de qué ocupa más espacio y recomendaciones para reducir (desarrollo, clones y build Docker).

---

## Resumen de tamaños medidos

| Carpeta / concepto        | Tamaño aprox. | Comentario                          |
|---------------------------|---------------|-------------------------------------|
| **frontend/node_modules** | ~704 MB       | Mayor consumidor; muchas deps UI.   |
| **backend/node_modules**  | ~462 MB       | Sharp, PDF, Redis, Turf, etc.       |
| **.git**                  | ~379 MB       | Historial Git (normal en proyectos grandes). |
| **osrm-data**             | ~264 MB       | Datos OSRM (mapas/rutas).           |
| **docs**                  | ~178 MB       | Documentación en repo.              |
| **backend/coverage**      | ~39 MB        | Informes de cobertura de tests.     |
| **backend/backend**       | ~18 MB        | Subcarpeta con logs/estado.         |
| **backend/dist**          | ~13 MB        | Build compilado del backend.        |
| **scripts**               | ~10 MB        | Scripts de utilidad.                |

**Total aproximado (sin contar todo el repo):** ~2,1 GB, dominado por `node_modules` (~1,17 GB) y `.git` (~379 MB).

---

## Por qué ocupa tanto

### 1. Dependencias Node (backend + frontend)

- **Frontend (~704 MB):** Incluye MUI, Ant Design, gráficos (recharts, chart.js, @antv/g2plot, d3), mapas (Leaflet, TomTom), **puppeteer** (pesado, suele ser solo dev), i18n, etc. Tener dos UI kits (MUI y antd) duplica peso.
- **Backend (~462 MB):** Incluye Prisma, Sharp (imágenes), PDF (pdfkit, jspdf), docx, Redis/BullMQ, Turf (geo), etc. Parte es inevitable para las funciones actuales.

### 2. .git

- ~379 MB de historial. Normal en proyectos con muchos commits y archivos grandes que en su día se versionaron (binarios, datos, etc.).

### 3. osrm-data

- ~264 MB de datos OSRM. Necesarios para funcionalidad de rutas; no forman parte del “código” pero sí del repo/clon.

### 4. docs

- ~178 MB de documentación en Markdown y adjuntos dentro del repositorio.

### 5. Artefactos de desarrollo

- **backend/coverage:** informes de tests (se pueden regenerar; no hace falta versionarlos).
- **backend/backend:** logs o estado local (no deberían subirse al repo).

---

## Recomendaciones para reducir tamaño

### Desarrollo y clones

1. **No versionar artefactos pesados**
   - Asegurar que `.gitignore` incluye: `backend/coverage`, `backend/backend`, `**/dist`, `node_modules`, `.env`, logs y cachés.
   - Así nuevos clones no traen coverage ni carpetas de estado.

2. **Clones más ligeros cuando no necesites todo el historial**
   - Para despliegue o CI: `git clone --depth 1 <repo>` (clon superficial).
   - Reduce el tamaño de `.git` en ese clon.

3. **osrm-data**
   - Si no todo el equipo necesita datos OSRM locales, valorar:
     - Descargarlos con un script la primera vez, o
     - Tenerlos en un volumen/compartido y no en el repo.
   - Si se quitan del repo, añadirlos a `.gitignore` y documentar cómo obtenerlos.

4. **docs**
   - Mantener en repo solo lo imprescindible; el resto puede vivir en wiki, Confluence o sitio de documentación.
   - O comprimir/adjuntos grandes fuera del repo y enlazarlos.

### Dependencias (package.json)

5. **Frontend**
   - **Puppeteer:** mover a `devDependencies` si solo se usa en tests/scripts locales (reduce peso en instalación de producción).
   - **UI kits:** valorar usar solo MUI o solo Ant Design para evitar duplicar librerías grandes.
   - Revisar si todas las librerías de gráficos (recharts, chart.js, @antv/g2plot, d3) son necesarias; a veces se puede unificar en una o dos.

6. **Backend**
   - Mantener solo las deps que realmente se usan; de vez en cuando ejecutar el build y revisar imports no usados.
   - Sharp/PDF/docx son pesados pero necesarios para las funciones actuales; no hay mucho que recortar sin cambiar funcionalidad.

### Build Docker

7. **.dockerignore**
   - Ya se excluyen `frontend`, `osrm-data`, `data`, `backups`, `.cursor`, `scripts`, `docs`, `tests`, `.git`, etc., para no enviar 7+ GB al contexto del build.
   - Mantener `node_modules` y `dist` en `.dockerignore`; el build debe hacer `npm ci` y `npm run build` dentro de la imagen.

8. **Imagen final**
   - El tamaño de la imagen Docker lo marcan sobre todo las capas con `node_modules` y el build (frontend/backend). Reducir deps (sobre todo en frontend) y no instalar `devDependencies` en la etapa de producción ayuda.

---

## Checklist rápido

- [ ] `backend/coverage` y `backend/backend` en `.gitignore` (y no commitearlos).
- [ ] Puppeteer en `devDependencies` en frontend si no se usa en producción.
- [ ] Revisar si se pueden eliminar o sustituir dependencias duplicadas (MUI vs antd, varias libs de gráficos).
- [ ] Clones superficiales (`git clone --depth 1`) donde no se necesite historial completo.
- [ ] .dockerignore actualizado para no incluir docs, osrm-data, .git, tests, etc. (ya aplicado en el repo).

---

*Documento generado a partir del análisis del repositorio. Los tamaños son aproximados y pueden variar según el entorno.*
