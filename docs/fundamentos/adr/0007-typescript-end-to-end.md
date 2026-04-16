# ADR-0007: TypeScript extremo a extremo

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El sistema combina backend Node.js y frontend SPA. Una decisión fundacional era qué lenguaje emplear en cada capa: ambos en JavaScript puro, ambos en TypeScript, o combinaciones (p. ej. backend Go/Python + frontend JS/TS).

## Decisión

Utilizar **TypeScript 5.x** como lenguaje único tanto en backend (`dobacksoft-backend`) como en frontend (`DobackSoft-frontend`). Prisma genera cliente tipado; Zod valida entrada con tipos inferibles; React Query aporta tipos sobre las respuestas del backend consumido desde el frontend.

## Alternativas consideradas

- **JavaScript puro en ambas capas**: Más rápido para empezar; sin paso de compilación. Contras: la clase completa de errores detectables en compilación pasaría a detectarse en runtime, con impacto en producción; el esfuerzo de testing necesario para compensar la falta de tipado sería mayor.
- **Backend Go / Python + frontend TypeScript**: Go da rendimiento superior, Python tiene gran ecosistema de librerías numéricas. Contras: dos lenguajes en el proyecto; no podríamos compartir tipos entre capas; el equipo tendría que mantener expertise en ambos; pérdida del flujo natural Prisma → React Query.
- **TypeScript con modo permisivo** (muchos `any` implícitos): Menos fricción. Contras: perdemos la mayor parte del valor del tipado; lo hemos hecho parcialmente y es lo que ha generado la deuda técnica reconocida en §5.6.1 (~1.151 `any` en backend).

## Consecuencias

### Positivas

- **Tipado compartido backend-frontend**: tipos DTO se comparten o duplican estructuralmente, detectando desajustes en tiempo de compilación
- **Autocompletado del IDE excepcional**: especialmente con cliente Prisma generado
- **Detección temprana de refactors**: cambiar un campo en el schema Prisma rompe la compilación del código que lo consume
- **Un solo ecosistema**: los desarrolladores fluidos entre capas sin cambio de lenguaje

### Negativas

- **Deuda técnica en tipado explícito**: aproximadamente 1.151 declaraciones `any` en el backend, documentadas como ítem RNF-09 y abordadas mediante regla boy scout (ver `FUNDAMENTOS-PROYECTO.md` §10 y ADR futuro sobre estrategia de absorción)
- **Paso de compilación obligatorio**: cada cambio requiere `tsc` o `ts-node`, con impacto en tiempos de arranque en desarrollo
- **Cliente Prisma generado añade tiempo**: `prisma:generate` debe ejecutarse tras cada cambio del schema
- **Rendimiento inferior a Go en escenarios CPU-bound**: irrelevante hoy, el cuello de botella es I/O

### Seguimiento

- Medir evolución del contador de `: any` en backend mes a mes. Objetivo: reducción sostenida
- Observar tiempos de CI: si `tsc` supera un umbral problemático, evaluar compilación incremental o swc/esbuild

## Referencias

- Versiones: `typescript: ~5.9.3` (backend), `typescript: ^5.8.3` (frontend)
- Configuración: `backend/tsconfig.json`, `frontend/tsconfig.json`
- Convención: "No usar `: any` sin justificación explícita" ([`CLAUDE.md`](../../../CLAUDE.md))
