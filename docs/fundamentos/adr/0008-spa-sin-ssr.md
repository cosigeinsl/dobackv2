# ADR-0008: SPA React sin renderizado en servidor

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El frontend necesita ofrecer dashboards operativos interactivos, cartografía en tiempo real, visualizaciones complejas (gráficos, mapas térmicos) y un asistente conversacional. La elección es entre:

1. **SPA (Single Page Application)** — render en cliente, backend expone solo API
2. **SSR (Server-Side Rendering)** con frameworks tipo Next.js — render en servidor, hidratación en cliente
3. **SSG (Static Site Generation)** — páginas pre-renderizadas

## Decisión

Adoptar arquitectura **SPA React servida estáticamente** tras un proceso de compilación con Vite. El backend se limita a exponer la API REST consumida por la SPA. Sin renderizado en servidor ni páginas pre-generadas.

## Alternativas consideradas

- **Next.js con SSR**: Pros: SEO mejor, primer render más rápido, puede simplificar ciertos flujos. Contras: la mayor parte de la aplicación está detrás de autenticación (no se indexa), los dashboards requieren interacción intensiva (el SSR aporta poco beneficio real), introduciría acoplamiento entre frontend y un servidor Node adicional que complicaría el despliegue.
- **Next.js con SSG + ISR**: Pros: rendimiento top. Contras: el sistema es fundamentalmente dinámico y multi-tenant; el SSG no encaja naturalmente.
- **Remix / TanStack Start**: Alternativas modernas con enfoque orientado a datos. Contras: ecosistema menos maduro al momento de la decisión; la complejidad adicional no se justifica cuando el backend ya está claramente separado como API.
- **Renderizado en el backend Express con templates (EJS, Handlebars)**: Enfoque tradicional. Contras: incompatible con el perfil interactivo de dashboards que requieren estado cliente sustantivo.

## Consecuencias

### Positivas

- **Separación limpia**: frontend y backend evolucionan de forma independiente, con un único punto de contacto (la API REST)
- **Despliegue del frontend minimalista**: un nginx sirviendo archivos estáticos (512 MB de RAM)
- **Caché agresiva posible**: los archivos estáticos son inmutables por hash de build
- **Desarrollo frontend aislado**: Vite dev server sin acoplamiento con el backend durante desarrollo
- **Cliente nunca necesita "hidratación"**: los estados se cargan via React Query sobre la API

### Negativas

- **SEO irrelevante**: no es un problema aquí (la aplicación está detrás de autenticación)
- **Primer render más lento** en conexiones lentas (hay que descargar el bundle antes de pintar nada)
- **No hay server-side validation "gratis"**: toda validación se hace en el backend vía middleware (Zod)
- **Tamaño del bundle importa**: requiere disciplina para no crecer sin control (code splitting, lazy loading)

### Seguimiento

- Monitorizar tamaño del bundle JS (objetivo: gzip < 500 KB para la ruta inicial)
- Medir Largest Contentful Paint: si supera 2.5 s en dispositivos reales, considerar optimizaciones específicas (ruta crítica, code splitting)

## Referencias

- Build tool: Vite 6.3.5
- Bundler output: `frontend/dist/` servido por nginx en el contenedor `frontend`
- Configuración API cliente: [`frontend/src/config/api.ts`](../../../frontend/src/config/api.ts)
