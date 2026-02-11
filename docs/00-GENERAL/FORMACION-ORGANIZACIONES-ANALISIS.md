# Análisis: Módulo de Formación - Organizaciones Específicas

**Fecha:** 2026-02-10  
**Objetivo:** Definir el modelo para que solo algunas organizaciones tengan formación/ascensos (recorridos analizados para bomberos en proceso de ascenso).

---

## Contexto de negocio

- **Evolución futura:** Los bomberos que quieran ascender harán recorridos que se analizarán.
- **Restricción clave:** No todas las organizaciones tendrán conductores asignados a formación. Solo **algunas organizaciones** serán específicas para ello.
- **Implicación:** Necesitamos distinguir entre:
  - **Organización operativa:** flota, vehículos, sesiones… pero sin formación/ascensos.
  - **Organización de formación:** además de operativa, tiene estudiantes, instructores, evaluaciones y recorridos para ascenso.

---

## Estado actual del sistema

### Modelos de formación en BD

| Modelo | Relación con org | Descripción |
|--------|------------------|-------------|
| `students` | `organization_id` obligatorio | Estudiantes vinculados a una organización |
| `evaluations` | vía `session_id` → Session → org | Evaluaciones de sesiones |
| `case_studies` | `organization_id` obligatorio | Casos de estudio por organización (desde migración 20260210160000) |
| `student_exercises` | vía `case_study_id` → case_studies | Ejercicios de estudiantes |

### Cómo se usa hoy

- **Rutas de formación:** `/formacion/visor`, `/formacion/casos`, `/formacion/evaluacion`, `/formacion/estudiantes`, `/formacion/comparador`
- **Backend:** `formacion.routes.ts` agrupa case-studies, evaluations, students, student-exercises
- **Auth:** `authenticate` + `requireOrg` — toda la formación se filtra por `req.orgId`
- **Sin marcado de org:** Hoy no existe ningún flag que distinga si una organización es de formación o no.

### Problema

- Si una organización **no** es de formación, no debería:
  - Mostrar el menú de Formación (o mostrarlo vacío).
  - Permitir crear estudiantes ni evaluaciones.
  - Tratar sus sesiones como recorridos de ascenso.
- Actualmente:
  - El menú de Formación se muestra a todas las organizaciones.
  - No hay forma de saber si una org tiene formación habilitada.

---

## Opciones de diseño

### Opción A: Flag en `Organization`

Añadir un campo booleano directo en el modelo:

```prisma
model Organization {
  // ... campos existentes
  formacionHabilitada Boolean @default(false)
}
```

**Ventajas:**

- Simple y directo.
- Consultas rápidas (`WHERE formacionHabilitada = true`).
- Fácil de mantener.

**Desventajas:**

- Añade un campo más a `Organization`.
- Podría crecer si en el futuro hubiera más “tipos” de org.

---

### Opción B: Flag en `OrganizationConfig`

`OrganizationConfig` ya existe y centraliza configuraciones por organización:

```prisma
model OrganizationConfig {
  // ... campos existentes
  formacionHabilitada Boolean @default(false)
}
```

**Ventajas:**

- Mantiene `Organization` más limpio.
- La configuración de formación queda junto a reportes, umbrales, etc.
- Menos impacto en el modelo principal.

**Desventajas:**

- No todas las organizaciones tienen `OrganizationConfig` (relación 1:1 opcional).
- Hay que asegurar que se cree config al crear org o manejar orgs sin config.

---

### Opción C: Tipo de organización (`OrganizationType`)

Introducir un enum de tipo:

```prisma
enum OrganizationType {
  OPERATIVA
  FORMACION
  MIXTA  // operativa + formación
}

model Organization {
  type OrganizationType @default(OPERATIVA)
}
```

**Ventajas:**

- Extensible si aparecen más tipos en el futuro.
- Modelo conceptual más rico.

**Desventajas:**

- Más complejo para un caso “sí/no” actual.
- Requiere migración de datos y posible refactor de lógica.

---

## Recomendación: Opción A o B

Para “solo algunas organizaciones tienen formación”, la opción más práctica es:

- **Opción A** si se quiere una implementación rápida y sin depender de `OrganizationConfig`.
- **Opción B** si se prefiere concentrar toda la configuración en `OrganizationConfig` y mantener `Organization` limpio.

En ambos casos el patrón es el mismo: un booleano que indica si la organización tiene formación habilitada.

---

## Implementación recomendada (Opción A)

### 1. Schema

```prisma
model Organization {
  // ... campos existentes
  formacionHabilitada Boolean @default(false)
}
```

### 2. Migración

```sql
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "formacionHabilitada" BOOLEAN NOT NULL DEFAULT false;
```

### 3. Uso en backend

- Endpoints de formación: comprobar `formacionHabilitada` antes de permitir operaciones.
- Si la org no tiene formación habilitada: devolver 403 o lista vacía según caso.

### 4. Uso en frontend

- **Menú:** Mostrar el ítem “Formación” solo si `organization.formacionHabilitada === true`.
- **Rutas:** Si el usuario entra por URL a `/formacion` con una org sin formación, mostrar mensaje tipo “Formación no disponible para esta organización”.

### 5. API para obtener la org

- El frontend necesita saber si la org actual tiene formación:
  - Añadir `formacionHabilitada` al payload de login o al endpoint de “org actual”.
  - O un endpoint tipo `GET /api/organizations/:id` que devuelva ese flag.

---

## Flujo futuro (ascensos)

1. **Org de formación:** La organización tiene `formacionHabilitada = true`.
2. **Estudiantes:** Se crean en esa org (ya soportado).
3. **Recorridos:** Las sesiones de Vehículos de esa org se pueden usar como recorridos de ascenso.
4. **Evaluaciones:** El instructor evalúa recorridos y asocia evaluaciones a sesiones.
5. **Casos de estudio:** Se crean a partir de sesiones de formación de esa org.

No haría falta marcar sesiones individuales como “de formación” si la org ya está marcada; se puede inferir por contexto. Si en el futuro se necesitara mezclar sesiones operativas y de formación en la misma org, se podría añadir un flag en `Session` más adelante.

---

## Checklist de implementación

- [ ] Añadir `formacionHabilitada` a `Organization` (o `OrganizationConfig`)
- [ ] Crear migración
- [ ] Exponer el flag en API (login, org actual, etc.)
- [ ] Backend: validar formación en rutas de formación
- [ ] Frontend: mostrar menú Formación solo si `formacionHabilitada`
- [ ] Frontend: mensaje cuando se accede a `/formacion` sin formación
- [ ] Seed: marcar al menos una org de prueba con `formacionHabilitada: true`

---

## Referencias

- `docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md`
- `backend/src/routes/modules/formacion.routes.ts`
- `prisma/schema.prisma` (Organization, students, evaluations, case_studies)
- `AGENTS.md` — menú oficial V3 (Formación como módulo fijo)
