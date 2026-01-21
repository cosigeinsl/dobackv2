# 📊 Visor Operativo para Formación

## ✅ Solución Implementada (SIN duplicar frontend)

He agregado **2 rutas nuevas** al frontend actual para el visor de formación:

### 🎯 Rutas Nuevas

| Ruta | Descripción | Acceso |
|------|-------------|--------|
| `/login-visor` | Login que redirige a `/visor` (no a `/dashboard`) | Público |
| `/visor` | Muestra solo el visor operativo (sin menú, sin otros módulos) | Protegido |

### 📁 Archivos Modificados/Creados

1. ✅ **`frontend/src/pages/VisorPage.tsx`** - NUEVO
   - Página que muestra solo el visor operativo
   - Header simple con botón de logout
   - Reutiliza `DebugDailyAnalysis` (el visor completo)

2. ✅ **`frontend/src/routes.tsx`** - MODIFICADO
   - Agregada ruta `/login-visor` → redirige a `/visor` si ya está autenticado
   - Agregada ruta `/visor` → muestra `VisorPage` (protegida)

### 🚀 Cómo Usar

#### Desarrollo Local

```powershell
# Iniciar sistema (backend + frontend)
.\iniciar.ps1
```

Esto abre: **http://localhost:5174**

Ahora tienes acceso a:
- **DobackSoft completo**: http://localhost:5174/login → /dashboard (todos los módulos)
- **Solo visor formación**: http://localhost:5174/login-visor → /visor (solo visor operativo)

#### Producción

```
# DobackSoft completo
https://doback.tudominio.com/login → /dashboard

# Solo visor formación  
https://doback.tudominio.com/login-visor → /visor
```

### 🔐 Autenticación

Ambas rutas (`/login` y `/login-visor`) usan el **mismo sistema de autenticación**:
- Mismos usuarios
- Mismo backend
- Misma base de datos
- La única diferencia es el **destino tras login**:
  - `/login` → `/dashboard` (app completa)
  - `/login-visor` → `/visor` (solo visor)

### 📊 Arquitectura

```
                   Backend API
                  (Puerto 9998)
                       ↑
                       │
                  Frontend
                (Puerto 5174)
                       │
        ┌──────────────┴──────────────┐
        │                             │
    /login → /dashboard          /login-visor → /visor
    (App completa)               (Solo visor)
```

**Ventajas:**
- ✅ Sin duplicar código
- ✅ Sin duplicar frontend
- ✅ Mismo backend, misma base de datos
- ✅ Fácil de mantener (un solo codebase)
- ✅ Login compartido (mismos usuarios)

### 🎓 Caso de Uso: Formación

**Escenario:** Quieres dar acceso a usuarios en formación solo al visor, sin ver el dashboard completo.

**Solución:**
1. Comparte esta URL: `https://doback.tudominio.com/login-visor`
2. Usuarios hacen login (con sus credenciales normales)
3. Tras login, van directo a `/visor` (sin ver el dashboard ni otros módulos)
4. Solo ven el visor operativo: timeline + mapa + eventos

### 🔧 Personalización

Si quieres **restringir aún más** (por ejemplo, que ciertos usuarios solo puedan acceder al visor):

#### Opción 1: Rol específico para visor

**Backend** - Crear rol `VIEWER`:
```typescript
// backend/src/middleware/auth.ts
export const requireVisorRole = (req, res, next) => {
    if (req.user.role !== 'VIEWER') {
        return res.status(403).json({ error: 'Solo usuarios VIEWER' });
    }
    next();
};
```

**Frontend** - Redirigir según rol:
```typescript
// frontend/src/pages/Login.tsx
const handleLoginSuccess = (user) => {
    if (user.role === 'VIEWER') {
        navigate('/visor');
    } else {
        navigate('/dashboard');
    }
};
```

#### Opción 2: Crear usuarios específicos para formación

Simplemente crea usuarios normales y solo comparte la URL `/login-visor` con ellos. Ellos nunca verán el dashboard porque tras login van directo a `/visor`.

### 📝 Notas Importantes

1. **Un solo frontend**: No se duplica nada, todo está en el mismo proyecto
2. **Sin `iniciar.ps1` modificado**: Sigue usando el mismo script de siempre
3. **Sin puertos adicionales**: Todo en el mismo puerto 5174
4. **Sin complejidad**: Solo 2 rutas nuevas y 1 página nueva

### 🌐 URLs de Acceso

**Desarrollo (localhost:5174):**
- App completa: http://localhost:5174/login
- Solo visor: http://localhost:5174/login-visor

**Producción:**
- App completa: https://doback.tudominio.com/login
- Solo visor: https://doback.tudominio.com/login-visor

### ✅ Verificación

Para probar que funciona:

1. Inicia el sistema:
   ```powershell
   .\iniciar.ps1
   ```

2. Abre el navegador:
   - http://localhost:5174/login-visor
   
3. Haz login con tus credenciales normales

4. Deberías ver **solo el visor operativo** (sin el menú lateral de DobackSoft, sin dashboard, sin otros módulos)

### 🚀 Despliegue en Producción

Para producción Ubuntu, sigue **[DESPLIEGUE_PRODUCCION.md](DESPLIEGUE_PRODUCCION.md)** con una modificación:

**Nginx no necesita cambios** - Sirve el mismo frontend en un solo dominio:
- `https://doback.tudominio.com` → Frontend único (backend:9998)

Los usuarios accederán vía:
- `https://doback.tudominio.com/login` → Dashboard completo
- `https://doback.tudominio.com/login-visor` → Solo visor

---

**Conclusión:** Solución simple, sin duplicar nada, solo agregando 2 rutas nuevas al frontend existente. ✅
