# 📋 FLUJO DE TRABAJO COMPLETO - PRODUCCIÓN

## 🎯 OBJETIVO

Este documento explica cómo trabajar con DobackSoft en producción sin romper nada, manejar rutas diferentes entre Windows y Ubuntu, y el flujo completo de desarrollo.

---

## 📁 1. PROBLEMA DE RUTAS: WINDOWS vs UBUNTU

### **El Problema:**
- **Windows**: `C:\Users\Cosigein SL\Desktop\DobackSoft\datos\...`
- **Ubuntu (Producción)**: `/home/doback/datosDoback/CMadrid/`

### **Solución: Variables de Entorno**

Las rutas deben configurarse usando variables de entorno, NO hardcodeadas.

#### **Backend (.env):**
```env
# Rutas de datos - se adaptan automáticamente al sistema
DATA_DIR=/home/doback/datosDoback/CMadrid
# O en Windows para desarrollo local:
# DATA_DIR=C:\Users\Cosigein SL\Desktop\DobackSoft\datos
```

#### **Código Backend:**
```typescript
// ❌ MAL - Hardcodeado
const filePath = '/home/doback/datosDoback/CMadrid/file.txt';

// ✅ BIEN - Usando variable de entorno
const dataDir = process.env.DATA_DIR || './datos';
const filePath = path.join(dataDir, 'file.txt');
```

#### **Verificar rutas en el código:**
```bash
# Buscar rutas hardcodeadas
grep -r "/home/doback" backend/src/
grep -r "C:\\\\Users" backend/src/
```

---

## 🔄 2. FLUJO DE DESARROLLO Y DEPLOYMENT

### **Estructura de Ramas:**

```
main (producción)
  └── develop (desarrollo)
      └── feature/nombre-feature (nuevas funcionalidades)
```

### **Proceso Completo:**

#### **Paso 1: Crear rama de desarrollo**
```bash
git checkout main
git pull origin main
git checkout -b feature/mi-nueva-funcionalidad
```

#### **Paso 2: Desarrollar en Windows**
- Hacer cambios en tu máquina Windows
- Probar localmente si es posible
- **IMPORTANTE**: Usar variables de entorno, no rutas hardcodeadas

#### **Paso 3: Commit y Push**
```bash
git add .
git commit -m "feat: descripción del cambio"
git push origin feature/mi-nueva-funcionalidad
```

#### **Paso 4: Merge a develop (opcional)**
```bash
# En GitHub, crear Pull Request de feature -> develop
# Revisar cambios
# Merge si todo está bien
```

#### **Paso 5: Merge a main (producción)**
```bash
# En GitHub, crear Pull Request de develop -> main
# Revisar cambios cuidadosamente
# Merge cuando estés seguro
```

#### **Paso 6: Deploy automático o manual**

**Opción A: GitHub Actions (automático)**
- Al hacer merge a `main`, GitHub Actions despliega automáticamente
- Verificar en `.github/workflows/deploy.yml`

**Opción B: Deploy manual**
```bash
# En el servidor Ubuntu
cd /root/dobacksoft
git pull origin main
cd backend
npm install
pm2 restart dobacksoft-backend
cd ../frontend
npm install
npm run build
cp -r dist/* /var/www/html/
```

---

## 🚀 3. DEPLOYMENT SIN ROMPER PRODUCCIÓN

### **Checklist Antes de Deploy:**

- [ ] ✅ Cambios probados localmente (si es posible)
- [ ] ✅ No hay rutas hardcodeadas
- [ ] ✅ Variables de entorno actualizadas
- [ ] ✅ Base de datos compatible (migraciones si es necesario)
- [ ] ✅ Dependencias actualizadas en `package.json`
- [ ] ✅ Backend compila sin errores
- [ ] ✅ Frontend compila sin errores

### **Proceso Seguro de Deploy:**

#### **1. Backup de Base de Datos**
```bash
# En el servidor
bash /root/backup-bbdd-completo.sh
```

#### **2. Deploy del Backend**
```bash
# En el servidor
cd /root/dobacksoft
git pull origin main
cd backend
npm install
pm2 restart dobacksoft-backend
pm2 logs dobacksoft-backend  # Verificar que inicia correctamente
```

#### **3. Deploy del Frontend**
```bash
# Opción A: Build local y copiar (recomendado para evitar "Bus error")
cd frontend
npm run build
scp -r dist/* root@31.97.54.148:/var/www/html/

# Opción B: Build en el servidor (puede dar "Bus error")
ssh root@31.97.54.148 "cd /root/dobacksoft/frontend && npm run build && cp -r dist/* /var/www/html/"
```

#### **4. Verificación**
```bash
# Verificar backend
curl http://31.97.54.148/api/health

# Verificar frontend
curl http://31.97.54.148/
```

#### **5. Rollback (si algo falla)**
```bash
# Backend: volver a commit anterior
cd /root/dobacksoft
git checkout HEAD~1
cd backend
npm install
pm2 restart dobacksoft-backend

# Frontend: restaurar backup anterior
# (guardar dist/ antes de cada deploy)
```

---

## 📦 4. POR QUÉ SE COPIAN TODOS LOS ARCHIVOS DEL FRONTEND

### **Razón Técnica:**

Cuando ejecutas `npm run build`, Vite genera archivos con **hashes únicos** en los nombres:

```
index-CF5lXv8Y.js  (hash: CF5lXv8Y)
index-CBeCfmT8.js  (hash: CBeCfmT8)  ← Nuevo hash si cambias algo
```

**Esto significa:**
- Si cambias 1 línea de código, el hash cambia
- El archivo tiene un nombre diferente
- `index.html` referencia el nuevo archivo
- Los archivos viejos quedan huérfanos

### **Solución: Limpiar antes de copiar**

```bash
# En el servidor, antes de copiar:
rm -rf /var/www/html/assets
rm -rf /var/www/html/*.js
rm -rf /var/www/html/*.css
# Luego copiar los nuevos
```

O mejor aún, usar un script que limpie y copie:

```bash
# Script mejorado
cd /root/dobacksoft/frontend
npm run build
rm -rf /var/www/html/assets /var/www/html/*.js /var/www/html/*.css
cp -r dist/* /var/www/html/
```

---

## 🔧 5. CONFIGURACIÓN DE RUTAS EN PRODUCCIÓN

### **Archivo `.env` en el servidor:**

```env
# /root/dobacksoft/.env

# Base de datos
DATABASE_URL=postgresql://postgres:cosigein@localhost:5432/dobacksoft

# Rutas de datos (UBUNTU)
DATA_DIR=/home/doback/datosDoback/CMadrid
UPLOAD_DIR=/home/doback/datosDoback/uploads

# JWT
JWT_SECRET=tu_secret_aqui
JWT_REFRESH_SECRET=tu_refresh_secret_aqui

# Otros...
```

### **Código que usa rutas:**

```typescript
// backend/src/config/paths.ts
import path from 'path';

export const DATA_DIR = process.env.DATA_DIR || './datos';
export const UPLOAD_DIR = process.env.UPLOAD_DIR || './uploads';

export const getDataPath = (relativePath: string) => {
    return path.join(DATA_DIR, relativePath);
};

export const getUploadPath = (relativePath: string) => {
    return path.join(UPLOAD_DIR, relativePath);
};
```

---

## 📝 6. WORKFLOW RECOMENDADO

### **Desarrollo Diario:**

1. **Crear rama desde main:**
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feature/mi-cambio
   ```

2. **Desarrollar en Windows:**
   - Hacer cambios
   - Probar localmente (si es posible)
   - Commit frecuente

3. **Push y crear PR:**
   ```bash
   git push origin feature/mi-cambio
   # Crear Pull Request en GitHub
   ```

4. **Revisar y merge:**
   - Revisar cambios en GitHub
   - Merge a `main` cuando esté listo

5. **Deploy:**
   - Automático (GitHub Actions) o manual
   - Verificar que funciona

### **Cambios Urgentes (Hotfix):**

1. **Crear rama hotfix:**
   ```bash
   git checkout main
   git checkout -b hotfix/fix-critico
   ```

2. **Arreglar y deploy inmediato:**
   ```bash
   # Arreglar código
   git commit -m "fix: descripción del fix"
   git push origin hotfix/fix-critico
   # Merge rápido a main
   # Deploy manual inmediato
   ```

---

## 🛠️ 7. HERRAMIENTAS ÚTILES

### **Scripts de Deploy:**

- `scripts/utils/build-y-deploy-local.ps1` - Build local y deploy frontend
- `scripts/utils/iniciar-dobacksoft-produccion.sh` - Iniciar aplicación en servidor
- `scripts/utils/backup-bbdd-completo.sh` - Backup de base de datos

### **Ver Logs:**

```bash
# Backend
pm2 logs dobacksoft-backend

# Frontend/Apache2
tail -f /var/log/apache2/access.log
tail -f /var/log/apache2/error.log
```

---

## ✅ 8. CHECKLIST FINAL

Antes de hacer merge a `main`:

- [ ] ✅ Código probado localmente
- [ ] ✅ Sin rutas hardcodeadas
- [ ] ✅ Variables de entorno documentadas
- [ ] ✅ Sin `console.log` (usar `logger`)
- [ ] ✅ Sin URLs hardcodeadas (usar `config/api.ts`)
- [ ] ✅ Migraciones de base de datos si es necesario
- [ ] ✅ Dependencias actualizadas
- [ ] ✅ Build exitoso (backend y frontend)
- [ ] ✅ Tests pasando (si existen)

---

## 🚨 REGLAS DE ORO

1. **NUNCA hacer cambios directamente en `main`**
2. **SIEMPRE usar variables de entorno para rutas**
3. **SIEMPRE hacer backup antes de deploy**
4. **SIEMPRE verificar logs después de deploy**
5. **SIEMPRE probar en desarrollo antes de producción**

---

## 📚 RECURSOS ADICIONALES

- `docs/DESARROLLO/FLUJO_TRABAJO_PRODUCCION.md` - Flujo básico
- `docs/INFRAESTRUCTURA/GUIA_DEPLOY_MANUAL.md` - Deploy manual
- `.github/workflows/deploy.yml` - Configuración CI/CD

