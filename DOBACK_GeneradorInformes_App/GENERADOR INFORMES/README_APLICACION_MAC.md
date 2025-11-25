# 📱 Aplicación macOS para DOBACK Generador de Informes

## ✅ ¡Aplicación creada!

La aplicación `DOBACK Generador Informes.app` está lista para usar.

## 🚀 Cómo usar

### Paso 1: Arrastrar al escritorio (opcional)
1. Busca el archivo `DOBACK Generador Informes.app` en la carpeta del proyecto
2. Arrástralo al escritorio o a la carpeta de Aplicaciones
3. Ya puedes hacer doble clic desde allí

### Paso 2: Abrir la aplicación
1. **Doble clic** en `DOBACK Generador Informes.app`
2. La primera vez, macOS mostrará una advertencia de seguridad
   - Haz **clic derecho** en la aplicación
   - Selecciona **"Abrir"**
   - En el diálogo, haz clic en **"Abrir"** de nuevo
   - Esto solo hay que hacerlo una vez

### Paso 3: ¡Listo!
- Se abrirá una ventana de Terminal mostrando el estado
- Automáticamente se abrirá tu navegador con la aplicación
- La aplicación estará disponible en: **http://localhost:8501**

## 🔧 Si necesitas recrear la aplicación

Ejecuta el script:
```bash
./crear_app_mac.sh
```

## 📋 Características

- ✅ **Doble clic para abrir**: No necesitas usar Terminal
- ✅ **Abre automáticamente el navegador**: Después de iniciar Streamlit
- ✅ **Verifica dependencias**: Instala automáticamente si faltan
- ✅ **Mensajes claros**: Muestra el estado en Terminal
- ✅ **Portátil**: Puedes moverla al escritorio o Aplicaciones

## ⚠️ Solución de problemas

### "No se puede abrir porque proviene de un desarrollador no identificado"

**Solución:**
1. Clic derecho en la aplicación
2. Selecciona "Abrir"
3. Haz clic en "Abrir" en el diálogo

### La aplicación no abre el navegador

1. Espera unos segundos (puede tardar 5-10 segundos)
2. Si no se abre, ve manualmente a: http://localhost:8501

### "Python 3 no está instalado"

1. Instala Python 3 desde: https://www.python.org/downloads/
2. O usando Homebrew: `brew install python3`

### La aplicación se cierra inmediatamente

1. Abre Terminal
2. Ejecuta la aplicación desde Terminal para ver el error:
   ```bash
   cd "ruta/a/GENERADOR INFORMES"
   ./"DOBACK Generador Informes.app/Contents/MacOS/launcher"
   ```

## 🎨 Personalizar el icono (opcional)

Para cambiar el icono de la aplicación:

1. Crea o descarga un icono en formato `.icns`
2. Cópialo a:
   ```
   DOBACK Generador Informes.app/Contents/Resources/AppIcon.icns
   ```
3. Reinicia Finder o reconstruye la aplicación

## 📍 Ubicación recomendada

**Opciones:**
- 📁 **Escritorio**: Acceso rápido
- 📁 **Aplicaciones**: Acceso desde Launchpad
- 📁 **Carpeta DOBACK**: Junto con los archivos del proyecto

---

**¡Listo!** Ahora puedes abrir DOBACK con un simple doble clic. 🎉


