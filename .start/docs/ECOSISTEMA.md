# DobackSoft — Ecosistema Completo

## Introducción

Eres **empleado de DobackSoft**. Esto te explica **todo lo que necesitas saber** para empezar a trabajar, como si no supieras nada de tecnología.

---

## ¿Qué es DobackSoft?

**DobackSoft** es el programa principal de la empresa. Es como el **corazón** del sistema.

### ¿Qué hace?
- Conduce un camión de bomberos virtual
- Gestiona rutas, emergencias, conductores
- Controla la flota de vehículos

### ¿Para quién es?
- **Conductores** — usan el programa para trabajar
- **Administradores** — gestionan todo
- **Técnicos** — mantienen el sistema

---

## Los 3 Componentes del Ecosistema

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   DobackSoft    │     │    Training     │     │ cosigein-core   │
│    (Motor)      │     │  (Autoescuela)  │     │    (Cerebro)    │
├─────────────────┤     ├─────────────────┤     ├─────────────────┤
│ Programa        │     │ Autoescuela     │     │ IA que sabe     │
│ principal       │     │ para conductores│     │ TODO del sistema│
│                 │     │                 │     │                 │
│ DobackSoft Now │     │ Exámenes        │     │ Responde        │
│ (app móvil)    │     │ teóricos        │     │ preguntas       │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

---

## 1. DobackSoft (Motor)

### Versiones
| Versión | Descripción |
|---------|-------------|
| **Web** | Programa en el navegador (principal) |
| **DobackSoft Now** | App para el móvil (iOS/Android) |

### Cómo acceder
1. Ve a `http://localhost:3000`
2. Ingresa tu usuario y contraseña
3. ¡Listo!

---

## 2. Training (Autoescuela)

**Training** es la **autoescuela** integrada. Sirve para:

- 🎓 Capacitar nuevos conductores
- 📝 Exámenes teóricos y prácticos
- 📊 Seguimiento del progreso

### ¿Por qué existe?
Un conductor no puede trabajar en DobackSoft sin antes pasar los exámenes en Training. Así aseguramos que todos saben lo que hacen.

---

## 3. cosigein-core (Cerebro)

**cosigein-core** es la **base de conocimiento con IA**. Es como tener un **empleado virtual** que nunca se equivoca.

### ¿Qué hace?
- ✅ **Responde preguntas** en español
- ✅ **Busca documentos** en Google Drive, GitHub, Notion
- ✅ **Crea tareas** en Trello automáticamente
- ✅ **Cita las fuentes** (te dice de dónde sació la información)

### ¿Cómo le preguntas?
1. Entra a la interfaz web de cosigein-core
2. Escribe tu pregunta en español
3. La IA responde citando documentos

### Ejemplos de preguntas:
- "¿Cómo añado un nuevo conductor?"
- "¿Qué hacer si falla el login?"
- "¿Dónde está la documentación de la API?"
- "¿Cómo funciona el módulo de Training?"

---

## Estructura del Proyecto

```
dobackv2/
├── backend/          # Servidor (lógica)
├── frontend/         # Interfaz web
├── dobacksoft-app/   # App móvil (iOS)
├── database/         # Migraciones de BBDD
├── prisma/          # Modelo de datos
├── cosigein-core/   # IA de conocimiento
└── .start/          # Scripts de inicio
```

---

## Cómo empezar (en 5 minutos)

### Windows
```powershell
.\.start\scripts\iniciar-windows.ps1
```

### Mac/Linux
```bash
bash .start/scripts/iniciar-mac.sh
```

### Lo que hace el script:
1. ✅ Verifica que tienes Git, Docker, Node.js
2. ✅ Configura tu nombre en Git
3. ✅ Instala las dependencias
4. ✅ Prepara la base de datos
5. ✅ Inicia todos los servicios
6. ✅ Crea una rama con tu nombre

---

## La Base de Datos (BBDD)

### ¿Qué es?
Es donde se guarda **toda la información**: conductores, vehículos, rutas, exámenes, etc.

### ¿Cómo verla?
Usa **PGAdmin** (incluido en Docker):

1. Abre `http://localhost:5050`
2. Usuario: `admin@dobacksoft.com`
3. Contraseña: `admin123`
4. Conecta al servidor `dobacksoft`

### ¿Cómo importar datos?
1. Ve a `.start/backups/`
2. Elige un archivo `.sql`
3. En PGAdmin: Click derecho en BBDD → Restore

---

## ¿Encontraste un problema?

**¡No lo arregles tú solo!** Sigue estos pasos:

### Opción 1: Crear rama de auditoría
```bash
# Ejecuta el script de auditoría
.\.start\scripts\auditoria-equipo.ps1   # Windows
bash .start/scripts/auditoria-equipo.sh  # Mac/Linux
```

### Opción 2: Crear issue en GitHub
1. Ve a GitHub
2. Crea un issue describiendo el problema
3. Asigna a alguien del equipo

---

## Resumen Rápido

| Componente | Función | Acceso |
|------------|---------|--------|
| DobackSoft | Programa principal | localhost:3000 |
| Training | Autoescuela | localhost:3000/training |
| cosigein-core | IA conocimiento | localhost:8501 |
| PGAdmin | Base de datos | localhost:5050 |

---

## ¿Necesitas ayuda?

| Problema | Qué hacer |
|----------|-----------|
| No funciona Docker | Reinicia Docker Desktop |
| No carga la página | Ejecuta `docker compose logs` |
| Dudas técnicas | Pregunta a cosigein-core |
| Error en código | Crea un issue en GitHub |
| Pregunta de negocio | Habla con tu jefe |

---

## Tu Primer Día

1. ✅ Ejecuta el script de inicio
2. ✅ Abre localhost:3000
3. ✅ Lee este documento
4. ✅ Explora el código en `/src`
5. ✅ Pregunta a cosigein-core si tienes dudas
6. ✅ Crea tu primera rama: `git checkout -b tu-nombre/fix-descripcion`

---

**¿Listo? Ejecuta el script y ponte a trabajar.** 🚀
