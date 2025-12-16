# 🔍 Verificar Inicialización de Cron Jobs

## Problema Detectado

El backend está corriendo pero no aparecen logs de inicialización de cron jobs en los logs recientes.

## Solución: Verificar Logs desde el Inicio

```bash
# Ver logs desde el inicio del servidor (más líneas)
sudo pm2 logs dobacksoft-backend --lines 1000 --nostream | grep -i "inicializando cron\|servidor iniciado\|cron jobs"

# O ver todos los logs desde el inicio
sudo pm2 logs dobacksoft-backend --lines 1000 --nostream | head -100
```

## Si NO Aparecen los Cron Jobs

### Opción 1: Reiniciar el Backend (Recomendado)

```bash
# Reiniciar backend
sudo pm2 restart dobacksoft-backend

# Esperar 5 segundos
sleep 5

# Ver logs inmediatamente después del reinicio
sudo pm2 logs dobacksoft-backend --lines 50

# Deberías ver:
# Servidor iniciado en 0.0.0.0:9998
# 🕐 Inicializando cron jobs del sistema
# ✅ Cron jobs de ingesta automática configurados (00:30, 01:30, 02:30, 03:30, 04:30)
```

### Opción 2: Verificar que el Código Está Actualizado

```bash
# Verificar que initializeCronJobs() se llama en index.ts
sudo grep -n "initializeCronJobs" /root/dobacksoft/backend/src/index.ts

# Debe aparecer algo como:
# 83:    initializeCronJobs();
```

### Opción 3: Ver Errores al Iniciar

```bash
# Ver errores del backend
sudo pm2 logs dobacksoft-backend --err --lines 100

# Si hay errores, pueden estar impidiendo la inicialización de cron jobs
```



