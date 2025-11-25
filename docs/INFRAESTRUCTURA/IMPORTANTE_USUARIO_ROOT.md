# ⚠️ IMPORTANTE: Usuario Root vs Doback

## 🔴 Problema Común

Si ejecutas comandos como usuario `doback`, **NO verás** los procesos de PM2 que están corriendo como `root`.

PM2 guarda procesos **por usuario**, así que:
- Procesos de `root` → Solo visibles para `root`
- Procesos de `doback` → Solo visibles para `doback`

---

## ✅ Solución

### **Opción 1: Usar `sudo` (RECOMENDADO)**

```bash
# Como usuario doback
sudo pm2 list
sudo pm2 logs dobacksoft-backend --lines 20
sudo curl http://localhost:9998/api/health
```

### **Opción 2: Conectarse como root**

```bash
# Desde Windows
ssh root@31.97.54.148

# Luego ejecutar comandos normalmente
pm2 list
curl http://localhost:9998/api/health
```

---

## 🔍 Verificar Procesos

### **Como root:**
```bash
ssh root@31.97.54.148
pm2 list
```

### **Como doback (con sudo):**
```bash
sudo pm2 list
```

---

## 📝 Comandos de Verificación (Como root o con sudo)

```bash
# Ver procesos
sudo pm2 list

# Health check
sudo curl http://localhost:9998/api/health

# Ver logs
sudo pm2 logs dobacksoft-backend --lines 20

# Ver info
sudo pm2 info dobacksoft-backend
```

---

## 🎯 Recomendación

**Siempre usar `root` para gestión del backend:**
```bash
ssh root@31.97.54.148
```

O usar `sudo` si estás como `doback`:
```bash
sudo pm2 list
```

