# Prompt para migrar console.log → logger (Cursor/IA)

**Usar en el proyecto DobackSoft.** Copiar y pegar en el chat de Cursor cuando trabajes en un archivo con `console.log`.

---

## Prompt

```
Migra todos los console.log de este archivo al logger del proyecto.

Reglas:
1. Importar: import { logger } from '@/utils/logger' (o la ruta correcta del logger en frontend)
2. Sustituir:
   - console.log(msg) → logger.info(msg)
   - console.log(msg, data) → logger.info(msg, data)
   - console.warn(msg) → logger.warn(msg)
   - console.error(msg) → logger.error(msg)
   - console.debug(msg) → logger.debug(msg)
3. Si el mensaje es de depuración temporal, usar logger.debug
4. Si el mensaje es informativo (flujo normal), usar logger.info
5. No dejar ningún console.log, console.warn, console.error ni console.debug
6. Mantener el mismo mensaje y datos; solo cambiar el método
7. Un archivo por cambio; no tocar otros archivos
```

---

## Por qué logger en lugar de console.log

| Aspecto | console.log | logger |
|---------|--------------|--------|
| **Producción** | Siempre imprime; no se puede desactivar | Niveles (DEBUG, INFO, WARN, ERROR); en prod se puede silenciar DEBUG/INFO |
| **Seguridad** | Datos sensibles pueden filtrarse a la consola del navegador | Se puede filtrar o no enviar en prod |
| **Consistencia** | Formato libre; cada dev hace lo suyo | Formato uniforme `[LEVEL] mensaje` |
| **Mantenimiento** | Difícil encontrar logs en código grande | Búsqueda por `logger.` |
| **Reglas del proyecto** | AGENTS.md lo prohíbe | AGENTS.md lo exige |
| **ESLint** | `no-console` lo bloquea | No afectado |

El logger de DobackSoft (`frontend/src/utils/logger.ts`) ya existe y en desarrollo muestra todo; en producción solo WARN y ERROR. Así evitas ruido en consola del usuario y cumples las reglas del proyecto.
