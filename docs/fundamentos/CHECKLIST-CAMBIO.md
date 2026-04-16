# Checklist de cambio — obligatorio antes de aceptar un cambio significativo

> **Regla dura del proyecto.** Todo cambio que toque producto, arquitectura u operación debe responder las tres preguntas de esta sección **antes** de empezar a escribir código. Si alguna respuesta es "no lo sé", no se empieza — primero se resuelve.

**Ámbito:** pull requests que afectan a cualquiera de:
- `prisma/schema.prisma`
- `backend/src/middleware/` (especialmente `requireOrg`, `authenticate`)
- `backend/src/services/` (servicios que aparecen en `docs/fundamentos/_generated/dependencias.md` con ≥5 importadores)
- Contrato REST (nuevas rutas, cambios de path o método)
- `docker-compose.yml` o variables de entorno obligatorias
- Algoritmos de detección de estabilidad

No aplica a: cambios de estilo, rename local sin cambio semántico, typos, dependencias menores.

---

## Las tres preguntas

### 1. ¿Qué invariante del sistema toca este cambio?

Las invariantes críticas del sistema (ver `FUNDAMENTOS-PROYECTO.md` §2) son:

- **Aislamiento multi-tenant** — ningún usuario debe acceder a datos de otra organización
- **Secretos obligatorios** — el servicio no arranca sin `JWT_SECRET`, `JWT_REFRESH_SECRET`, `REDIS_PASSWORD`, credenciales PostgreSQL
- **Exposición de red** — servicios solo en loopback en producción
- **Backups** — `pg_dump` diario con retención y restauración ensayada

Si el cambio afecta una invariante: explicitarlo en el PR, añadir o reforzar la prueba que la protege, y pedir revisión específica. Si el cambio no afecta ninguna: decirlo explícitamente ("este cambio no toca invariantes críticas").

### 2. ¿Qué ADR o fundamento modifica o cuestiona?

Revisar el índice [`adr/README.md`](./adr/README.md) antes del cambio. Casos posibles:

- **El cambio es coherente con un ADR existente** → citarlo en el PR (ej: "sigue ADR-0002 multi-tenant por filtrado de orgId")
- **El cambio contradice un ADR existente** → escribir un **nuevo ADR que supersede al anterior** (usar [`adr/0000-template.md`](./adr/0000-template.md)) y marcar el antiguo
- **El cambio aborda una decisión arquitectónica nueva no registrada** → escribir un **nuevo ADR** antes de implementar
- **El cambio no toca decisiones arquitectónicas** → decirlo explícitamente

Los ADR son inmutables una vez aceptados. Si la decisión cambia, se crea uno nuevo.

### 3. ¿Qué parámetro, test o runbook queda afectado?

Revisar:

- **Parámetros:** ¿hay algún ítem en [`parametrizacion/ADMIN-PARAMETROS.md`](./parametrizacion/ADMIN-PARAMETROS.md) cuyo comportamiento cambie, deje de tener efecto, o pase a tenerlo?
- **Algoritmos:** ¿cambia algún umbral documentado en [`algoritmos/ESTABILIDAD-DETECCION.md`](./algoritmos/ESTABILIDAD-DETECCION.md)?
- **Tests:** ¿el cambio invalida algún golden test? ¿hace falta añadir test nuevo para proteger la nueva invariante que se introduce?
- **Runbooks:** ¿aparece un escenario de fallo nuevo que debe documentarse en [`runbooks/RECUPERACION-INCIDENTES.md`](./runbooks/RECUPERACION-INCIDENTES.md)?
- **Docs autogeneradas:** ¿el cambio obliga a regenerar `_generated/`?

Si algo queda afectado: actualizarlo **en el mismo PR**. No dejarlo para "después" — no hay "después".

---

## Template para usar en el PR

Copiar y pegar este bloque en la descripción del PR:

```markdown
## Respuesta al checklist de cambio (docs/fundamentos/CHECKLIST-CAMBIO.md)

### 1. Invariantes tocadas
- [ ] Aislamiento multi-tenant
- [ ] Secretos obligatorios
- [ ] Exposición de red
- [ ] Backups
- [ ] Ninguna

Explicación:

### 2. ADRs afectados
- ADR referenciado:
- ADR que se contradice:
- ADR nuevo a crear:
- No toca arquitectura

Explicación:

### 3. Docs afectadas
- [ ] `parametrizacion/ADMIN-PARAMETROS.md`
- [ ] `algoritmos/ESTABILIDAD-DETECCION.md`
- [ ] Tests (indicar cuáles)
- [ ] `runbooks/RECUPERACION-INCIDENTES.md`
- [ ] `_generated/` (requiere `bash docs/fundamentos/scripts/regenerate_all.sh`)
- [ ] Ninguna

Explicación:
```

---

## Criterio de aplicación

Este checklist **no es burocracia**. Es el mecanismo por el que el proyecto mantiene la consistencia entre código y documentación viva.

- Si el checklist retrasa un PR urgente en producción: registrarlo como deuda técnica y completarlo en las 48 h siguientes
- Si el checklist revela que hace falta un ADR nuevo: el ADR bloquea el PR hasta que esté escrito (no aceptado necesariamente, pero sí redactado)
- Si el checklist se vuelve un trámite vacío: fallamos nosotros, no el sistema. Revisar en la siguiente auditoría

---

## Referencia cruzada

- Política de la carpeta: [`README.md`](./README.md)
- Documento maestro: [`FUNDAMENTOS-PROYECTO.md`](./FUNDAMENTOS-PROYECTO.md)
- ADRs: [`adr/README.md`](./adr/README.md)
