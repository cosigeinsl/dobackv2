# ⚡ Acciones Inmediatas - Problema con Archivo 000041.txt

## 🎯 Resumen Ejecutivo

Tu archivo **000041.txt** tiene **valores RAW mezclados con valores convertidos**, lo que causa:
- ❌ Gráficas con escalas erróneas (±500° en lugar de ±5°)
- ❌ Corrección de drift no funciona correctamente
- ❌ Análisis de eventos no confiable

---

## 🚀 Solución RÁPIDA (Para Probar la App AHORA)

### **Opción 1: Usar archivo de ejemplo** (2 minutos)

```
1. Recarga el navegador
2. Carga sample_data.csv (en lugar de 000041.txt)
3. NO marques "Corregir drift" (no lo necesita)
4. Pulsa "⏭️ NO corregir, continuar"
5. ¡Verás gráficas correctas!
```

**Resultado**: Podrás ver cómo funciona la app con datos válidos.

---

### **Opción 2: Filtrar outliers agresivamente** (5 minutos)

```
1. Recarga el navegador
2. En sidebar: ☑ "Recortar outliers (1%-99%)"
3. Carga 000041.txt
4. Verás advertencia de valores RAW
5. Expande "🔧 Especificar factores de conversión"
6. Introduce:
   - Factor ángulos: 0.0610
   - Factor gyro: 0.0610
   - Factor accel: 1.0
7. Pulsa "✅ Aplicar conversión"
8. Continúa con análisis (los outliers se filtrarán)
```

**Resultado**: Valores extremos se recortan, análisis parcial posible.

---

## 📞 Solución DEFINITIVA (Contactar Proveedor)

### **Email/Llamada al Proveedor DOBACK**:

```
Asunto: Consulta sobre formato de datos en archivo .txt

Hola,

Estoy analizando archivos del sistema DOBACK (ej: 000041.txt) 
y encuentro valores que parecen no estar convertidos:

- Roll con valores de 900-1467° (físicamente imposible)
- Velocidades angulares de 2778-4991 °/s (también imposible)

Preguntas:

1. ¿Los archivos .txt ya tienen valores convertidos a °, °/s, mg?
   
2. Si NO: ¿Cuáles son los factores de conversión?
   - LSB a grados (roll, pitch, yaw): _______
   - LSB a °/s (gx, gy, gz): _______
   - LSB a mg (ax, ay, az): _______

3. ¿Qué sensor IMU usa el sistema?
   - Modelo: _______
   - Rango configurado: _______

4. ¿Los saltos masivos (>900°) son errores conocidos?
   - ¿Debo filtrarlos?
   - ¿Representan algún código de error?

Gracias,
[Tu nombre]
```

---

## 📊 Mientras Tanto: Configuración Temporal

Para trabajar con 000041.txt **ahora mismo** (con limitaciones):

### **Sidebar - Configuración**:
```
🛠️ Procesado de señales:
  ├─ Resampleo: 10 Hz
  ├─ Suavizado: Mediana (mejor para outliers)
  ├─ Ventana: 2.0s (más agresivo)
  ├─ ☑ Recortar outliers  ← CRÍTICO
  └─ Máx puntos: 3000 (más filtrado)

🔎 Detección:
  ├─ Umbral SI: 0.40 (más conservador)
  └─ Duración mínima: 0.5s (filtrar eventos espurios)

📊 Visualización:
  ├─ ☑ Usar múltiples ejes Y
  ├─ Desmarca: ☐ Roll  ← NO graficar roll (datos corruptos)
  ├─ Desmarca: ☐ Rotation  ← NO graficar gy (datos corruptos)
  └─ Solo analiza: ☑ SI (es el único confiable)
```

---

## 🎨 Qué Esperar con Esta Configuración

### **Visualización**:
```
Solo verás:
🔵 Stability Index [%] (eje Y1)

Roll y Roll rate NO se mostrarán (desmarcados)
```

### **Detección de Eventos**:
```
Se detectarán eventos solo por caída de SI
Diagnóstico tendrá limitaciones (sin roll válido)
```

### **Informe**:
```
Incluirá solo análisis de estabilidad
Comentarios adaptados a falta de datos de orientación
```

---

## ✅ Checklist Antes de Analizar

- [ ] Contacté al proveedor DOBACK
- [ ] Tengo factores de conversión correctos
- [ ] O estoy usando solo SI (sin roll/gy)
- [ ] Activé "Recortar outliers"
- [ ] Verifiqué en gráficas que valores sean razonables
- [ ] Entiendo las limitaciones de este análisis

---

## 🎓 Para Entender Mejor

### **Lee estos documentos**:

1. `PROBLEMA_VALORES_RAW.md` ← Explicación técnica completa
2. `DIAGNOSTICO_ARCHIVO_000041.md` ← Análisis específico de tu archivo
3. `GUIA_CORRECCION_DRIFT.md` ← Cómo funciona el drift (cuando datos son válidos)

---

## 🔬 Análisis Técnico del Problema

### **¿Por qué 0.67° está bien pero 900° no?**

```
Hipótesis: El sistema DOBACK tiene un bug intermitente

Muestra  | Valor leído | ¿Convertido? | Nota
---------|-------------|--------------|---------------------
0        | 0.67°       | ✅ Sí       | Valor físico razonable
1        | 0.67°       | ✅ Sí       | OK
...      | ...         | ...          | ...
500      | 14656 LSB   | ❌ NO       | Error: valor raw sin convertir
501      | 900.12°     | ❌ NO       | 14656 × 0.0610 ≈ 894°
...      | ...         | ...          | ...
N        | 1.2°        | ✅ Sí       | Vuelve a convertir OK
```

**Conclusión**: El sistema DOBACK tiene fallos intermitentes en la conversión.

---

## 🎯 Próximo Paso AHORA MISMO

**Recarga el navegador** y:

1. Verás **advertencia automática** de valores RAW
2. Puedes:
   - **A)** Probar con `sample_data.csv` (datos válidos)
   - **B)** Aplicar conversión + filtros a 000041.txt (limitado)
   - **C)** Analizar solo SI (ignorar roll/gy)

**Mi recomendación**: Usa opción **A** para ver la app funcionando, mientras contactas al proveedor para resolver **B**.

---

**Creado**: 27 de octubre de 2025  
**Urgencia**: Alta  
**Acción requerida**: Contacto con proveedor DOBACK

