# 📋 Workflows de GitHub Actions - DobackSoft

## 🔄 Workflows Activos

Cuando haces `git push origin main`, se ejecutan automáticamente estos workflows:

### **1. CI - Build y Tests** (`ci.yml`)
- **Propósito:** Verificar que el código compile y pase tests
- **Qué hace:**
  - Compila backend y frontend
  - Ejecuta linters
  - Ejecuta tests
  - Valida Prisma schema
- **Cuándo:** Push a `main` o `develop`, Pull Requests
- **Tiempo:** ~24 segundos
- **¿Desactivar?** ❌ NO recomendado (verifica calidad del código)

---

### **2. Docker Image CI** (`docker-image.yml`)
- **Propósito:** Construir imagen Docker
- **Qué hace:**
  - Construye imagen Docker desde `Dockerfile`
  - Verifica que la imagen se puede construir
- **Cuándo:** Push a `main`, Pull Requests
- **Tiempo:** ~23 segundos
- **¿Desactivar?** ✅ Opcional (solo si no usas Docker)

---

### **3. 🛡️ Guardrails - Architecture Protection** (`guardrails.yml`)
- **Propósito:** Verificar reglas de arquitectura del proyecto
- **Qué hace:**
  - Verifica que no hay `console.log`
  - Verifica que no hay URLs hardcodeadas
  - Verifica estructura de archivos
  - Verifica convenciones de código
- **Cuándo:** Push a `main` o `develop`, Pull Requests
- **Tiempo:** ~18-30 segundos
- **¿Desactivar?** ❌ NO recomendado (protege calidad del código)

---

### **4. 🚀 Deploy to Production** (`deploy.yml`)
- **Propósito:** Desplegar automáticamente a producción
- **Qué hace:**
  - Construye backend y frontend
  - Copia archivos al servidor
  - Ejecuta script de deploy
  - Verifica que todo funciona
- **Cuándo:** Push a `main`, ejecución manual
- **Tiempo:** ~5-10 minutos
- **¿Desactivar?** ❌ NO (este es el deploy automático)

---

## ⚙️ Otros Workflows (No se ejecutan en cada push)

### **PR Validation** (`pr-validation.yml`)
- Solo se ejecuta en Pull Requests
- Valida formato de PRs

### **Scheduled Tasks** (`scheduled-tasks.yml`)
- Se ejecuta automáticamente según horario
- Tareas de mantenimiento

---

## 🎯 ¿Por Qué Se Ejecutan Varios?

Es **normal y recomendado** tener múltiples workflows porque:

1. **Separación de responsabilidades:** Cada workflow tiene un propósito específico
2. **Paralelización:** Se ejecutan en paralelo (más rápido)
3. **Seguridad:** Si uno falla, los otros siguen ejecutándose
4. **Información:** Cada uno te da información diferente sobre tu código

---

## 🔧 ¿Quieres Desactivar Algún Workflow?

### **Desactivar Docker Image CI** (si no usas Docker):

```yaml
# Editar .github/workflows/docker-image.yml
# Cambiar:
on:
  push:
    branches: [ "main" ]
# Por:
on:
  workflow_dispatch:  # Solo ejecución manual
```

### **Desactivar Guardrails** (NO recomendado):

```yaml
# Editar .github/workflows/guardrails.yml
# Comentar o eliminar el trigger:
# on:
#   push:
#     branches: [ main, develop ]
```

---

## ✅ Recomendación

**Mantén todos activos** porque:
- ✅ Verifican calidad del código
- ✅ Detectan errores antes de producción
- ✅ Se ejecutan en paralelo (no ralentizan)
- ✅ Son rápidos (20-30 segundos cada uno)

El único que tarda más es **Deploy to Production** (~5-10 min), pero ese es necesario para el deploy automático.

---

## 📊 Resumen

| Workflow | Tiempo | ¿Necesario? | ¿Desactivar? |
|----------|--------|-------------|--------------|
| CI - Build y Tests | ~24s | ✅ Sí | ❌ No |
| Docker Image CI | ~23s | ⚠️ Opcional | ✅ Si no usas Docker |
| Guardrails | ~18s | ✅ Sí | ❌ No |
| Deploy to Production | ~5-10min | ✅ Sí | ❌ No |

**Total:** ~30 segundos para los 3 primeros (en paralelo) + 5-10 minutos para deploy

---

## 🎯 Conclusión

Es **normal** que se ejecuten 3-4 workflows. Cada uno verifica algo diferente y te ayuda a mantener la calidad del código. Si quieres optimizar, puedes desactivar Docker Image CI si no lo usas, pero los demás son importantes.

