# 📥 Clonar Repositorio en Ubuntu VPS

Guía para clonar el repositorio DobackSoft en tu servidor Ubuntu.

---

## 📋 Información del Repositorio

- **URL HTTPS:** `https://github.com/hermoso92/dobackv2.git`
- **URL SSH:** `git@github.com:hermoso92/dobackv2.git`
- **Usuario GitHub:** `hermoso92`

---

## 🎯 Opción 1: SSH (RECOMENDADO) ⭐

### **Ventajas:**
- ✅ No requiere contraseña/token
- ✅ Más seguro
- ✅ Compatible con GitHub Actions deploy
- ✅ Una vez configurado, funciona automáticamente

### **Paso 1: Generar clave SSH (si no tienes una)**

```bash
# Generar nueva clave SSH
ssh-keygen -t ed25519 -C "tu-email@ejemplo.com"

# Presionar Enter para usar ubicación por defecto (~/.ssh/id_ed25519)
# Presionar Enter para NO usar contraseña (o poner una si prefieres)
```

### **Paso 2: Añadir clave pública a GitHub**

```bash
# Mostrar tu clave pública
cat ~/.ssh/id_ed25519.pub

# Copiar TODO el contenido (desde ssh-ed25519 hasta tu-email@ejemplo.com)
```

**Luego en GitHub:**
1. Ve a: https://github.com/settings/keys
2. Click en **"New SSH key"**
3. **Title:** `VPS Ubuntu - Producción`
4. **Key:** Pega el contenido completo de `~/.ssh/id_ed25519.pub`
5. Click **"Add SSH key"**

### **Paso 3: Probar conexión SSH**

```bash
# Probar conexión a GitHub
ssh -T git@github.com

# Deberías ver:
# Hi hermoso92! You've successfully authenticated, but GitHub does not provide shell access.
```

### **Paso 4: Clonar repositorio**

```bash
# Crear directorio (si no existe)
mkdir -p ~/DobackSoftV2
cd ~/DobackSoftV2

# Clonar con SSH
git clone git@github.com:hermoso92/dobackv2.git DobackSoft

# Entrar al directorio
cd DobackSoft

# Verificar que se clonó correctamente
ls -la
```

---

## 🔐 Opción 2: HTTPS

### **Ventajas:**
- ✅ Más simple (no requiere configuración SSH)
- ✅ Funciona inmediatamente

### **Desventajas:**
- ❌ Requiere token/contraseña en cada push
- ❌ Menos seguro para producción

### **Paso 1: Crear Personal Access Token (si no tienes uno)**

1. Ve a: https://github.com/settings/tokens
2. Click en **"Generate new token"** → **"Generate new token (classic)"**
3. **Note:** `VPS Ubuntu - Deploy`
4. **Expiration:** Elige duración (90 días recomendado)
5. **Scopes:** Marca `repo` (acceso completo a repositorios)
6. Click **"Generate token"**
7. **¡IMPORTANTE!** Copia el token inmediatamente (solo se muestra una vez)

### **Paso 2: Clonar repositorio**

```bash
# Crear directorio
mkdir -p ~/DobackSoftV2
cd ~/DobackSoftV2

# Clonar con HTTPS
git clone https://github.com/hermoso92/dobackv2.git DobackSoft

# Cuando pida credenciales:
# Username: hermoso92
# Password: [Pega tu Personal Access Token aquí]

# Entrar al directorio
cd DobackSoft

# Verificar que se clonó correctamente
ls -la
```

### **Paso 3: Guardar credenciales (opcional)**

Para no tener que escribir el token cada vez:

```bash
# Configurar Git Credential Helper
git config --global credential.helper store

# La próxima vez que hagas git pull/push, pedirá credenciales
# y las guardará automáticamente
```

---

## ✅ Verificación Post-Clonado

### **Verificar estructura del proyecto:**

```bash
cd ~/DobackSoftV2/DobackSoft

# Ver estructura principal
ls -la

# Deberías ver:
# - backend/
# - frontend/
# - docs/
# - scripts/
# - package.json
# - README.md
# - etc.
```

### **Verificar rama actual:**

```bash
# Ver rama actual
git branch

# Ver todas las ramas (locales y remotas)
git branch -a

# Cambiar a rama main (si no estás en ella)
git checkout main
```

### **Verificar remotes:**

```bash
# Ver configuración de remotes
git remote -v

# Deberías ver:
# origin  git@github.com:hermoso92/dobackv2.git (fetch)
# origin  git@github.com:hermoso92/dobackv2.git (push)
```

---

## 🔄 Actualizar Código desde GitHub

### **Con SSH (recomendado):**

```bash
cd ~/DobackSoftV2/DobackSoft
git pull origin main
```

### **Con HTTPS:**

```bash
cd ~/DobackSoftV2/DobackSoft
git pull origin main
# Pedirá credenciales si no las guardaste
```

---

## 📋 Comandos Útiles

### **Ver estado del repositorio:**

```bash
git status
```

### **Ver historial de commits:**

```bash
git log --oneline -10
```

### **Ver cambios pendientes:**

```bash
git diff
```

### **Descartar cambios locales (CUIDADO):**

```bash
# Descartar todos los cambios locales
git reset --hard origin/main
```

---

## 🚨 Solución de Problemas

### **Error: "Permission denied (publickey)"**

**Solución:**
```bash
# Verificar que la clave SSH está en GitHub
ssh -T git@github.com

# Si falla, verificar que la clave pública está añadida:
cat ~/.ssh/id_ed25519.pub

# Añadirla en: https://github.com/settings/keys
```

### **Error: "Repository not found"**

**Solución:**
- Verificar que el repositorio existe: https://github.com/hermoso92/dobackv2
- Verificar que tienes acceso al repositorio
- Verificar que la URL es correcta

### **Error: "Authentication failed" (HTTPS)**

**Solución:**
- Verificar que el token tiene permisos `repo`
- Verificar que el token no ha expirado
- Generar un nuevo token si es necesario

### **Error: "fatal: not a git repository"**

**Solución:**
```bash
# Asegúrate de estar en el directorio correcto
cd ~/DobackSoftV2/DobackSoft

# Verificar que es un repositorio Git
ls -la .git
```

---

## 🎯 Recomendación Final

**Para producción, usa SSH:**
- ✅ Más seguro
- ✅ No requiere tokens que expiran
- ✅ Compatible con GitHub Actions
- ✅ Una vez configurado, funciona automáticamente

**Comandos finales recomendados:**

```bash
# 1. Generar clave SSH
ssh-keygen -t ed25519 -C "vps@produccion"

# 2. Añadir a GitHub (copiar salida de cat ~/.ssh/id_ed25519.pub)

# 3. Probar conexión
ssh -T git@github.com

# 4. Clonar
cd ~/DobackSoftV2
git clone git@github.com:hermoso92/dobackv2.git DobackSoft
cd DobackSoft

# 5. Verificar
ls -la
git status
```

---

## 📚 Siguiente Paso

Una vez clonado el repositorio, continúa con:
- [Configuración de GitHub Actions](./GITHUB_ACTIONS_SETUP.md)
- [Guía de Despliegue Completa](./DESPLIEGUE_WINDOWS_A_UBUNTU_VPS.md)

