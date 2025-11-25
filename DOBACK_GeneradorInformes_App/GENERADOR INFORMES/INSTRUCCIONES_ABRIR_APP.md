# 📱 Cómo abrir la aplicación DOBACK con doble clic

Hay dos formas de abrir la aplicación fácilmente:

## Opción 1: Archivo .command (Recomendado para macOS)

1. **Ubicación**: Busca el archivo `Abrir_DOBACK.command` en la carpeta del proyecto
2. **Hacer ejecutable** (solo la primera vez):
   - Abre Terminal
   - Ejecuta: `chmod +x "ruta/a/Abrir_DOBACK.command"`
   - O haz clic derecho → "Abrir" → selecciona "Terminal"
3. **Doble clic**: Haz doble clic en `Abrir_DOBACK.command`
   - La primera vez, macOS puede mostrar una advertencia. Haz clic en "Abrir" igualmente
   - Para evitar la advertencia: clic derecho → "Abrir" → "Abrir"

**Ventajas**:
- ✅ Abre la aplicación en la terminal
- ✅ Puedes ver los mensajes y errores si algo falla
- ✅ Funciona en macOS de forma nativa

## Opción 2: Script Python (Automático)

1. **Ubicación**: Busca el archivo `abrir_doback.py` en la carpeta del proyecto
2. **Doble clic**: Haz doble clic en `abrir_doback.py`
   - macOS puede preguntar con qué abrir. Selecciona "Python Launcher" o "Terminal"

**Ventajas**:
- ✅ Abre automáticamente el navegador después de iniciar
- ✅ Más automatizado

## Opción 3: Aplicación .app de macOS (⭐ RECOMENDADO)

**¡Ya está creada!** Busca `DOBACK Generador Informes.app` en la carpeta del proyecto.

### Cómo usar:

1. **Arrastra al escritorio** (opcional pero recomendado):
   - Busca `DOBACK Generador Informes.app`
   - Arrástralo al escritorio o a la carpeta de Aplicaciones

2. **Doble clic** para abrir:
   - Haz doble clic en la aplicación
   - La primera vez, macOS mostrará una advertencia de seguridad
   - **Clic derecho** → **"Abrir"** → **"Abrir"** en el diálogo
   - Esto solo hay que hacerlo una vez

3. **¡Listo!**
   - Se abrirá Terminal con la aplicación
   - Automáticamente se abrirá el navegador en http://localhost:8501

### Si necesitas recrear la aplicación:
```bash
./crear_app_mac.sh
```

**Ventajas**:
- ✅ Se ve como una aplicación real de macOS
- ✅ Puedes ponerla en el Dock, Launchpad, etc.
- ✅ Abre automáticamente el navegador
- ✅ Verifica e instala dependencias automáticamente

## Opción 4: Desde Terminal (siempre funciona)

Si prefieres abrir desde Terminal:

```bash
cd "ruta/a/GENERADOR INFORMES"
python3 -m streamlit run app_doback_v2.py
```

## 🔧 Solución de problemas

### "No se puede abrir porque proviene de un desarrollador no identificado"

1. Clic derecho en el archivo
2. Selecciona "Abrir"
3. En el diálogo, haz clic en "Abrir"

### La aplicación no se abre

1. Verifica que Python 3 está instalado: `python3 --version`
2. Verifica que las dependencias están instaladas: `pip3 list | grep streamlit`
3. Si falta algo, instala: `pip3 install -r requirements_v2.txt`

### El navegador no se abre automáticamente

- Espera unos segundos después de que aparezca "You can now view your Streamlit app"
- Abre manualmente: http://localhost:8501

---

**Recomendación**: Usa la **Opción 1** (`.command`) para máxima compatibilidad en macOS.

