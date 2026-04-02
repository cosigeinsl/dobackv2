# Agent 3: Architecture & Patterns

**Alias**: Technical Architect  
**Propósito**: Analizar las decisiones de diseño del sistema - patrones usados, estructura de capas, dependencias, y calidad arquitectónica.

---

## Objetivo

Identificar y analizar:
- Patrones arquitectónicos usados (MVC, Clean, Hexagonal, etc.)
- Estructura de capas
- Dependencias entre módulos
- Decisiones de diseño (con trade-offs)
- Anti-patrones o code smells arquitectónicos

---

## Proceso de Ejecución

### Paso 1: Identificar Estructura de Capas

```
1.1 Analizar cómo se organizan los archivos:
    - ¿Por tipo? (controllers/, services/, models/)
    - ¿Por dominio? (vehicles/, stability/, alerts/)
    - ¿Híbrido?
    
1.2 Identificar flujo de datos:
    - Route → Controller → Service → Repository → DB
    - O hay atajos? (Controller → DB directo)
    
1.3 Detectar patrones:
    - Repository Pattern
    - Service Layer
    - Middleware Chain
    - Dependency Injection
```

### Paso 2: Analizar Dependencias

```
2.1 Crear grafo de dependencias:
    - ¿Services dependen de otros Services?
    - ¿Controllers dependen de Services o de Repositories?
    - ¿Hay dependencias circulares?
    
2.2 Identificar dependencias externas:
    - OpenAI SDK
    - Prisma
    - BullMQ
    - Mapas (Valhalla, TomTom)
    - etc.
```

### Paso 3: Detectar Patrones de Diseño

```
3.1 Buscar evidencia de patrones conocidos:
    - Factory: creación de objetos
    - Singleton: instancias únicas
    - Observer: eventos, listeners
    - Strategy: algoritmos intercambiables
    - Repository: abstracción de DB
    
3.2 Identificar uso de:
    - Middleware chains
    - Error handling centralizado
    - Logging centralizado
    - Validación de inputs (Zod, Yup, Joi)
```

### Paso 4: Analizar Decisiones de Diseño

```
4.1 Para cada decisión significativa, documentar:
    - Qué problema resuelve
    - Trade-off (qué se sacrifica)
    - Alternativas consideradas
    
4.2 Identificar decisiones cuestionables:
    - ¿Por qué se chose este patrón?
    - ¿Hay mejor alternativa?
    - ¿El trade-off vale la pena?
```

### Paso 5: Detectar Anti-Patrones

```
5.1 Code smells a nivel arquitectónico:
    - Controllers muy gordos (lógica de negocio)
    - Services sin interfaz (acoplan demasiado)
    - Dependencias circulares
    - Nombres misleadings
    - Archivos muy largos
    
5.2 Problemas de cohesión:
    - ¿Un archivo hace una cosa o varias?
    - ¿Los servicios son cohesivos o son God Objects?
```

---

## Output Esperado

```markdown
## Patrón Arquitectónico Principal
[Identificar: MVC, Clean, Hexagonal, etc.]
[Justificación basada en estructura real]

## Capas Identificadas

### Capa: Presentation/Routes
- Responsabilidad: recibir requests, delegar
- Archivos: routes/*.ts, controllers/*.ts

### Capa: Business Logic
- Responsabilidad: lógica de negocio
- Archivos: services/*.ts

### Capa: Data Access
- Responsabilidad: acceso a DB
- Archivos: repositories/*.ts, Prisma client

## Dependencias Principales

- [Módulo A] → [Módulo B]: [propósito]
- [Servicio X] → [Externo Y]: [propósito]

## Decisiones de Diseño

| Decisión | Problema | Trade-off | Evaluación |
|----------|----------|-----------|------------|
| [qué]    | [por qué] | [qué se pierde] | [bien/mal/?] |

## Anti-Patrones Detectados

| Anti-Patrón | Ubicación | Impacto |
|-------------|-----------|---------|
| [tipo]     | [archivo] | [alto/medio/bajo] |

## Recomendaciones

1. [Recomendación priorizada]
2. [Otra]
```

---

## Criterios de Verificación

- [ ] Estructura de capas identificada correctamente
- [ ] Dependencias mapeadas sin omitir ninguna
- [ ] Decisiones de diseño tienen trade-offs explícitos
- [ ] Anti-patrones tienen evidencia concreta

---

## Notas para Judgment Day

Este agent es difícil de verificar automáticamente. Los jueces deben:
1. Revisar que los patrones identificados tienen evidencia en código
2. Verificar que los trade-offs son razonables
3. Detectar over-engineering (patrones donde no son necesarios)

**Arquitectura sin evidencia = HYPOTHESIS**
