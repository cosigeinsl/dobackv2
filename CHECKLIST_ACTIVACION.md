# ✅ CHECKLIST DE ACTIVACIÓN - FASE 1 FORMACIÓN

**Tiempo estimado:** 10 minutos  
**Nivel de dificultad:** Fácil ⭐⭐☆☆☆

---

## 📋 PASOS DE ACTIVACIÓN

### ☐ **PASO 1: Aplicar Migration (2 minutos)**

**Ejecutar:**
```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
.\scripts\apply-migration-006.ps1
```

**¿Qué hace?**
- Crea tabla `case_studies` en PostgreSQL
- Crea 8 índices para optimización
- Crea trigger automático

**Verificar éxito:**
```sql
psql -U postgres -d dobacksoft -c "\dt case_studies"
```

✅ **SUCCESS:** Ves `case_studies` en la lista de tablas  
❌ **ERROR:** Ver sección Troubleshooting

---

### ☐ **PASO 2: Reiniciar Sistema (3 minutos)**

**Ejecutar:**
```powershell
.\iniciar.ps1
```

**Verificar backend:**
- Buscar en consola: `✅ Case Studies routes: /api/case-studies`
- Backend debe estar en puerto **9998**

**Verificar frontend:**
- Frontend debe estar en puerto **5174**
- Navegador se abre automáticamente

✅ **SUCCESS:** Ambos servicios corriendo sin errores  
❌ **ERROR:** Ver puertos ocupados o logs

---

### ☐ **PASO 3: Probar Guardar Caso (2 minutos)**

1. **Ir a:** http://localhost:5174/formacion/visor
2. **Login:** Usuario ADMIN
3. **Seleccionar:** Vehículo + Sesión con datos
4. **Scroll down** hasta "Exportar PDF"
5. **Click:** Botón "Guardar como Caso de Estudio" (azul)
6. **Completar formulario:**
   - Título: "Test de formación"
   - Tipo: Buena Práctica
   - Score: 90
   - Tags: test, prueba
7. **Click:** "Guardar Caso"

✅ **SUCCESS:** Mensaje de éxito verde "Caso guardado correctamente"  
❌ **ERROR:** Ver consola del navegador (F12)

---

### ☐ **PASO 4: Verificar Casos Guardados (1 minuto)**

1. **Ir a:** http://localhost:5174/formacion/casos-estudio
2. **Verificar:**
   - Estadísticas muestran al menos 1 caso
   - Tarjeta del caso "Test de formación" visible
   - Botón de estrella para favorito funciona

✅ **SUCCESS:** Casos visibles y filtros funcionan  
❌ **ERROR:** Ver network tab (F12) para errores de API

---

### ☐ **PASO 5: Probar Comparador (2 minutos)**

1. **Ir a:** http://localhost:5174/formacion/visor
2. **Seleccionar:** Vehículo + Sesión A
3. **Click:** Botón "Comparar Sesiones" (morado)
4. **Modal se abre** con Sesión A precargada
5. **En columna derecha:** Seleccionar Sesión B (otro vehículo/fecha)
6. **Verificar:**
   - Dos mapas se renderizan
   - Tabla de comparación aparece abajo
   - Diferencias porcentuales visibles

✅ **SUCCESS:** Comparador funciona, mapas visibles  
❌ **ERROR:** Ver consola del navegador

---

## 🎯 RESUMEN FINAL

### ✅ **TODO FUNCIONANDO SI:**

- [ ] Migration aplicada sin errores
- [ ] Backend corriendo en puerto 9998
- [ ] Frontend corriendo en puerto 5174
- [ ] Endpoint `/api/case-studies` responde
- [ ] Modal "Guardar Caso" se abre y funciona
- [ ] Caso guardado aparece en biblioteca
- [ ] Comparador dual se abre y carga sesiones
- [ ] Toggle favorito funciona

---

## 🚨 TROUBLESHOOTING RÁPIDO

### **Problema: "Tabla case_studies no existe"**

```powershell
# Aplicar migration manualmente
psql -U postgres -d dobacksoft -f "database\migrations\006_create_case_studies.sql"
```

---

### **Problema: "Error 404 en /api/case-studies"**

**Verificar:**
```typescript
// backend/src/routes/index.ts debe tener:
import caseStudiesRoutes from './caseStudies';
router.use('/case-studies', caseStudiesRoutes);
```

**Solución:**
```powershell
# Reiniciar backend
cd backend
npm run dev
```

---

### **Problema: "Botones no aparecen en visor"**

**Verificar:**
- Estás logueado como **ADMIN** (no MANAGER)
- Hay sesión seleccionada con datos (`routeData` no null)
- Scroll down hasta sección "Exportar PDF"

---

### **Problema: "Comparador no carga sesiones"**

**Verificar:**
- Endpoint `/api/session-route/:id` funciona
- Sesión tiene datos GPS válidos
- Ver consola del navegador (F12)

---

## 📊 VERIFICACIÓN DE INTEGRIDAD

### **Backend Health Check:**

```bash
# Verificar endpoints
curl http://localhost:9998/health
curl http://localhost:9998/api/case-studies/stats -H "Authorization: Bearer TOKEN"
```

### **Frontend Health Check:**

1. Abrir DevTools (F12)
2. Network tab
3. Filtrar por `/api/case-studies`
4. Verificar status 200

### **Database Health Check:**

```sql
-- Verificar datos
SELECT COUNT(*) FROM case_studies;
SELECT type, COUNT(*) FROM case_studies GROUP BY type;
```

---

## 🎉 CONFIRMACIÓN FINAL

### **✅ Sistema 100% Funcional Si:**

```
□ Puedo guardar casos de estudio desde el visor
□ Los casos aparecen en la biblioteca
□ Puedo marcar/desmarcar favoritos
□ Puedo filtrar casos por tipo
□ El comparador dual se abre
□ Puedo seleccionar dos sesiones
□ Los mapas se renderizan correctamente
□ La tabla de comparación muestra datos
```

**Si todos los checks están marcados: 🎉 ¡FASE 1 COMPLETADA!**

---

## 📞 CONTACTO Y SOPORTE

**Si necesitas ayuda:**

1. Revisa logs del backend: `logs/backend_*.log`
2. Revisa consola del navegador (F12)
3. Verifica que PostgreSQL está corriendo
4. Verifica que puertos 9998 y 5174 están libres

**Documentación adicional:**
- `INSTRUCCIONES_FORMACION_FASE1.md` - Guía completa
- `FASE1_RESUMEN_FINAL.md` - Resumen visual
- `docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md` - Visión general

---

## 🚀 SIGUIENTES PASOS

Una vez verificado que todo funciona:

### **FASE 2 (Opcional):**
- Segmentación de tramos
- Evaluaciones formales
- Observaciones en timeline
- Filtros avanzados

**Estimación:** 3-4 días adicionales

---

## ✅ FIRMA DE VERIFICACIÓN

```
Fecha de activación: ___/___/______
Hora: _____:_____
Responsable: _____________________
Estado: □ Exitoso  □ Con errores

Notas:
_________________________________
_________________________________
_________________________________
```

---

**¡Todo listo para empezar a usar el sistema de formación! 🚒🎓**
