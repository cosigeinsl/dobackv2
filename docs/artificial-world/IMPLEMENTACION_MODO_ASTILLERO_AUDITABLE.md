# Implementación - Modo Astillero Auditable

## Resumen ejecutivo

Esta fase consolida `Artificial World` como un comparador auditable inicial sobre `DobackSoft`.

El sistema ya no se limita a presentar vision y documentos. Ahora expone una app funcional, una capa de snapshot local, evidencia forense, comparacion interna entre superficies, comparacion contra perfiles de referencia, comparacion contra repositorios publicos reales y una memoria persistente local inicial.

---

## Alcance implementado

### 1. Base del producto

- App separada en `apps/artificial-world/`
- `World Reveal` como experiencia principal
- Snapshot local generado desde fuentes reales del repo

### 2. Capa comparativa

- Comparacion entre superficies internas (`backend`, `frontend`, `root`, `artificial-world`)
- Comparacion contra `Auditable Product Spine v1`
- Comparacion contra referencias publicas reales fijadas en snapshot
- Soporte para multiples referencias seleccionables

### 3. Capa forense

- Evidencia conectada por nodo
- Fragmentos forenses orientados por contexto
- Razon de relevancia por fragmento

### 4. Memoria inicial

- Persistencia en navegador mediante `localStorage`
- Historial de sesiones comparativas
- Restauracion de referencia y nodo desde la linea temporal

---

## Artefactos principales

### Código

- `apps/artificial-world/src/App.tsx`
- `apps/artificial-world/src/App.css`
- `apps/artificial-world/scripts/generate-dobacksoft-snapshot.mjs`
- `apps/artificial-world/src/lib/connectorDobacksoft.ts`
- `apps/artificial-world/src/lib/worldReveal.ts`
- `apps/artificial-world/src/lib/persistentMemory.ts`

### Referencias

- `apps/artificial-world/reference-profile.auditable-product-spine-v1.json`
- `apps/artificial-world/reference-repo.okradze-vite-react.json`
- `apps/artificial-world/reference-repo.dcpesses-vite-react-ts-gh.json`

### Documentación

- `docs/00-GENERAL/ARTIFICIAL-WORLD-SSOT.md`
- `docs/artificial-world/README.md`
- `docs/artificial-world/MODO_ASTILLERO_AUDITABLE.md`
- `docs/CALIDAD/CORRECCIONES-AUDITORIA-2026-03-08.md`

---

## Auditoría de estado

### Lo que es defendible hoy

- `Artificial World` existe como MVP funcional inicial
- `World Reveal` ya opera como traductor visible y auditable
- El sistema ya compara contra referencias internas y externas reales
- Existe memoria persistente local inicial para continuidad de sesiones

### Lo que no debe venderse todavía

- Ingesta general de repos externos
- Memoria persistente de backend o multiusuario
- Coordinacion real de agentes en tiempo real
- Despliegue privado de prueba ya operativo

---

## Verificación técnica

Ejecutado en `apps/artificial-world/`:

```powershell
npm run build
npm run lint
```

Resultado de esta fase:

- `build`: OK
- `lint`: OK

---

## Limitaciones actuales

- La memoria es local al navegador, no compartida
- Las referencias publicas son snapshots fijados, no conectores vivos
- El comparador aun no analiza historico entre snapshots reales del sistema

---

## Siguiente fase recomendada

1. Persistencia acumulativa fuera del navegador
2. Historial entre snapshots
3. Ingestion mas general de nuevos repos
4. Cierre de entorno privado para evaluacion controlada
