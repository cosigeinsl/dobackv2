---
name: audit-dobacksoft-stub
description: >
  STUB — La versión canónica de esta skill está en ~/.claude/skills/audit-dobacksoft/
  Esta copia existe solo como referencia. NO usar esta versión.
---

## IMPORTANTE

**La versión canónica de `audit-dobacksoft` está en:**

```
~/.claude/skills/audit-dobacksoft/SKILL.md
```

**Versión actual:** v11.0-INTEGRAL (16 agentes, 4 capas, 9 bloques, 4 ejes de clasificación)

### Qué hay en la canónica

- **16 agentes**: A0 + T1-T12 + S1-S3
- **4 capas técnicas + 1 estratégica**:
  - Capa 1 Código: T1-T8, T12
  - Capa 2 Integración: T9
  - Capa 3 Datos: T10
  - Capa 4 Producto: T11
  - Estratégica: S1, S2, S3
- **9 bloques auditables** (B1-B9)
- **Executive Closure** con 9 secciones obligatorias (semáforo, fortalezas, riesgos, preguntas abiertas, 30/90 días, etc.)

### Scripts operativos

Los scripts en `.claude/skills/audit-dobacksoft/scripts/` siguen siendo válidos como herramientas operativas standalone.

### Cómo ejecutar la auditoría

```
/audit-dobacksoft discovery   # Primera vez
/audit-dobacksoft full        # Con baseline previa
/audit-dobacksoft quick       # Estado rápido
/audit-dobacksoft product     # Solo T9+T10+T11 (nuevo v11.0)
/audit-dobacksoft verify      # Verificar cierre post-remediation
```

O en lenguaje natural:
- "auditoría forense modo extremo"
- "auditar proyecto"
- "revisame el proyecto"
- "funciona todo"
