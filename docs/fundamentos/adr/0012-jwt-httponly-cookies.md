# ADR-0012: JWT en cookies HttpOnly (no localStorage)

**Estado:** Aceptado (supersede a la decisión original de localStorage tras la auditoría v11)
**Fecha:** 2026-04-16 (registro retroactivo)
**Autor:** Antonio Hermoso González

## Contexto

El almacenamiento inicial de tokens JWT en el sistema se resolvió mediante `localStorage` del navegador. Este enfoque es sencillo de implementar y trivial de leer desde JavaScript.

Las auditorías v9-v10 identificaron esta decisión como superficie de exposición ante ataques XSS (Cross-Site Scripting): cualquier script ejecutado en el contexto del navegador —incluidos scripts de terceros confiables que hayan sido comprometidos— puede leer el contenido de `localStorage` y exfiltrar el JWT.

Dado que el JWT permite autenticar peticiones durante toda su vida útil, una exfiltración exitosa equivale a un secuestro de sesión completo.

## Decisión

Migrar el almacenamiento de los JWT principal y de refresco desde `localStorage` a **cookies HttpOnly**, con atributos:

- `HttpOnly` — la cookie no es accesible desde JavaScript
- `Secure` — solo se transmite sobre HTTPS
- `SameSite=Strict` (o `Lax` donde sea necesario por compatibilidad) — mitiga CSRF
- `Path=/` — aplicable a todo el dominio
- Expiración acotada coincidente con la vida útil del token

El frontend deja de manipular tokens explícitamente: el navegador adjunta automáticamente las cookies a cada petición al dominio del backend. La protección CSRF se complementa con el middleware `csrf-csrf` ya presente en el backend (ver ADR sobre medidas estándar de seguridad HTTP).

Esta decisión **supersede** la arquitectura original de localStorage, cerrando el hallazgo correspondiente identificado en la auditoría v11.

## Alternativas consideradas

- **Mantener localStorage con medidas paliativas** (CSP estricta, sanitización exhaustiva): Mitiga el riesgo pero no lo elimina. Si un XSS atraviesa la CSP, el token es accesible.
- **sessionStorage**: Mismo problema que localStorage ante XSS; vida más corta pero no cambia el modelo de amenaza.
- **JWT solo en memoria (estado de React)**: Pros: token nunca persistido, se pierde con cada refresco de página. Contras: mala experiencia de usuario (re-login tras cada refresh); complejo con SSR.
- **OAuth con token de intercambio corto**: Complejidad desproporcionada para el escenario actual.
- **Sesiones de servidor tradicionales (cookies de sesión + almacén en backend)**: Pros: máximo control. Contras: introduce estado en backend que contradice el diseño actual stateless; requeriría añadir gestión de sesiones a Redis; cambio más invasivo.

## Consecuencias

### Positivas

- **Protección efectiva contra XSS**: un script malicioso ya no puede leer el JWT
- **Transparencia para el frontend**: el código deja de manipular tokens explícitamente
- **Sin cambios en el flujo de renovación**: el refresh token vive también en cookie HttpOnly y se procesa en el endpoint de refresh del backend

### Negativas

- **Requiere CSRF robusto**: las cookies se envían automáticamente en cada petición al dominio, por lo que una petición maliciosa desde otro origen las incluiría. Mitigación: middleware CSRF ya presente
- **Complica el desarrollo cross-origin**: requiere configurar CORS con `credentials: true` y dominios exactos
- **Dificulta el debugging**: no se puede leer el token desde DevTools → Application para inspección manual
- **Migración requiere coordinación backend-frontend**: no se puede cambiar unilateralmente una capa

### Seguimiento

- Auditar trimestralmente que no se ha reintroducido almacenamiento de tokens en localStorage/sessionStorage
- Monitorizar logs de CSRF rejection: picos anormales podrían indicar ataques en curso o configuración incorrecta
- Revisar periódicamente las cabeceras `SameSite` aplicadas conforme evoluciona la especificación y el soporte de navegadores

## Referencias

- Hallazgo original: auditoría v10 `docs/CALIDAD/AUDIT-v10-FULL/01-FINDINGS.md`
- Cierre: auditoría v11 `docs/CALIDAD/AUDIT-v11-FULL/04-DELTA-REPORT.md`
- Decisión comentada en: TFG §5.5.6 caso 1 (Seguridad) y §6.4 caso 1
