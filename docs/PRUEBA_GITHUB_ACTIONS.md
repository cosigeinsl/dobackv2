# 🧪 Prueba de GitHub Actions - Deploy Automático

**Fecha de prueba:** 2025-12-05  
**Objetivo:** Verificar que el workflow de deploy se ejecuta correctamente al hacer push a main

## ✅ Checklist de Verificación

- [ ] Workflow se ejecuta automáticamente al hacer push
- [ ] Build del frontend se completa correctamente
- [ ] Build del backend se completa correctamente
- [ ] Artefactos se suben correctamente
- [ ] Deploy al servidor se ejecuta correctamente
- [ ] Backend se reinicia en el servidor
- [ ] Frontend se actualiza en el servidor

## 📋 Pasos del Workflow

1. **Build:**
   - Checkout del código
   - Instalación de Node.js
   - Instalación de dependencias (backend y frontend)
   - Build del frontend
   - Subida de artefactos

2. **Deploy:**
   - Descarga de artefactos
   - Validación de secrets
   - Configuración SSH
   - Copia de archivos al servidor
   - Ejecución de deploy.sh
   - Verificación de cambios

## 🔍 Verificación

Después de hacer push, verificar en:
- GitHub Actions: https://github.com/hermoso92/dobackv2/actions
- Logs del workflow para ver si hay errores
- Servidor VPS para confirmar que los archivos se actualizaron

## 📝 Notas

Este archivo es solo para pruebas y puede ser eliminado después de verificar que el workflow funciona correctamente.

