#!/usr/bin/env python3
"""
Script para abrir la aplicación DOBACK con doble clic.
Abre Streamlit y automáticamente abre el navegador.
"""
import os
import sys
import subprocess
import time
import webbrowser
from pathlib import Path

# Obtener el directorio del script
SCRIPT_DIR = Path(__file__).parent.absolute()
os.chdir(SCRIPT_DIR)

def main():
    print("\n" + "="*50)
    print("  DOBACK - Generador de Informes v2.0")
    print("="*50 + "\n")
    
    # Verificar Python
    if sys.version_info < (3, 7):
        print("❌ Error: Se requiere Python 3.7 o superior")
        input("\nPresiona Enter para salir...")
        sys.exit(1)
    
    # Verificar Streamlit
    try:
        import streamlit
    except ImportError:
        print("⚠️  Streamlit no está instalado")
        print("Instalando dependencias...\n")
        
        if os.path.exists("requirements_v2.txt"):
            subprocess.run([
                sys.executable, "-m", "pip", "install", 
                "-r", "requirements_v2.txt", "--quiet"
            ])
            print("✅ Dependencias instaladas\n")
        else:
            print("❌ Error: No se encontró requirements_v2.txt")
            input("\nPresiona Enter para salir...")
            sys.exit(1)
    
    print("✅ Todo listo. Iniciando aplicación...\n")
    print("La aplicación se abrirá en tu navegador automáticamente.")
    print("URL local: http://localhost:8501\n")
    print("Para detener la aplicación, presiona Ctrl+C\n")
    print("="*50 + "\n")
    
    # Abrir navegador después de un breve delay
    def abrir_navegador():
        time.sleep(3)  # Esperar a que Streamlit inicie
        webbrowser.open("http://localhost:8501")
    
    import threading
    thread = threading.Thread(target=abrir_navegador, daemon=True)
    thread.start()
    
    # Ejecutar Streamlit
    try:
        subprocess.run([
            sys.executable, "-m", "streamlit", "run", 
            "app_doback_v2.py",
            "--server.headless", "false"
        ])
    except KeyboardInterrupt:
        print("\n\nAplicación cerrada por el usuario.")
    except Exception as e:
        print(f"\n❌ Error al ejecutar la aplicación: {e}")
        input("\nPresiona Enter para salir...")

if __name__ == "__main__":
    main()


