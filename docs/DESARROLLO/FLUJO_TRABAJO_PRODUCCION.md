# 🔧 FLUJO DE TRABAJO: DESARROLLO → PRODUCCIÓN

## 📋 RESUMEN

Este documento explica cómo arreglar fallos en producción desde tu entorno local (Windows).

---

## 🔄 FLUJO COMPLETO

```
1. DESARROLLO LOCAL (Windows)
   ↓
2. COMMIT Y PUSH (GitHub)
   ↓
3. DEPLOY AUTOMÁTICO (GitHub Actions) o MANUAL (SSH)
   ↓
4. PRODUCCIÓN (Ubuntu VPS)
```

---

## 🛠️ PASO 1: DESARROLLO LOCAL

### 1.1. Identificar el problema

**Ejemplo:** Porcentaje rotativo muestra 791.7% (debería ser 0-100%)

**Ubicación del problema:**
- **Frontend:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`
- **Backend:** `backend/src/routes/kpis.ts` (línea ~1197)

### 1.2. Corregir el código

**Archivo:** `backend/src/routes/kpis.ts`

**Problema identificado:**
- `rotativoSeconds` está siendo calculado incorrectamente
- Puede estar contando muestras fuera del rango de tiempo de los segmentos
- O los segmentos fuera de parque no están correctamente calculados

**Solución:**
1. Agregar validación para asegurar que `rotativoSeconds <= tiempoFueraParque`
2. Agregar logging detallado para diagnosticar
3. Corregir el cálculo de `muestrasONFueraParque`

### 1.3. Probar localmente

```bash
# En Windows
cd backend
npm run dev

# Verificar que el cálculo es correcto
# Probar con datos de prueba
```

---

## 📤 PASO 2: COMMIT Y PUSH

### 2.1. Verificar cambios

```bash
# Ver qué archivos cambiaron
git status

# Ver los cambios
git diff backend/src/routes/kpis.ts
```

### 2.2. Commit

```bash
git add backend/src/routes/kpis.ts
git commit -m "Fix: Corregir cálculo de porcentaje rotativo para evitar valores > 100%"
```

### 2.3. Push a GitHub

```bash
git push origin main
```

---

## 🚀 PASO 3: DEPLOY A PRODUCCIÓN

### Opción A: Deploy Automático (GitHub Actions)

Si tienes GitHub Actions configurado, el deploy se ejecutará automáticamente al hacer push.

**Verificar:**
1. Ve a GitHub → Actions
2. Verifica que el workflow se ejecutó correctamente
3. Revisa los logs si hay errores

### Opción B: Deploy Manual (SSH)

```bash
# Conectar al servidor
ssh root@31.97.54.148

# Actualizar código
cd /root/dobacksoft
git pull origin main

# Reinstalar dependencias (si es necesario)
cd backend
npm install

# Reiniciar backend
pm2 restart dobacksoft-backend

# Verificar logs
pm2 logs dobacksoft-backend --lines 50
```

---

## 🔍 PASO 4: VERIFICAR EN PRODUCCIÓN

### 4.1. Verificar que el fix funciona

1. Acceder a la aplicación: `http://31.97.54.148`
2. Ir al Dashboard → KPIs
3. Verificar que el porcentaje rotativo está entre 0-100%

### 4.2. Ver logs si hay problemas

```bash
# En el servidor
pm2 logs dobacksoft-backend --lines 100
tail -f /var/log/apache2/dobacksoft_error.log
```

---

## 🐛 EJEMPLO: CORREGIR PORCENTAJE ROTATIVO

### Problema

El porcentaje rotativo muestra **791.7%** cuando debería estar entre 0-100%.

### Causa

El cálculo de `rotativoSeconds` está contando muestras incorrectamente o los segmentos fuera de parque están mal calculados.

### Solución

**Archivo:** `backend/src/routes/kpis.ts`

```typescript
// ANTES (línea ~1197)
const rotativoPercentage = tiempoFueraParque > 0 ? (rotativoSeconds / tiempoFueraParque) * 100 : 0;

// DESPUÉS (con validación)
const rotativoPercentage = tiempoFueraParque > 0 
    ? Math.min(100, Math.max(0, (rotativoSeconds / tiempoFueraParque) * 100)) // Clamp entre 0-100%
    : 0;

// Agregar logging para diagnóstico
if (rotativoPercentage > 100) {
    logger.error('⚠️ Porcentaje rotativo > 100% detectado', {
        rotativoSeconds,
        tiempoFueraParque,
        porcentaje: rotativoPercentage,
        muestrasONFueraParque,
        segmentosFueraParque: segmentosFueraParque.length
    });
}
```

### Pasos

1. **Editar** `backend/src/routes/kpis.ts`
2. **Probar** localmente
3. **Commit y push**
4. **Deploy** a producción
5. **Verificar** que funciona

---

## 📝 COMANDOS ÚTILES

### Desarrollo Local

```bash
# Iniciar backend
cd backend
npm run dev

# Ver logs
npm run dev | grep -i rotativo
```

### Producción

```bash
# Ver logs del backend
pm2 logs dobacksoft-backend

# Reiniciar backend
pm2 restart dobacksoft-backend

# Ver estado
pm2 status

# Ver logs de Apache2
tail -f /var/log/apache2/dobacksoft_error.log
```

---

## ✅ CHECKLIST

Antes de hacer deploy:

- [ ] Código corregido y probado localmente
- [ ] Tests pasan (si existen)
- [ ] Commit con mensaje descriptivo
- [ ] Push a GitHub
- [ ] Deploy ejecutado (automático o manual)
- [ ] Verificado en producción
- [ ] Logs revisados (sin errores)

---

## 🆘 SI ALGO FALLA

1. **Revisar logs:**
   ```bash
   pm2 logs dobacksoft-backend --lines 200
   ```

2. **Revertir cambios:**
   ```bash
   git revert HEAD
   git push origin main
   ```

3. **Rollback manual:**
   ```bash
   cd /root/dobacksoft
   git checkout HEAD~1 backend/src/routes/kpis.ts
   pm2 restart dobacksoft-backend
   ```

---

**Última actualización:** 2025-11-24

