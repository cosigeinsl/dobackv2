# 🔧 Solución: Bus Error al Hacer Build

## ❌ Error: "Bus error (core dumped)"

Este error generalmente indica:
- **Memoria insuficiente** en el servidor
- **Problema con dependencias nativas**
- **Corrupción en node_modules**

---

## ✅ Solución 1: Build Local y Copiar (RECOMENDADO)

### **Hacer build en tu Windows y copiar al servidor:**

```powershell
# 1. En tu Windows, hacer build
cd C:\Users\Cosigein SL\Desktop\DobackSoft\frontend
npm run build

# 2. Copiar dist al servidor
scp -r dist/* root@31.97.54.148:/root/dobacksoft/frontend/dist/

# 3. Reiniciar backend
ssh root@31.97.54.148 "cd /root/dobacksoft/backend && pm2 restart dobacksoft-backend"
```

---

## ✅ Solución 2: Aumentar Memoria para Node.js

```bash
# En el servidor
cd /root/dobacksoft/frontend
NODE_OPTIONS='--max-old-space-size=4096' npm run build
```

---

## ✅ Solución 3: Limpiar y Reinstalar

```bash
# En el servidor
cd /root/dobacksoft/frontend
rm -rf node_modules dist .vite
npm install
npm run build
```

---

## ✅ Solución 4: Build con Menos Memoria

```bash
# En el servidor
cd /root/dobacksoft/frontend
NODE_OPTIONS='--max-old-space-size=1024' npm run build -- --mode production
```

---

## ✅ Solución 5: Verificar Memoria del Servidor

```bash
# Ver memoria disponible
free -h

# Ver espacio en disco
df -h

# Si hay poco espacio, limpiar:
apt clean
npm cache clean --force
```

---

## 🎯 Recomendación

**La Solución 1 (build local)** es la más rápida y confiable:
- Tu Windows tiene más recursos
- No depende de la memoria del servidor
- Puedes ver los errores en tiempo real

---

## 📝 Script Completo para Build Local

```powershell
# Desde la raíz del proyecto en Windows
cd frontend
npm run build

# Si el build funciona, copiar al servidor
scp -r dist/* root@31.97.54.148:/root/dobacksoft/frontend/dist/

# Reiniciar backend
ssh root@31.97.54.148 "cd /root/dobacksoft/backend && pm2 restart dobacksoft-backend && pm2 list"
```

