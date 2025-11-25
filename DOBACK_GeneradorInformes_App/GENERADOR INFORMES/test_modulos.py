"""
Script de prueba para verificar que todos los módulos se importan correctamente.
Ejecutar con: python test_modulos.py
"""
import sys

def test_imports():
    """Prueba la importación de todos los módulos."""
    print("🧪 Probando importación de módulos DOBACK v2.0...\n")
    
    tests = [
        ("doback_parser", ["read_doback_file", "estimate_sampling_rate"]),
        ("doback_processing", ["build_plot_dataframe", "resample_to_uniform_grid"]),
        ("doback_detection", ["detectar_eventos", "clasificar_evento_en_4_categorias"]),
        ("doback_visualization", ["create_overlay_figure", "export_figure_to_image"]),
        ("doback_comments", ["generar_comentario_evento", "clasificar_nivel_riesgo"]),
        ("doback_report", ["crear_informe_docx", "exportar_eventos_a_csv"])
    ]
    
    errores = []
    
    for module_name, functions in tests:
        try:
            module = __import__(module_name)
            print(f"✅ {module_name}")
            
            # Verificar funciones
            for func_name in functions:
                if not hasattr(module, func_name):
                    errores.append(f"  ⚠️  Falta función: {func_name}")
                else:
                    print(f"   └─ {func_name} ✓")
            
        except ImportError as e:
            errores.append(f"❌ {module_name}: {str(e)}")
            print(f"❌ {module_name}: {str(e)}")
    
    print("\n" + "="*60)
    
    if errores:
        print(f"\n⚠️  Se encontraron {len(errores)} problema(s):")
        for err in errores:
            print(f"  {err}")
        return False
    else:
        print("\n✅ ¡Todos los módulos importados correctamente!")
        return True


def test_dependencies():
    """Prueba que las dependencias críticas estén instaladas."""
    print("\n" + "="*60)
    print("🧪 Probando dependencias críticas...\n")
    
    dependencies = [
        ("pandas", ">=2.0.0"),
        ("numpy", ">=1.24.0"),
        ("streamlit", "==1.37.1"),
        ("plotly", ">=5.22.0"),
        ("docx", "python-docx>=1.1.0"),
    ]
    
    opcional = [
        ("kaleido", ">=0.2.1", "Exportación de imágenes PNG"),
        ("scipy", ">=1.11.0", "Suavizado Savitzky-Golay"),
    ]
    
    errores = []
    
    for module_name, version_info in dependencies:
        try:
            if module_name == "docx":
                import docx
                module_name_real = "docx"
            else:
                __import__(module_name)
                module_name_real = module_name
            
            print(f"✅ {module_name} ({version_info})")
        except ImportError:
            errores.append(f"❌ {module_name} no instalado ({version_info})")
            print(f"❌ {module_name} no instalado")
    
    print("\n📦 Dependencias opcionales:")
    for module_name, version_info, description in opcional:
        try:
            __import__(module_name)
            print(f"✅ {module_name} ({description})")
        except ImportError:
            print(f"⚠️  {module_name} no instalado ({description}) - OPCIONAL")
    
    print("\n" + "="*60)
    
    if errores:
        print(f"\n❌ Faltan {len(errores)} dependencia(s) crítica(s):")
        for err in errores:
            print(f"  {err}")
        print("\n💡 Ejecuta: pip install -r requirements_v2.txt")
        return False
    else:
        print("\n✅ ¡Todas las dependencias críticas instaladas!")
        return True


if __name__ == "__main__":
    print("\n" + "="*60)
    print(" DOBACK v2.0 - Test de Módulos y Dependencias")
    print("="*60 + "\n")
    
    test1 = test_imports()
    test2 = test_dependencies()
    
    print("\n" + "="*60)
    
    if test1 and test2:
        print("\n🎉 ¡Sistema listo para usar!")
        print("\n📝 Para iniciar la aplicación, ejecuta:")
        print("   streamlit run app_doback_v2.py")
        sys.exit(0)
    else:
        print("\n⚠️  Hay problemas que resolver antes de usar el sistema.")
        sys.exit(1)

