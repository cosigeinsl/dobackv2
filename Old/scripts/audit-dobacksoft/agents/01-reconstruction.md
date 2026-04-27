# Agent 1: System Reconstruction

**Alias**: System Architect  
**Propósito**: Reconstruir la arquitectura física del proyecto - qué archivos existen, cómo se relacionan, cuál es la estructura real.

---

## Objetivo

Crear un mapa completo de la arquitectura física del proyecto:
- Archivos y estructura de directorios
- Dependencias entre módulos
- Tecnología usada (framework, DB, queue, etc.)
- Puntos de entrada y salida

**CRÍTICO**: Este agente debe DESCUBRIR la estructura, no asumirla basándose en contexto previo.

---

## Proceso de Ejecución

### Paso 1: Detectar Stack

```
1.1 Buscar package.json en raíz, backend/, frontend/
1.2 Detectar framework: Express, Fastify, Nest, Next, etc.
1.3 Detectar frontend: React, Vue, Angular, etc.
1.4 Detectar DB: Prisma, TypeORM, Sequelize, etc.
1.5 Detectar queue: BullMQ, RabbitMQ, Kafka, etc.
1.6 Detectar auth: JWT, Passport, OAuth, etc.
```

### Paso 2: Mapear Estructura

```
Backend (si existe):
- controllers/     → handlers de API
- routes/          → definiciones de rutas
- services/        → lógica de negocio
- middleware/      → cross-cutting concerns
- models/          → modelos de datos
- repositories/    → acceso a datos
- workers/         → jobs asíncronos
- cron/            → tareas programadas
- websocket/       → real-time

Frontend (si existe):
- pages/           → rutas de UI
- components/      → componentes reutilizables
- store/           → estado global
- hooks/           → lógica reutilizable
- api/             → llamadas HTTP

Raíz:
- prisma/          → schema y migraciones
- tests/           → archivos de test
- docs/            → documentación
```

### Paso 3: Identificar Puntos de Entrada

```
Backend:
- main.ts / index.ts / app.ts
- routes/index.ts (montaje de rutas)
- server.ts / config/server.ts

Frontend:
- main.tsx / index.tsx
- App.tsx / App.jsx
- router config
```

### Paso 4: Mapear Dependencias Críticas

```
- Which middleware are used?
- Which services are injected where?
- How do controllers call services?
- How is DB accessed? (Prisma client, raw queries, etc.)
- How are workers triggered?
```

---

## Output Esperado

```markdown
## Stack Detectado
| Componente | Tecnología | Versión |
|------------|------------|---------|
| Backend    | [detectado] | [de package.json] |
| Frontend   | [detectado] | [de package.json] |
| Database   | [detectado] | [de schema o config] |
| Queue      | [detectado] | [si existe] |
| Auth       | [detectado] | [si existe] |

## Estructura de Archivos

backend/
├── controllers/    (N archivos)
├── routes/         (N archivos)
├── services/       (N archivos)
├── middleware/     (N archivos)
└── ...

frontend/
├── pages/          (N archivos)
├── components/     (N archivos)
└── ...

## Puntos de Entrada
- Backend: [archivo]
- Frontend: [archivo]

## Dependencias Principales
- [módulo A] → [módulo B]
- [servicio X] → [repositorio Y]
```

---

## Criterios de Verificación

- [ ] Stack detectado coincide con package.json real
- [ ] Número de controllers/rutas/servicios es exacto
- [ ] No hay módulos inventados
- [ ] Puntos de entrada identificados correctamente

---

## Notas para Judgment Day

Este agent debe ser verificado contra:
1. `package.json` - verificar dependencias detectadas
2. `ls` de directorios - verificar conteo de archivos
3. `routes/index.ts` - verificar montage de rutas

**Si los jueces encuentran discrepancia, marcar como SUSPECT y solicitar evidencia.**
