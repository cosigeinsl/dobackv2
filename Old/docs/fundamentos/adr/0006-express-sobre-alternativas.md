# ADR-0006: Express sobre NestJS y Fastify

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El backend expone 804 endpoints REST distribuidos en 108 archivos de rutas y soporta una cantidad significativa de middleware transversal (autenticación, tenancy, CSRF, rate-limiting, cache, logging, auditoría).

La elección del framework web condiciona la productividad, la estructura del código y el perfil de rendimiento del sistema.

## Decisión

Adoptar **Express 4** como framework web principal. Se aprovecha su ecosistema de middleware ampliamente adoptado (helmet, cors, csrf-csrf, express-rate-limit, passport, multer, swagger-ui-express) y su falta de opinión sobre la estructura interna del código, lo que permite aplicar la arquitectura por capas descrita en `FUNDAMENTOS-PROYECTO.md` §5 sin imponer patrones ajenos.

## Alternativas consideradas

- **NestJS**: Framework opinado con inyección de dependencias, decoradores y módulos. Pros: estructura impuesta que ayuda en equipos grandes, tipado fuerte, integración natural con TypeScript. Contras: curva de aprendizaje elevada, acoplamiento a los patrones Angular-style, la estructura impuesta habría entrado en conflicto con el diseño concreto del dominio, más difícil incorporar middleware de terceros sin wrappers.
- **Fastify**: Framework centrado en rendimiento. Pros: notablemente más rápido que Express; plugins tipados. Contras: ecosistema más pequeño, algunos middlewares Express populares no tienen equivalente directo, el beneficio de rendimiento no es decisivo para nuestros perfiles de carga (dominados por I/O a base de datos y procesamiento asíncrono, no por throughput de la capa HTTP).
- **Koa**: Sucesor espiritual de Express por los creadores originales. Contras: ecosistema significativamente menor; la API moderna con async/await no compensa la pérdida de compatibilidad con middleware Express.
- **Hono**: Framework ultra-ligero moderno. Contras (al momento de la decisión): muy joven; ecosistema de middleware escaso; incertidumbre sobre estabilidad a medio plazo.

## Consecuencias

### Positivas

- **Ecosistema amplio**: cualquier middleware popular está disponible y probado en producción
- **Sin opiniones rígidas**: hemos podido imponer la arquitectura por capas (rutas → middleware → controladores → servicios → Prisma) sin luchar contra el framework
- **Madurez demostrada**: 15+ años de producción en miles de sistemas
- **Curva de aprendizaje baja**: cualquier desarrollador JavaScript/TypeScript lo conoce

### Negativas

- **Tipado manual de middlewares**: algunos middlewares no traen tipings TypeScript completos
- **Sin inyección de dependencias nativa**: hemos tenido que estructurar servicios para ser testeables sin un contenedor DI, lo que es en realidad positivo pero requiere disciplina
- **Sin generación automática de OpenAPI**: el contrato REST no se deriva del código, hay que mantenerlo aparte (esto es una deuda: ver ADR futuro sobre generación OpenAPI)
- **Rendimiento inferior a Fastify** para throughput HTTP pico — aceptable dado nuestro perfil de carga

### Seguimiento

- Si el equipo crece más allá de 3 desarrolladores full-time, reabrir la discusión sobre NestJS
- Si los perfiles de latencia HTTP se convierten en cuello de botella (hoy no lo son: la latencia viene de I/O y procesamiento), considerar Fastify

## Referencias

- Punto de entrada: [`backend/src/app.ts`](../../../backend/src/app.ts), [`backend/src/index.ts`](../../../backend/src/index.ts)
- Registro de rutas: [`backend/src/routes/index.ts`](../../../backend/src/routes/index.ts)
- Middleware principal: [`backend/src/middleware/`](../../../backend/src/middleware/)
