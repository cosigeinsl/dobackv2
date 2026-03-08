# Modo Astillero Auditable

## Tesis

`Modo Astillero Auditable` es la forma de construir `Artificial World` por fases cortas, consolidadas y verificables.

No parte de promesas grandes para luego intentar justificarlas. Parte de una base real, la consolida, la audita, la documenta y solo entonces abre la siguiente superficie.

---

## Principios del modo

- Consolidar antes de expandir.
- Separar realidad actual, comparador visible y vision futura.
- No abrir nuevas capas sin una fuente real o una referencia trazable.
- Cada salto debe dejar evidencia, verificacion y lenguaje defendible.
- Cada fase debe poder leerse como producto, no solo como experimento tecnico.

---

## Que incluye ya este modo

### Base consolidada

- Workspace funcional en `apps/artificial-world/`
- `World Reveal` como MVP navegable
- Snapshot local del repo con fuentes reales
- Evidencia forense con fragmentos y razon de relevancia

### Comparacion real

- Comparacion entre superficies internas del sistema
- Comparacion contra un perfil de referencia controlado
- Comparacion contra repos publicos reales fijados en snapshot
- Soporte para multiples referencias seleccionables en la UI

### Memoria inicial

- Historial local en navegador mediante `localStorage`
- Registro de sesiones comparativas recientes
- Restauracion de contexto por referencia y nodo

---

## Estado auditado de la fase

### Lo que esta implementado

- App construida y operativa
- Build correcto
- Lint correcto
- Documentacion base alineada con SSOT
- Comparador visual ya util para DobackSoft como primer mundo

### Lo que no esta implementado aun

- Memoria persistente fuera del navegador
- Linea temporal entre snapshots de distintas ejecuciones reales del sistema
- Ingestion generica de nuevos repos sin tocar codigo
- Despliegue privado controlado
- Coordinacion real de agentes en tiempo real

---

## Verificacion de esta fase

Verificacion ejecutada en `apps/artificial-world/`:

```powershell
npm run build
npm run lint
```

Resultado esperado en esta fase:

- `build` OK
- `lint` OK
- snapshot regenerado correctamente

---

## Por que este modo importa

Este modo evita dos errores:

1. convertir `Artificial World` en una demo vistosa pero sin acumulacion real;
2. convertirlo en una arquitectura enorme sin puerta visible ni relato entendible.

`Modo Astillero Auditable` obliga a avanzar dejando siempre tres cosas:

- producto visible,
- traza verificable,
- lenguaje honesto.

---

## Siguiente fase natural

Tras esta fase, el siguiente salto correcto es:

- persistencia acumulativa mas alla del navegador;
- comparacion entre snapshots historicos;
- entrada de nuevos repos de forma mas general;
- entrega final en entorno privado cuando la base de memoria sea suficiente.
