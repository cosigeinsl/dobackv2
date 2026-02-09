# Manejo de errores en rutas (Backend)

Patrón alineado con **error-handling-patterns**: fall fast, no tragar errores, respuestas consistentes.

## Infraestructura existente

- **`utils/errors.ts`**: `AppError`, `ValidationError`, `NotFoundError`, `AuthenticationError`, etc. (con `statusCode`).
- **`utils/apiResponse.ts`**: `sendError`, `sendValidationError`, `sendNotFoundError`, `sendForbiddenError`, `sendUnauthorizedError`.
- **`app.ts`**: Manejador global que usa `sendError`, respeta `err.statusCode` y `err.code`, y no expone detalles internos en producción.

## Reglas para rutas

1. **Validación temprana (fail fast)**  
   Comprobar `organizationId`, parámetros obligatorios y formatos antes de lógica de negocio. Responder con `sendValidationError(res, 'mensaje')` o `res.status(400).json(...)` si usas formato estándar.

2. **Respuestas de error consistentes**  
   Preferir helpers de `apiResponse`:
   - `sendValidationError(res, 'mensaje')` → 400
   - `sendNotFoundError(res, 'Recurso')` → 404
   - `sendError(res, mensaje, statusCode, code)` → genérico

3. **Errores conocidos: lanzar o hacer next(err)**  
   Si usas `AppError`/`ApiError`, el manejador global leerá `statusCode` y `code` y formateará con `sendError`. En handlers async puedes:
   - `throw new ValidationError('...')` o `throw new NotFoundError('...')` y usar un wrapper que pase a `next(err)`, o
   - En `catch`, hacer `next(err)` para que lo trate el manejador global.

4. **No tragar errores**  
   Evitar `catch (_) {}`. En limpieza (p. ej. borrar temporal) al menos `logger.warn`/`logger.debug` con contexto.

5. **Logging**  
   Usar `logger` (nunca `console.log`). En catch de errores inesperados: `logger.error('Contexto', { error: err.message, ... })`.

6. **Producción**  
   No exponer `stack` ni objetos de error crudos al cliente. El manejador global ya devuelve mensaje genérico en producción para 5xx.

## Wrappers opcionales

- **`utils/asyncHandler.ts`**: Envuelve handlers async, captura errores y llama a `next(err)` o responde con `ApiError.toJSON()`.
- **`utils/apiResponse.wrapResponse`**: Envuelve handlers que devuelven datos y normaliza éxito; en catch usa `sendError` con `error.statusCode`/`error.code`.

## Resumen

- Validar pronto → `sendValidationError` / 400.
- Recurso no encontrado → `sendNotFoundError` o `throw new NotFoundError(...)`.
- Error inesperado → log + `next(err)` o `sendError(res, err.message, 500)` si ya tienes la respuesta en mano.
- Nunca `catch` vacío; en limpieza, al menos log.
