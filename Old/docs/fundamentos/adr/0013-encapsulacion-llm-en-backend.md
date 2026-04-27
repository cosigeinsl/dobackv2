# ADR-0013: Cliente LLM encapsulado en backend

**Estado:** Aceptado
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El subsistema FleetMind delega la inferencia del asistente conversacional a un proveedor externo de modelos de lenguaje (actualmente OpenAI). Dos decisiones arquitectónicas son alternativas:

1. **Cliente LLM en el backend**: el frontend consulta una API interna del backend, y el backend se comunica con el proveedor externo
2. **Cliente LLM en el frontend**: el frontend se comunica directamente con el proveedor externo usando una clave API entregada al cliente

Cada una tiene implicaciones de seguridad y de aislamiento multi-tenant.

## Decisión

Encapsular **íntegramente** el cliente del proveedor LLM dentro del backend. El frontend consulta únicamente endpoints internos (`/api/ai/...`), y es el backend quien:

1. Recibe la consulta del usuario
2. Construye el contexto RAG **filtrado por `organizationId`** del usuario solicitante
3. Invoca al proveedor LLM externo usando credenciales que **solo viven en variables de entorno del backend**
4. Registra la interacción (coste, prompt, respuesta) para trazabilidad
5. Devuelve la respuesta al frontend

## Alternativas consideradas

- **Cliente LLM directamente en el frontend** (con la clave API del proveedor): Pros: simplicidad, menor carga en el backend. Contras: **las claves API acaban en el cliente, expuestas a cualquier usuario que inspeccione el bundle**; imposible garantizar aislamiento multi-tenant (el frontend podría, intencional o accidentalmente, enviar contexto de otras organizaciones); auditoría de uso muy difícil.
- **Proxy transparente** (backend reenvía la petición sin construir el contexto): Pros: menos lógica en backend. Contras: sigue requiriendo que el frontend construya el contexto, lo que reabre el problema del aislamiento.
- **Servicio de IA independiente** (microservicio dedicado): Pros: separación de responsabilidades. Contras: complejidad desproporcionada para el volumen actual; el backend principal tendría que actuar como proxy de todos modos.

## Consecuencias

### Positivas

- **Seguridad de credenciales**: las claves del proveedor LLM nunca abandonan el backend
- **Aislamiento multi-tenant garantizado por construcción**: el backend es quien filtra el contexto RAG por `organizationId` antes de la inferencia; el modelo **no puede ver datos de otras organizaciones** aunque el frontend los pida (imposibilidad estructural, no acuerdo de buena fe)
- **Gobernanza del uso**: toda interacción queda registrada (`AIUsageLog`) en el backend
- **Intercambiabilidad del proveedor**: cambiar de OpenAI a otro proveedor afecta solo al código del backend; el frontend no se entera
- **Coste controlado**: si el uso de un usuario o una organización se dispara, podemos aplicar rate-limiting específico en el backend antes de delegar al proveedor

### Negativas

- **Latencia añadida**: una petición al LLM pasa por backend → proveedor → backend → frontend en lugar de frontend → proveedor → frontend. Marginal en escenarios de chat (el coste de la inferencia domina)
- **Backend como punto de fallo**: si el backend cae, no hay acceso al asistente (contrapartida: si el backend cae tampoco hay acceso al resto del sistema)
- **Coste de construcción del contexto en backend**: requiere querys a la BD y al almacén vectorial; se paga una vez por interacción

### Seguimiento

- Auditar periódicamente que **ninguna clave de proveedor LLM aparece en el bundle del frontend** (test de seguridad)
- Monitorizar tasa de rechazo de peticiones por cross-tenant (un usuario pidiendo contexto de otra organización; si ocurre, indica bug o intento malicioso)
- Observar coste total del proveedor mes a mes; si crece desproporcionadamente, evaluar caché de respuestas o proveedor alternativo

## Referencias

- Cliente LLM: `backend/src/services/AIService.ts`, `backend/src/services/OpenAIResponsesService.ts`
- Orquestador RAG: `backend/src/services/AICacheService.ts` + servicios de FleetMind
- Secretos: variables de entorno del backend (nunca en el frontend)
- Tests específicos: `backend/src/__tests__/fleetmind/` (aislamiento multi-tenant verificado)
- Sección del TFG: §5.4.4 (integraciones externas) y §5.5.3 (validación del subsistema IA)
