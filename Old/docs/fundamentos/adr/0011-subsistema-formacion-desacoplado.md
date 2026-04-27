# ADR-0011: Subsistema de formación con autenticación independiente

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El sistema incluye un módulo de formación orientado a actividades docentes (centros de formación vial, simulaciones para cuerpos de emergencia). Este módulo tiene:

- Actores propios: Instructor, Alumno, Administrador de formación (distintos de ADMIN/MANAGER/USER del sistema principal)
- Entidades propias: `TrainingUser`, `TrainingRoute`, `TrainingKiosk`, `TrainingSession`, etc.
- Flujos propios: sesiones de entrenamiento, evaluaciones, comparativas entre alumnos, reportes específicos
- Potencial comercial independiente del sistema principal

La pregunta es: ¿integrar como subsistema dentro del sistema principal o mantenerlo desacoplado?

## Decisión

Mantener el subsistema de formación **dentro del mismo repositorio y misma base de datos** que el sistema principal, pero con **autenticación independiente** (`training_token` JWT firmado con secreto distinto) y middleware específico (`requireFormacion`, `requireFormacionCompleta`) desacoplado del middleware de tenancy principal.

Modelo de datos vive en el mismo schema Prisma pero bajo nomenclatura `Training*` / `conductor_*`. Rutas del subsistema se concentran en `backend/src/routes/training.ts` (46 endpoints).

## Alternativas consideradas

- **Sistema completamente separado** (repositorio distinto, BD distinta, despliegue distinto): Pros: máximo aislamiento; potencial comercial independiente más claro. Contras: duplicación de infraestructura, duplicación de utilidades (logging, auth, observabilidad); complica el mantenimiento dada la escala actual del equipo.
- **Integración total con el sistema principal** (mismos roles, misma auth, misma tenancy): Pros: simplicidad máxima. Contras: mezcla dos modelos de dominio distintos; el subsistema de formación tiene un modelo de permisos muy específico (kioscos, rfid cards) que contaminaría el sistema principal.
- **Microservicio independiente comunicado vía API**: Pros: separación lógica clara. Contras: complejidad desproporcionada para un solo subsistema; coste operativo de un servicio adicional.

## Consecuencias

### Positivas

- **Preparado para extracción futura**: si decidimos comercializarlo por separado, el desacoplamiento de auth y modelo ya está hecho; solo requiere extraer las tablas `Training*` y `conductor_*` y republicar el subconjunto de rutas
- **Aislamiento de seguridad**: un compromiso del token de formación no afecta al sistema principal (distinto JWT secret)
- **Economía de infraestructura actual**: reutilizamos Postgres, Redis, backend Express, pipeline de CI/CD
- **Una sola operación de deploy**: simplicidad para el tamaño de equipo actual

### Negativas

- **Coexistencia en la misma BD**: el backup y las migraciones afectan simultáneamente a los dos contextos
- **Riesgo de acoplamiento accidental**: si alguien en el código principal consulta tablas de formación sin criterio, crea dependencia que complicaría la extracción futura
- **Dos sistemas de auth en el mismo backend**: añade superficie de mantenimiento

### Seguimiento

- Revisar periódicamente que el código del sistema principal NO importa servicios `Training*` (si ocurre, es señal de acoplamiento)
- Si la adopción comercial del módulo de formación progresa, reabrir la decisión hacia extracción a servicio separado

## Referencias

- Rutas del subsistema: [`backend/src/routes/training.ts`](../../../backend/src/routes/training.ts)
- Controladores: `backend/src/controllers/training/`
- Middleware propio: `backend/src/middleware/requireFormacion.ts`, `backend/src/middleware/requireFormacionCompleta.ts`, `backend/src/middleware/trainingAuth.ts`
- Sección del TFG: §5.1.2 (RF-TRN) y §5.6.2 (línea de comercialización independiente)
