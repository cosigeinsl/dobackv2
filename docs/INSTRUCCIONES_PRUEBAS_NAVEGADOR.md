# Instrucciones para Pruebas Comprehensivas desde el Navegador

## Estado Actual

✅ **Corrección aplicada:** Error de `AuditService` en `AuthService.ts` corregido
⏳ **Backend compilando:** Las rutas `/api/auth/*` aún no están disponibles

## Opción 1: Login Manual + Pruebas Automatizadas

### Paso 1: Login Manual
1. Abre el navegador en `http://localhost:5174/login`
2. Ingresa credenciales:
   - Email: `antoniohermoso92@manager.com`
   - Password: `password123`
3. Haz clic en "Iniciar Sesión"

### Paso 2: Cargar Script de Pruebas
Una vez logueado, abre la consola del navegador (F12) y ejecuta:

```javascript
// Cargar script de pruebas
const script = document.createElement('script');
script.src = 'http://localhost:5174/scripts/testing/browser-automated-tests.js';
document.head.appendChild(script);

// Esperar a que cargue y ejecutar
setTimeout(() => {
    if (window.DobackSoftTests) {
        window.DobackSoftTests.runTests();
    }
}, 1000);
```

O copia y pega el contenido de `scripts/testing/browser-automated-tests.js` directamente en la consola.

## Opción 2: Login Automático desde Consola

Si el backend ya tiene las rutas disponibles, ejecuta en la consola:

```javascript
// Cargar script de login
const loginScript = document.createElement('script');
loginScript.src = 'http://localhost:5174/scripts/testing/setup-browser-login.js';
document.head.appendChild(loginScript);

// Hacer login
setTimeout(async () => {
    if (window.DobackSoftLogin) {
        await window.DobackSoftLogin.loginFromBrowser(
            'antoniohermoso92@manager.com',
            'password123'
        );
    }
}, 1000);
```

## Lista de Páginas a Probar

### P0 - Crítico (Probar primero)
1. `/dashboard` - Panel de Control
2. `/dashboard?tab=0` - KPIs principales
3. `/dashboard?tab=1` - Estados y Tiempos
4. `/dashboard?tab=2` - Puntos Negros
5. `/dashboard?tab=3` - Velocidad
6. `/dashboard?tab=4` - Visor Operativo
7. `/stability` - Estabilidad
8. `/telemetry` - Telemetría
9. `/upload` - Subida de archivos
10. `/reports` - Reportes

### P1 - Importante
11. `/ai` - Inteligencia Artificial
12. `/geofences` - Geofences
13. `/ingestion` - Ingesta Automática
14. `/operations` - Operaciones
15. `/alerts` - Alertas
16. `/administration` - Administración
17. `/admin` - Configuración Sistema

### P2 - Opcional
18. `/observability` - Observabilidad
19. `/knowledge-base` - Base de Conocimiento

## Checklist por Página

Para cada página, verificar:

- [ ] La página carga sin errores
- [ ] Los elementos principales se muestran
- [ ] Los filtros funcionan (si aplica)
- [ ] Las gráficas/mapas cargan (si aplica)
- [ ] Los botones funcionan
- [ ] La exportación PDF funciona (si aplica)
- [ ] No hay errores en la consola
- [ ] El tiempo de carga es aceptable (< 5 segundos)

## Documentar Problemas

Al encontrar un problema, documentar:
1. **Página/URL:** Dónde ocurre
2. **Descripción:** Qué está mal
3. **Pasos para reproducir:** Cómo replicarlo
4. **Error en consola:** Si hay
5. **Prioridad:** P0, P1 o P2
6. **Screenshot:** Si es posible

## Próximos Pasos

Una vez que el backend esté completamente operativo:
1. Ejecutar script de validación completa
2. Navegar sistemáticamente por todas las páginas
3. Probar cada funcionalidad
4. Documentar problemas encontrados
5. Aplicar correcciones
6. Verificar que correcciones funcionan
