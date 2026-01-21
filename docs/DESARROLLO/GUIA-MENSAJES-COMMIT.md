# 📝 Guía de Mensajes de Commit - DobackSoft

## 🎯 Objetivo

Escribir mensajes de commit descriptivos que:
- ✅ Sean claros y específicos
- ✅ Permitan generar reportes automáticos para jefes
- ✅ Faciliten el seguimiento del trabajo realizado
- ✅ Sigan convenciones estándar

---

## 📋 Formato Estándar

### Estructura Básica

```
tipo: descripción corta (máx 50 caracteres)

Descripción detallada (opcional, puede tener múltiples líneas)
- Qué se hizo
- Por qué se hizo
- Impacto del cambio
```

### Ejemplo Bueno

```
feat: Sistema de observabilidad con Redis para detectar fallos

- Implementado sistema de monitoreo en tiempo real
- Configurado Redis para cache de métricas
- Agregadas alertas automáticas cuando detecta errores
- Mejora la detección de problemas en producción
```

### Ejemplo Malo

```
fix: arreglo
```

---

## 🏷️ Tipos de Commit

### `feat:` - Nueva Funcionalidad
**Cuándo usar:** Cuando agregas una nueva característica al sistema

**Ejemplos:**
```
feat: Sistema de correlación GPS-Estabilidad con timestamp

feat: Dashboard ejecutivo con KPIs en tiempo real

feat: Exportación de reportes PDF con gráficas interactivas
```

### `fix:` - Corrección de Bug
**Cuándo usar:** Cuando corriges un error o problema

**Ejemplos:**
```
fix: Corregida correlación de timestamp entre GPS y estabilidad

fix: Solucionado error 500 al cargar dashboard con muchos vehículos

fix: Corregido cálculo de SI cuando no hay datos de rotativo
```

### `refactor:` - Refactorización
**Cuándo usar:** Cuando mejoras el código sin cambiar funcionalidad

**Ejemplos:**
```
refactor: Optimizado cálculo de KPIs usando batch queries

refactor: Extraída lógica de validación a servicio separado

refactor: Reducido tamaño de componente Dashboard de 1200 a 400 líneas
```

### `perf:` - Mejora de Performance
**Cuándo usar:** Cuando optimizas velocidad o uso de recursos

**Ejemplos:**
```
perf: Optimizado endpoint de KPIs reduciendo tiempo de respuesta de 5s a 0.5s

perf: Implementado cache Redis para consultas frecuentes de vehículos
```

### `docs:` - Documentación
**Cuándo usar:** Cuando actualizas documentación

**Ejemplos:**
```
docs: Añadida guía de uso del módulo de formación

docs: Actualizado README con instrucciones de instalación

docs: Documentado proceso de correlación GPS-Estabilidad
```

### `test:` - Tests
**Cuándo usar:** Cuando agregas o modificas tests

**Ejemplos:**
```
test: Agregados tests unitarios para cálculo de SI

test: Tests de integración para sistema de subida de archivos
```

### `chore:` - Tareas de Mantenimiento
**Cuándo usar:** Para cambios que no afectan el código de producción

**Ejemplos:**
```
chore: Actualizadas dependencias de seguridad

chore: Reorganizada estructura de carpetas en docs/
```

---

## ✅ Buenas Prácticas

### 1. Sé Específico

❌ **Malo:**
```
fix: arreglo
feat: nueva cosa
docs: actualización
```

✅ **Bueno:**
```
fix: Corregida correlación de timestamp entre GPS y estabilidad cuando hay desfase >5 segundos

feat: Sistema de observabilidad con Redis para detectar fallos en tiempo real

docs: Añadida guía de troubleshooting para errores de correlación GPS
```

### 2. Usa Verbos en Imperativo

❌ **Malo:**
```
feat: Añadí sistema de cache
fix: Corregí el error
```

✅ **Bueno:**
```
feat: Añadir sistema de cache Redis
fix: Corregir error de validación en upload
```

### 3. Incluye Contexto del Módulo

❌ **Malo:**
```
feat: Mejoras en dashboard
```

✅ **Bueno:**
```
feat: Dashboard ejecutivo con KPIs en tiempo real y exportación PDF
```

### 4. Menciona el Impacto

❌ **Malo:**
```
perf: Optimización de queries
```

✅ **Bueno:**
```
perf: Optimizado cálculo de KPIs reduciendo tiempo de respuesta de 5s a 0.5s
```

### 5. Separa Cambios Relacionados

❌ **Malo:**
```
feat: Sistema de cache, dashboard mejorado y corrección de bugs
```

✅ **Bueno:**
```
feat: Sistema de cache Redis para métricas

feat: Dashboard ejecutivo con KPIs en tiempo real

fix: Corregido error de validación en upload
```

---

## 🎯 Ejemplos por Contexto

### Trabajo en Backend

```
feat: Endpoint de correlación GPS-Estabilidad con validación de timestamps

fix: Corregido error 500 en /api/kpis cuando organizationId es null

refactor: Extraído cálculo de SI a servicio separado SICalculationService

perf: Optimizado query de KPIs usando índices y batch processing
```

### Trabajo en Frontend

```
feat: Dashboard ejecutivo con visualización de KPIs en tiempo real

fix: Corregido error de renderizado cuando no hay datos de vehículos

refactor: Extraída lógica de exportación PDF a hook useDashboardExport

perf: Implementado lazy loading para componentes pesados del dashboard
```

### Trabajo en Infraestructura

```
feat: Sistema de observabilidad con Redis y alertas automáticas

fix: Corregido problema de conexión a Redis en producción

chore: Actualizado Docker Compose con configuración de Redis

docs: Añadida documentación de configuración de Redis
```

### Trabajo en Documentación

```
docs: Añadida guía de mensajes de commit descriptivos

docs: Actualizado README con instrucciones de instalación de Redis

docs: Documentado proceso de correlación GPS-Estabilidad paso a paso
```

---

## 🔄 Flujo Recomendado

### Antes de Hacer Commit

1. **Revisa los cambios:**
   ```powershell
   git status
   git diff
   ```

2. **Agrupa cambios relacionados:**
   - Si modificaste backend y frontend para una misma funcionalidad → 2 commits separados
   - Si solo corregiste un bug → 1 commit

3. **Escribe el mensaje:**
   - Usa el formato: `tipo: descripción específica`
   - Incluye detalles si es necesario

4. **Verifica que sea descriptivo:**
   - ¿Un compañero entendería qué hiciste solo leyendo el mensaje?
   - ¿Tu jefe podría entender el valor del trabajo?

### Ejemplo de Flujo

```powershell
# 1. Ver cambios
git status
# M  backend/src/services/DataCorrelationService.ts
# M  frontend/src/pages/Dashboard.tsx

# 2. Commit separado para backend
git add backend/src/services/DataCorrelationService.ts
git commit -m "fix: Corregida correlación de timestamp entre GPS y estabilidad cuando hay desfase >5 segundos"

# 3. Commit separado para frontend
git add frontend/src/pages/Dashboard.tsx
git commit -m "feat: Dashboard muestra alerta cuando hay problemas de correlación GPS"
```

---

## 📊 Impacto en Reportes

Los mensajes descriptivos permiten que el script `generar-reporte-diario-jefe.ps1` genere reportes más precisos:

### Con Mensajes Descriptivos

**Reporte generado:**
```
Lunes (2026-01-15):
- Corregida correlación de timestamp entre GPS y estabilidad cuando hay desfase >5 segundos
- Dashboard muestra alerta cuando hay problemas de correlación GPS
- Sistema de observabilidad con Redis para detectar fallos en tiempo real
```

### Con Mensajes Genéricos

**Reporte generado:**
```
Lunes (2026-01-15):
- Corrección de problemas detectados en el sistema
- Mejoras en la interfaz de usuario
- Trabajo en funcionalidades del sistema
```

---

## 🛠️ Herramientas

### Script de Subida (con validación)

```powershell
.\scripts\utils\subir.ps1
```

Este script te ayuda a:
- Ver los archivos modificados
- Escribir mensajes descriptivos
- Validar el formato

### Generar Reporte para Jefe

```powershell
.\scripts\utils\generar-reporte-diario-jefe.ps1 -Dias 7 -NombreDesarrollador "Tu Nombre"
```

Este script genera reportes automáticos basados en tus commits.

---

## ✅ Checklist Antes de Commit

- [ ] El mensaje sigue el formato `tipo: descripción`
- [ ] La descripción es específica (no genérica)
- [ ] Menciona qué módulo/componente afecta
- [ ] Incluye el impacto o beneficio si es relevante
- [ ] Está en imperativo ("Añadir" no "Añadí")
- [ ] Un compañero entendería qué hiciste
- [ ] Tu jefe entendería el valor del trabajo

---

## 📚 Referencias

- [Conventional Commits](https://www.conventionalcommits.org/)
- [Git Commit Best Practices](https://chris.beams.io/posts/git-commit/)

---

**Última actualización:** 2026-01-21
