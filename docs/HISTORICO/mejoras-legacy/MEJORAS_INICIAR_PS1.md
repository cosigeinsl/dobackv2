# 🚀 MEJORAS EN INICIAR.PS1

**Fecha:** 2026-01-13  
**Versión:** 3.1 (Mejorada)

---

## ✨ NUEVAS CARACTERÍSTICAS

### 1. 🧹 **Limpieza Automática de Caché (CRÍTICO)**

El script ahora **SIEMPRE** limpia los cachés antes de iniciar:

```powershell
✅ Caché ts-node-dev eliminado (.ts-node-dev/)
✅ Caché Node.js backend eliminado (node_modules/.cache/)
✅ Caché Vite frontend eliminado (node_modules/.vite/)
✅ Build anterior del frontend eliminado (dist/)
```

**Beneficio:** Los cambios en el código se cargan **INMEDIATAMENTE** sin código obsoleto.

---

### 2. 🗑️ **Limpieza de Logs Antiguos**

Elimina automáticamente logs de más de **7 días**:

```powershell
✅ Logs antiguos eliminados (>7 días)
```

**Beneficio:** Ahorro de espacio en disco, carpeta `logs/` más limpia.

---

### 3. 🔍 **Verificación de Prisma Client**

Verifica que el Prisma Client esté generado **antes** de iniciar:

```powershell
✅ Prisma Client generado
```

Si no existe, lo genera automáticamente: `npx prisma generate`

**Beneficio:** Previene errores de "Prisma Client not generated".

---

### 4. ⏱️ **Reintentos Inteligentes**

Ahora verifica la conectividad con **3 reintentos** (5 segundos entre cada uno):

```powershell
[INFO] Intento 1/3: Backend aún compilando...
[INFO] Intento 2/3: Backend aún compilando...
[OK] Backend respondiendo (Status: 200)
```

**Beneficio:** Mejor detección de servicios iniciados, menos falsos negativos.

---

### 5. 📊 **Resumen de Optimizaciones**

Al finalizar, muestra todas las optimizaciones aplicadas:

```
Optimizaciones aplicadas:
  ✅ Caché limpiado (ts-node-dev, Vite, Node)
  ✅ Logs antiguos eliminados (>7 días)
  ✅ Puertos liberados automáticamente
  ✅ Prisma Client verificado
```

---

### 6. 🔐 **Validación Mejorada de .env**

Verifica **variables críticas** en el `.env`:

```
✅ Variables críticas presentes
  - JWT_SECRET
  - JWT_REFRESH_SECRET
  - DATABASE_URL
```

---

### 7. 🌐 **Apertura de Navegador Condicional**

Solo abre el navegador si el frontend **realmente** está respondiendo:

```powershell
if ($frontendReady) {
    Start-Process "http://localhost:5174"
}
```

**Beneficio:** Evita abrir el navegador en páginas de error.

---

### 8. 📝 **Mejor Manejo de Errores**

- Muestra mensajes claros cuando algo falla
- Indica exactamente qué ventana de logs revisar
- Proporciona URLs alternativas si algo no carga

---

## 🆚 COMPARACIÓN VERSIÓN ANTERIOR vs NUEVA

| Característica | Antes | Ahora |
|----------------|-------|-------|
| Limpieza de caché | ❌ Manual | ✅ Automática |
| Verificación Prisma | ❌ No | ✅ Sí |
| Reintentos | 1 intento | 3 intentos |
| Limpieza logs antiguos | ❌ No | ✅ Sí (>7 días) |
| Validación .env | Básica | Completa |
| Apertura navegador | Siempre | Condicional |
| Indicador de optimizaciones | ❌ No | ✅ Sí |

---

## 🚀 CÓMO USAR

### Inicio Normal (Recomendado):
```powershell
.\iniciar.ps1
```

Esto:
1. Limpia cachés automáticamente
2. Libera puertos
3. Verifica dependencias
4. Inicia backend y frontend
5. Abre navegador

### Verificar Estado:
Las ventanas PowerShell muestran:
- ✅ "Caché limpiado al inicio" (confirmación de limpieza)
- Logs en tiempo real
- Errores si los hay

---

## 🐛 SOLUCIÓN DE PROBLEMAS

### ❓ "Backend aún compilando..."
**Solución:** Espera 30 segundos más. La primera vez tarda más.

### ❓ "Prisma Client no generado"
**Solución:** El script lo genera automáticamente. Si falla, ejecuta:
```powershell
cd backend
npx prisma generate
```

### ❓ "Puerto en uso"
**Solución:** El script los libera automáticamente. Si persiste:
```powershell
Get-Process -Name "node" | Stop-Process -Force
```

---

## 📋 COMANDOS ÚTILES

### Ver logs en tiempo real:
```powershell
Get-Content logs\backend_*.log -Tail 50 -Wait
Get-Content logs\frontend_*.log -Tail 50 -Wait
```

### Limpiar caché manualmente (si es necesario):
```powershell
Remove-Item backend\.ts-node-dev -Recurse -Force
Remove-Item backend\node_modules\.cache -Recurse -Force
Remove-Item frontend\node_modules\.vite -Recurse -Force
```

### Regenerar Prisma Client:
```powershell
cd backend
npx prisma generate
```

---

## ✅ BENEFICIOS PRINCIPALES

1. **🚀 Inicio Más Rápido**: Cachés limpios previenen conflictos
2. **🔄 Cambios Inmediatos**: Código siempre actualizado
3. **💾 Menos Espacio**: Logs antiguos eliminados
4. **🛡️ Más Robusto**: Validaciones y reintentos
5. **📊 Mejor Feedback**: Mensajes claros de estado

---

## 🎯 RESULTADO ESPERADO

Después de ejecutar `.\iniciar.ps1`:

```
========================================
  SISTEMA INICIADO EXITOSAMENTE
========================================

URLs disponibles:
  Frontend: http://localhost:5174
  Backend API: http://localhost:9998

Optimizaciones aplicadas:
  ✅ Caché limpiado (ts-node-dev, Vite, Node)
  ✅ Logs antiguos eliminados (>7 días)
  ✅ Puertos liberados automáticamente
  ✅ Prisma Client verificado

✅ Listo para usar!
```

---

**Este script asegura que SIEMPRE inicies con código fresco y sin problemas de caché.** 🎉
