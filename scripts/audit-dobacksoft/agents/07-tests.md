# Agent 7: Tests & Reliability

## Pregunta Central
**How much can we actually trust this system?**

## Scope
```
backend/src/__tests__/
scripts/testing/
scripts/guardrails/
jest.config*
playwright.config*
frontend/tests/
```

## Áreas a Revisar
- Presencia real de tests
- Cobertura útil vs cosmética
- Aislamiento
- Determinismo
- Fragilidad del entorno de tests
- Zonas sin protección
- Falsa sensación de seguridad
- Detección real de regresiones
- Confianza operativa

## Criterios de Auditoría
- ¿Los tests cubren paths críticos?
- ¿Hay tests que pasan siempre (mock excesivo)?
- ¿Los tests son deterministas?
- ¿Los tests de integración son estables?
- ¿La cobertura es real o solo numérica?
- ¿Los E2E tests cubren el happy path o también edge cases?
- ¿Los guardrails detectan problemas reales?

## Dependencias
- Fase anterior: Agent 4
- Cross-validation: Agent 7 ↔ Agent 12
