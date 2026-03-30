# DobackSoft — Ecosistema Completo

## ¿Qué es esto?

Eres **empleado de DobackSoft** y necesitas entender cómo funciona el sistema. Esto te lo explico **como si no supieras nada de código**.

---

## 🔰 El Motor: DobackSoft

**DobackSoft** es el programa principal. Es como el **corazón** del sistema.

- Conduce un camión de bomberos
- Gestiona rutas, emergencias, conductores
- Control total de la flota

---

## 🏫 La Autoescuela: Training

**Training** es la **autoescuela** integrada. Sirve para:

- Capacitar nuevos conductores
- Exámenes teóricos y prácticos
- Seguimiento del progreso

**Funciona junto con DobackSoft** — un conductor puede practicar antes de conducir en el sistema real.

---

## 🧠 El Cerebro: cosigein-core

**cosigein-core** es la **base de conocimiento con IA**. Es como tener un **empleado virtual** que:

- **Sabe TODO** sobre DobackSoft y Training
- **Responde preguntas** en español, con fuentes
- **Busca documentos** en Google Drive, GitHub, Notion
- **Crea tareas** en Trello automáticamente

**¿Para qué sirve?** Si tienes una duda técnica, le preguntas a la IA y te responde citando los documentos originales.

---

## 🔗 ¿Cómo se conectan?

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   DobackSoft   │────▶│    Training     │────▶│ cosigein-core  │
│    (Motor)     │     │  (Autoescuela) │     │   (Cerebro)    │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

1. **DobackSoft** hace el trabajo real
2. **Training** forma a los usuarios
3. **cosigein-core** responde dudas y guarda conocimiento

---

## 🚀 ¿Cómo empiezas?

### Opción 1: Con un comando (recomendado)

```bash
# En tu terminal
./iniciar.sh
```

Esto:
1. Clona el repositorio
2. Instala todo lo necesario
3. Te explica qué hacer
4. Crea una rama con tu nombre

### Opción 2: Manual

1. Clona: `git clone https://github.com/hermoso92/dobackv2`
2. Entra: `cd dobackv2`
3. Instala: `npm install`
4. Ejecuta: `docker compose up -d`

---

## ❓ ¿Tienes dudas?

**Pregunta a la IA** (cosigein-core):

1. Entra a la interfaz web
2. Escribe tu pregunta en español
3. La IA responde citing documentos

Ejemplos:
- "¿Cómo añado un nuevo conductor?"
- "¿Qué hacer si falla el login?"
- "¿Dónde está la documentación de la API?"

---

## 🐛 ¿Encontraste un problema?

**No lo arregles tú solo** — usa el sistema de auditoría:

1. Crea una rama: `git checkout -b tu-nombre/fix-descripcion`
2. Explícanos el problema
3. Nosotros lo revisamos y arreglamos

---

## 📞 ¿Necesitas ayuda?

- **Dudas técnicas** → pregunta a cosigein-core
- **Problemas con el código** → crea un issue en GitHub
- **Preguntas sobre el negocio** → pregunta a tu jefe

---

## Resumen rápido

| Componente | Función | Para quién |
|------------|---------|------------|
| DobackSoft | Programa principal | Conductores, admins |
| Training | Autoescuela | Aprendices |
| cosigein-core | Base de conocimiento IA | Todos |

**Tu primer paso**: ejecuta `./iniciar.sh` y sigue las instrucciones.
