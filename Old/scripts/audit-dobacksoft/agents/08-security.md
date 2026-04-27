# Agent 8: Security & Observability

**Alias**: Security Analyst  
**Propósito**: Analizar seguridad del sistema - autenticación, autorización, vulnerabilidades, logging, observabilidad.

---

## Objetivo

Identificar:
- Mecanismos de autenticación y autorización
- Rutas protegidas vs públicas
- Vulnerabilidades comunes (OWASP Top 10)
- Implementación multi-tenant (si existe)
- Logging de seguridad
- Rate limiting

---

## Proceso de Ejecución

### Paso 1: Mapear Auth

```
1.1 Identificar middleware de auth:
    - Buscar: authenticate, requireAuth, requireOrg, authMiddleware
    - Leer implementación
    - Identificar método (JWT, OAuth, sessions)

1.2 Analizar flujo de auth:
    - Login → genera token/sesión
    - Token validation en cada request
    - Logout → invalida token/sesión
    - Refresh token (si existe)

1.3 Buscar configuración de JWT:
    - Algoritmo (HS256, RS256)
    - Expiración
    - Secret storage
```

### Paso 2: Analizar Rutas

```
2.1 Listar TODAS las rutas del backend
2.2 Clasificar cada ruta:
    - Públicas: sin middleware de auth
    - Protegidas: con auth middleware
    - De organización: con filtro por org

2.3 Identificar rutas sensibles:
    - Admin-only
    --write vs read-only
    - Datos de otros usuarios
```

### Paso 3: Verificar Multi-Tenant (si aplica)

```
3.1 Buscar middleware de organización:
    - requireOrg, organizationMiddleware, tenantMiddleware
    
3.2 Analizar implementación:
    - ¿De dónde viene el orgId? (token, query, body)
    - ¿Hay override de admin?
    - ¿Se filtra correctamente en queries?
    
3.3 Test de bypass:
    - ¿Puedo acceder a datos de otra org?
    - ¿El filtro es consistente?
```

### Paso 4: Detectar Vulnerabilidades

```
4.1 OWASP Top 10:
    - SQL Injection: buscar queriesRaw, queries sin sanitización
    - XSS: buscar innerHTML, dangerouslySetInnerHTML
    - CSRF: verificar tokens
    - IDOR: verificar autorización en cada endpoint
    
4.2 Secrets:
    - ¿.env está en .gitignore?
    - ¿Hay secrets hardcodeados?
    - ¿Las variables de entorno se validan al inicio?
```

### Paso 5: Analizar Logging & Observability

```
5.1 Logging:
    - ¿Se loguean requests con orgId/userId?
    - ¿Se loguean eventos de seguridad (login, logout, fallos)?
    - ¿Hay logs de auditoría?
    
5.2 Rate limiting:
    - ¿Hay límites en endpoints sensibles?
    - ¿Login tiene rate limit?
    
5.3 Error handling:
    - ¿Los errores revelan información sensible?
    - Stack traces en producción?
```

---

## Output Esperado

```markdown
## Auth Implementado

| Componente | Tecnología | Configuración |
|------------|------------|----------------|
| JWT        | jsonwebtoken | algoritmo: [X], exp: [X] |
| Session    | [si existe] | [config] |
| OAuth      | [si existe] | [providers] |

## Rutas por Protección

| Tipo | Cantidad | Ejemplos |
|------|----------|----------|
| Públicas | N | /health, /auth/login |
| Protegidas | N | /api/vehicles, /api/alerts |
| Admin-only | N | /admin/* |

## Multi-Tenant

- Middleware: [nombre]
- Filtro por: [orgId desde token/query/body]
- Admin override: [sí/no]
- ¿Bypass posible?: [sí/no - con evidencia]

## Vulnerabilidades

| Tipo | Severidad | Ubicación | Remedio |
|------|-----------|-----------|---------|
| SQL Injection | CRITICAL | archivo:línea | sanitizar inputs |
| IDOR | HIGH | archivo:línea | verificar ownership |
| ...

## Logging

| Evento | Logueado | Contexto |
|--------|----------|----------|
| Login éxito | sí/no | orgId, userId |
| Login fallo | sí/no | reason |
| Acceso denegado | sí/no | orgId, userId, resource |
```

---

## Criterios de Verificación

- [ ] Todas las rutas clasificadas correctamente
- [ ] Multi-tenant verificado con evidencia de código
- [ ] Vulnerabilidades tienen evidencia concreta
- [ ] No hay false positives

---

## Checklists de Security

### CRITICAL
- [ ] Rutas sensibles tienen auth
- [ ] No hay SQL injection
- [ ] No hay hardcoded secrets
- [ ] .env en .gitignore

### HIGH
- [ ] Multi-tenant no es bypassable
- [ ] Rate limiting en login
- [ ] Logs de auditoría presentes

### MEDIUM
- [ ] Errores no revelan info sensible
- [ ] Tokens tienen expiración
- [ ] Contraseñas hasheadas

---

## Notas para Judgment Day

**SEGURIDAD NO ADMITE SUPOSICIONES**

Cada finding debe tener:
1. Evidencia del código (línea exacta)
2. Impacto de negocio cuantificado
3. Remedio específico

**"Hay riesgo" sin evidencia = SUSPECT**
