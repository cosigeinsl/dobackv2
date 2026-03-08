export const dobacksoftSnapshot = {
  "id": "dobacksoft",
  "name": "DobackSoft",
  "status": "Real system / first emblematic case",
  "thesis": "Sistema complejo, documentado y operativo que sirve como primera prueba real para Artificial World.",
  "generatedAt": "2026-03-08T15:56:50.385Z",
  "repoRoot": "C:\\Users\\Cosigein SL\\Desktop\\DobackSoft",
  "sourceCount": 8,
  "packageSummary": {
    "name": "DobackSoft-scripts",
    "hasWorkspaces": false,
    "scriptCount": 15,
    "dependencyCount": 29,
    "devDependencyCount": 11
  },
  "subprojects": [
    {
      "id": "root",
      "title": "Root workspace",
      "path": "package.json",
      "purpose": "Guardrails, tooling transversal y scripts de orquestacion.",
      "name": "DobackSoft-scripts",
      "private": false,
      "type": "commonjs",
      "license": "unspecified",
      "scriptCount": 15,
      "dependencyCount": 29,
      "devDependencyCount": 11,
      "sampleScripts": [
        "auth",
        "create-vehicle",
        "guardrails",
        "guardrails:scan",
        "guardrails:fix"
      ]
    },
    {
      "id": "backend",
      "title": "Backend app",
      "path": "backend/package.json",
      "purpose": "API, procesamiento, auth, Prisma y servicios de dominio.",
      "name": "dobacksoft-backend",
      "private": false,
      "type": "commonjs",
      "license": "PROPRIETARY",
      "scriptCount": 51,
      "dependencyCount": 47,
      "devDependencyCount": 23,
      "sampleScripts": [
        "dev",
        "dev:watch",
        "build",
        "start",
        "test"
      ]
    },
    {
      "id": "frontend",
      "title": "Frontend app",
      "path": "frontend/package.json",
      "purpose": "Experiencia principal de usuario, dashboards y modulos visuales.",
      "name": "DobackSoft-frontend",
      "private": true,
      "type": "module",
      "license": "unspecified",
      "scriptCount": 13,
      "dependencyCount": 63,
      "devDependencyCount": 28,
      "sampleScripts": [
        "dev",
        "build",
        "build:check",
        "lint",
        "preview"
      ]
    },
    {
      "id": "artificial-world",
      "title": "Artificial World app",
      "path": "apps/artificial-world/package.json",
      "purpose": "Spin-off inicial para World Reveal y capa de traduccion.",
      "name": "artificial-world",
      "private": true,
      "type": "module",
      "license": "unspecified",
      "scriptCount": 7,
      "dependencyCount": 2,
      "devDependencyCount": 12,
      "sampleScripts": [
        "snapshot:dobacksoft",
        "predev",
        "prebuild",
        "dev",
        "build"
      ]
    }
  ],
  "sources": [
    {
      "path": "docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md",
      "role": "vision",
      "note": "Base funcional mas coherente localizada en el repo.",
      "lines": 453,
      "firstHeading": "# 🚒 VISIÓN Y PROPUESTA: SISTEMA DE FORMACIÓN PARA VEHÍCULOS DE EMERGENCIA",
      "excerpt": "# 🚒 VISIÓN Y PROPUESTA: SISTEMA DE FORMACIÓN PARA VEHÍCULOS DE EMERGENCIA **Fecha:** 2026-01-13 **Autor:** Análisis conjunto Usuario + IA",
      "forensicExcerpt": "# 🚒 VISIÓN Y PROPUESTA: SISTEMA DE FORMACIÓN PARA VEHÍCULOS DE EMERGENCIA\n**Fecha:** 2026-01-13\n**Autor:** Análisis conjunto Usuario + IA\n**Objetivo:** Definir funcionalidad útil y práctica para la formación de conductores de emergencias\n---\n## 📊 SITUACIÓN ACTUAL\n### ✅ Lo que TENEMOS funcionando\n#### 1. **Visor Operativo** (`/formacion/visor`)",
      "forensicFragments": [
        {
          "label": "Principios de Diseño",
          "snippet": "### 🧭 Principios de Diseño\n1. **Foco en aprendizaje práctico**: Cada funcionalidad debe ayudar a **mejorar la conducción**\n2. **Flujo natural**: Visualizar → Analizar → Comparar → Guardar → Evaluar\n3. **No funcionalidades decorativas**: Solo lo que realmente se usaría en formación"
        },
        {
          "label": "P0 - CRÍTICAS",
          "snippet": "### 🟢 **P0 - CRÍTICAS** (Implementar YA)\n#### 1. **Comparador Dual de Sesiones**\n**Problema que resuelve:** Un instructor quiere mostrar dos recorridos del mismo vehículo (o diferentes) para comparar conducción buena vs mala."
        },
        {
          "label": "No funcionalidades decorativas",
          "snippet": "2. **Flujo natural**: Visualizar → Analizar → Comparar → Guardar → Evaluar\n3. **No funcionalidades decorativas**: Solo lo que realmente se usaría en formación\n4. **Datos reales**: Todo conectado a la BBDD real (GPS, estabilidad, rotativo)\n---"
        }
      ],
      "contentType": "markdown"
    },
    {
      "path": "docs/CALIDAD/CORRECCIONES-AUDITORIA-2026-03-08.md",
      "role": "audit",
      "note": "Evidencia de correcciones recientes y disciplina de verificacion.",
      "lines": 242,
      "firstHeading": "# Correcciones aplicadas — Auditoría 2026-03-08",
      "excerpt": "# Correcciones aplicadas — Auditoría 2026-03-08 **Fecha:** 2026-03-08 **Contexto:** Ciclo documentar → verificar → corregir → probar según problemas conocidos en PROMPT_AGENTE_CURSOR.md",
      "forensicExcerpt": "# Correcciones aplicadas — Auditoría 2026-03-08\n**Fecha:** 2026-03-08\n**Contexto:** Ciclo documentar → verificar → corregir → probar según problemas conocidos en PROMPT_AGENTE_CURSOR.md\n---\n## 1. Verificación realizada\nSe verificó el estado de los problemas documentados en auditorías recientes:\n| Problema | Estado verificado | Acción |\n|----------|-------------------|--------|",
      "forensicFragments": [
        {
          "label": "Verificación realizada",
          "snippet": "## 1. Verificación realizada\nSe verificó el estado de los problemas documentados en auditorías recientes:\n| Problema | Estado verificado | Acción |"
        },
        {
          "label": "Refactor TrainingFireRescueSimulatorPage",
          "snippet": "## 5. Refactor TrainingFireRescueSimulatorPage (2026-03-08)\n**Problema:** Componente >300 líneas (960 líneas).\n**Solución:** Extracción modular en `frontend/src/pages/training/fireSimulator/`:"
        },
        {
          "label": "Build y compilación",
          "snippet": "## 3. Build y compilación\n| Ámbito | Resultado |\n|-------|-----------|\n| Backend `npm run build` | ✅ OK (tsc sin errores) |"
        }
      ],
      "contentType": "markdown"
    },
    {
      "path": "frontend/src/pages/training/TrainingFireRescueSimulatorPage.tsx",
      "role": "ui",
      "note": "Experiencia tactica ya implementada con lenguaje visual propio.",
      "lines": 268,
      "firstHeading": "import React from 'react';",
      "excerpt": "import React from 'react'; import Box from '@mui/material/Box'; import Button from '@mui/material/Button';",
      "forensicExcerpt": "import React from 'react';\nimport Box from '@mui/material/Box';\nimport Button from '@mui/material/Button';\nimport Chip from '@mui/material/Chip';\nimport Divider from '@mui/material/Divider';\nimport LinearProgress from '@mui/material/LinearProgress';\nimport Paper from '@mui/material/Paper';\nimport Stack from '@mui/material/Stack';",
      "forensicFragments": [
        {
          "label": "Minijuego profesional de intervención y estabilidad",
          "snippet": "<Typography variant=\"h5\" sx={{ fontWeight: 700, color: designTokens.palette.primary.main }}>\nMinijuego profesional de intervención y estabilidad\n</Typography>\n<Typography variant=\"body2\" sx={{ mt: 0.75, color: 'text.secondary', maxWidth: 920 }}>\nSimulación 2D con tablero fijo de 512x512, misión de llegada a incendio, riesgo real de vuelco,\npenalización por conducción agresiva y gestión de flota con compras y mejoras."
        },
        {
          "label": "Teatro de operaciones",
          "snippet": "<Typography variant=\"subtitle1\" sx={{ fontWeight: 700, color: designTokens.palette.primary.main }}>\nTeatro de operaciones\n</Typography>\n<Chip icon={<LocalFireDepartmentIcon />} label=\"Objetivo: llegar al incendio sin volcar\" color=\"error\" variant=\"outlined\" />\n</Stack>\n<Box"
        },
        {
          "label": "Métricas dinámicas",
          "snippet": "<Typography variant=\"subtitle1\" sx={{ fontWeight: 700, color: designTokens.palette.primary.main }}>\nMétricas dinámicas\n</Typography>\n<Stack spacing={1.5} sx={{ mt: 1.5 }}>\n<MetricRow label=\"Velocidad\" value={`${simulation.speed.toFixed(1)} m/s`} />\n<MetricRow label=\"Aceleración lateral\" value={`${dynamicMetrics.lateralAcceleration.toFixed(2)} m/s²`} />"
        }
      ],
      "contentType": "code"
    },
    {
      "path": "frontend/src/pages/training/RolloverSimulationPage.tsx",
      "role": "ui",
      "note": "Visualizacion telemetrica y narrativa reutilizable para la capa publica.",
      "lines": 484,
      "firstHeading": "import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';",
      "excerpt": "import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'; import Box from '@mui/material/Box'; import Button from '@mui/material/Button';",
      "forensicExcerpt": "import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';\nimport Box from '@mui/material/Box';\nimport Button from '@mui/material/Button';\nimport Chip from '@mui/material/Chip';\nimport Paper from '@mui/material/Paper';\nimport Slider from '@mui/material/Slider';\nimport Stack from '@mui/material/Stack';\nimport Typography from '@mui/material/Typography';",
      "forensicFragments": [
        {
          "label": "Simulación dinámica de vuelco",
          "snippet": "<Typography variant=\"h5\" sx={{ fontWeight: 700, color: '#f8fafc' }}>\nSimulación dinámica de vuelco – Camión de bomberos\n</Typography>\n<Typography variant=\"body2\" sx={{ mt: 0.75, color: '#94a3b8', maxWidth: 720 }}>\nModelo físico 10 Hz · R=25m · SSF=0.78 · Visualización en tiempo real\n</Typography>"
        },
        {
          "label": "Telemetría Doback",
          "snippet": "<Typography variant=\"subtitle1\" sx={{ fontWeight: 700, color: '#f8fafc', mb: 1.5 }}>\nTelemetría Doback\n</Typography>\n<HUDGauges current={current} />\n<Box sx={{ mt: 2, p: 1.5, bgcolor: 'rgba(15,23,42,0.6)', borderRadius: 1, border: '1px solid rgba(71,85,105,0.4)' }}>\n<Typography variant=\"caption\" sx={{ fontWeight: 600, color: '#64748b' }}>"
        },
        {
          "label": "Evolución temporal",
          "snippet": "<Typography variant=\"subtitle2\" sx={{ fontWeight: 700, mb: 1, color: '#f8fafc' }}>\nEvolución temporal (20 s)\n</Typography>\n<MiniChart data={data} currentIndex={currentIndex} />\n</Paper>\n</Stack>"
        }
      ],
      "contentType": "code"
    },
    {
      "path": "docs/ROADMAP-FUNCIONALIDADES-FUTURAS.md",
      "role": "roadmap",
      "note": "Confirma que lo 3D es diferenciador, pero no primer valor de producto.",
      "lines": 881,
      "firstHeading": "# 🚀 ROADMAP DE FUNCIONALIDADES FUTURAS - DOBACKSOFT",
      "excerpt": "# 🚀 ROADMAP DE FUNCIONALIDADES FUTURAS - DOBACKSOFT **Fecha:** 2026-01-15 **Versión:** 1.0",
      "forensicExcerpt": "# 🚀 ROADMAP DE FUNCIONALIDADES FUTURAS - DOBACKSOFT\n**Fecha:** 2026-01-15\n**Versión:** 1.0\n**Tipo:** Propuesta Estratégica\n**Basado en:** Análisis completo del sistema, auditorías, TODOs y gaps identificados\n---\n## 📋 ÍNDICE\n1. [METODOLOGÍA DE PRIORIZACIÓN](#1-metodología-de-priorización)",
      "forensicFragments": [
        {
          "label": "P2.1: Simulador 3D de Conducción",
          "snippet": "### 🟢 P2.1: Simulador 3D de Conducción\n**Problema Identificado:**\n- Formación requiere sesiones reales\n- Riesgo durante formación"
        },
        {
          "label": "Marketing potente",
          "snippet": "- Reduce costes de formación\n- Marketing potente\n---\n### 🟢 P2.2: Análisis de Fatiga del Conductor"
        },
        {
          "label": "Impacto:** 🟢 Bajo",
          "snippet": "**Impacto:** 🟢 Bajo (pero diferenciador)\n**Esfuerzo:** 🔴 Alto (6-8 semanas)\n**Alineación:** ❌ Baja (nueva tecnología, Three.js)\n**Implementación:**"
        }
      ],
      "contentType": "markdown"
    },
    {
      "path": "backend/src/routes/mapRoutes.ts",
      "role": "technical",
      "note": "Ruta backend protegida que refleja seguridad, generacion de mapas y manejo de errores.",
      "lines": 219,
      "firstHeading": "import { Router } from 'express';",
      "excerpt": "import { Router } from 'express'; import fs from 'fs'; import path from 'path';",
      "forensicExcerpt": "import { Router } from 'express';\nimport fs from 'fs';\nimport path from 'path';\n// eslint-disable-next-line @typescript-eslint/ban-ts-comment\n// @ts-ignore node-fetch types\nimport { authenticate } from '../middleware/auth';\nimport { requireOrg } from '../middleware/requireOrg';\nimport { PuppeteerMapService } from '../services/puppeteerMapService';",
      "forensicFragments": [
        {
          "label": "router.get('/static-image'",
          "snippet": "*/\nrouter.get('/static-image', authenticate, requireOrg, async (req, res) => {\ntry {\nconst lat = parseFloat(req.query.lat as string);\nconst lon = parseFloat(req.query.lon as string);\nconst zoom = parseInt(req.query.zoom as string, 10) || 13;"
        },
        {
          "label": "authenticate, requireOrg",
          "snippet": "*/\nrouter.get('/static-image', authenticate, requireOrg, async (req, res) => {\ntry {\nconst lat = parseFloat(req.query.lat as string);\nconst lon = parseFloat(req.query.lon as string);\nconst zoom = parseInt(req.query.zoom as string, 10) || 13;"
        },
        {
          "label": "logger.error('Mapa estatico: buffer invalido o vacio'",
          "snippet": "if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {\nlogger.error('Mapa estatico: buffer invalido o vacio', {\nisBuffer: Buffer.isBuffer(imageBuffer),\nlength: imageBuffer?.length\n});\nreturn res.status(500).json({"
        }
      ],
      "contentType": "code"
    },
    {
      "path": "backend/src/config/database.ts",
      "role": "technical",
      "note": "Capa de conexion y health check que muestra la base operativa del backend.",
      "lines": 89,
      "firstHeading": "import { Pool, PoolConfig } from 'pg';",
      "excerpt": "import { Pool, PoolConfig } from 'pg'; import { logger } from '../utils/logger'; import { config } from './env';",
      "forensicExcerpt": "import { Pool, PoolConfig } from 'pg';\nimport { logger } from '../utils/logger';\nimport { config } from './env';\nconst poolConfig: PoolConfig = {\nconnectionString: config.database.url,\nmax: 20,\nidleTimeoutMillis: 30000,\nconnectionTimeoutMillis: 2000",
      "forensicFragments": [
        {
          "label": "connectionString: config.database.url",
          "snippet": "const poolConfig: PoolConfig = {\nconnectionString: config.database.url,\nmax: 20,\nidleTimeoutMillis: 30000,\nconnectionTimeoutMillis: 2000\n};"
        },
        {
          "label": "Database connection verified",
          "snippet": "await pool.query('SELECT 1');\nlogger.info('Database connection verified');\n} catch (error) {\nlogger.error('Failed to connect to database', { error });\nthrow error;\n}"
        },
        {
          "label": "Database health check failed",
          "snippet": "} catch (error) {\nlogger.error('Database health check failed', {\nerror: error instanceof Error ? error.message : 'Unknown error',\nstack: error instanceof Error ? error.stack : undefined\n});\nreturn false;"
        }
      ],
      "contentType": "code"
    },
    {
      "path": "scripts/ejecutar-auditoria-bbdd.ps1",
      "role": "ops",
      "note": "Automatizacion real de auditoria BBDD conectada con disciplina operativa del repo.",
      "lines": 43,
      "firstHeading": "# Ejecutar auditoría BBDD completa - Pre-producción",
      "excerpt": "# Ejecutar auditoría BBDD completa - Pre-producción # Ejecuta todos los scripts de auditoría y muestra resumen. # Uso: .\\scripts\\ejecutar-auditoria-bbdd.ps1",
      "forensicExcerpt": "# Ejecutar auditoría BBDD completa - Pre-producción\n# Ejecuta todos los scripts de auditoría y muestra resumen.\n# Uso: .\\scripts\\ejecutar-auditoria-bbdd.ps1\n$ErrorActionPreference = \"Stop\"\n$backendDir = Join-Path $PSScriptRoot \"..\\backend\"\nWrite-Host \"=== Auditoría BBDD DobackSoft ===\" -ForegroundColor Cyan\nWrite-Host \"\"\n# 1. Auditoría completa",
      "forensicFragments": [
        {
          "label": "audit:bbdd-completa",
          "snippet": "# 1. Auditoría completa\nWrite-Host \"1. audit:bbdd-completa\" -ForegroundColor Yellow\nPush-Location $backendDir\ntry {\nnpm run audit:bbdd-completa\n} finally {"
        },
        {
          "label": "audit:schema-consistency",
          "snippet": "# 2. Schema consistency\nWrite-Host \"2. audit:schema-consistency\" -ForegroundColor Yellow\nPush-Location $backendDir\ntry {\nnpm run audit:schema-consistency\n} finally {"
        },
        {
          "label": "AUDITORIA-BBDD-PRE-PRODUCCION-2026-02-10.md",
          "snippet": "Write-Host \"=== Auditoría completada ===\" -ForegroundColor Cyan\nWrite-Host \"Informe: docs\\04-auditorias\\AUDITORIA-BBDD-PRE-PRODUCCION-2026-02-10.md\""
        }
      ],
      "contentType": "other"
    }
  ],
  "domains": [
    {
      "id": "backend",
      "title": "Backend",
      "path": "backend/src",
      "kind": "code",
      "note": "Servicios, rutas, middleware y logica de negocio.",
      "fileCount": 847,
      "topExtensions": [
        ".ts:785",
        ".json:31",
        ".md:20"
      ]
    },
    {
      "id": "frontend",
      "title": "Frontend",
      "path": "frontend/src",
      "kind": "code",
      "note": "Paginas, componentes y experiencia principal del producto.",
      "fileCount": 801,
      "topExtensions": [
        ".tsx:450",
        ".ts:310",
        ".css:25"
      ]
    },
    {
      "id": "docs",
      "title": "Docs",
      "path": "docs",
      "kind": "docs",
      "note": "Vision, SSOT, auditorias y guias operativas.",
      "fileCount": 1821,
      "topExtensions": [
        ".md:1444",
        ".png:106",
        ".ts:82"
      ]
    },
    {
      "id": "scripts",
      "title": "Scripts",
      "path": "scripts",
      "kind": "action",
      "note": "Automatizacion, analisis, testing y utilidades de soporte.",
      "fileCount": 547,
      "topExtensions": [
        ".ps1:157",
        ".ts:109",
        ".js:107"
      ]
    },
    {
      "id": "training",
      "title": "Training",
      "path": "frontend/src/pages/training",
      "kind": "decision",
      "note": "Experiencias visuales y simuladores reutilizables para la entrada publica.",
      "fileCount": 28,
      "topExtensions": [
        ".tsx:22",
        ".ts:5",
        ".md:1"
      ]
    }
  ],
  "derivedSignals": [
    {
      "title": "Complejidad documental alta",
      "kind": "risk",
      "detail": "El repositorio contiene 1821 archivos en docs. La capa de traduccion no es opcional si se quiere comprension rapida.",
      "evidence": "docs · .md:1444, .png:106, .ts:82"
    },
    {
      "title": "Existe ya una semilla visual reutilizable",
      "kind": "strength",
      "detail": "Training aporta 28 archivos y varias piezas de simulacion listas para inspirar la puerta publica.",
      "evidence": "frontend/src/pages/training"
    },
    {
      "title": "Backend con superficie operativa muy amplia",
      "kind": "risk",
      "detail": "El backend expone 51 scripts y 47 dependencias. Hace falta una traduccion de capas para no expertos.",
      "evidence": "backend/package.json"
    },
    {
      "title": "Artificial World sigue ligero y enfocado",
      "kind": "strength",
      "detail": "El nuevo workspace mantiene una base minima, lo que ayuda a iterar rapido sin cargar complejidad innecesaria en la fase inicial.",
      "evidence": "apps/artificial-world/package.json"
    }
  ],
  "derivedContradictions": [
    {
      "title": "Artificial World nacio como proyecto hermano demo",
      "severity": "high",
      "detail": "La referencia historica lo coloca como proyecto hermano con demo Fire Simulator, no como producto ya definido. Necesita SSOT propio y forma publica clara.",
      "evidence": "docs/00-INICIO/PROMPT_AGENTE_CURSOR.md"
    },
    {
      "title": "La vision exige utilidad real desde la primera capa",
      "severity": "medium",
      "detail": "La base funcional del repo ya deja claro que lo decorativo no basta. La puerta publica debe desembocar en mapa, historia y accion real.",
      "evidence": "docs/VISION_FORMACION_VEHICULOS_EMERGENCIA.md"
    },
    {
      "title": "Lo 3D es diferenciador, pero no primer valor del roadmap",
      "severity": "medium",
      "detail": "El propio roadmap marca el simulador 3D como potente para marketing, pero tardio y costoso para el valor inicial. Eso obliga a separar puerta visual y nucleo del MVP.",
      "evidence": "docs/ROADMAP-FUNCIONALIDADES-FUTURAS.md"
    },
    {
      "title": "Multiples apps sin workspaces declarados",
      "severity": "medium",
      "detail": "El repo ya funciona como sistema multi-app, pero la raiz no declara workspaces. La complejidad estructural crece mas rapido que su contrato de organizacion.",
      "evidence": "package.json raiz + package.json de backend/frontend/apps/artificial-world"
    },
    {
      "title": "La realidad visual del training ya adelanta parte del futuro",
      "severity": "low",
      "detail": "Aunque el roadmap empuja el simulador 3D a una fase tardia, el repo ya contiene piezas visuales y telemetricas que reducen la distancia entre vision y producto.",
      "evidence": "frontend/src/pages/training/TrainingFireRescueSimulatorPage.tsx + frontend/src/pages/training/RolloverSimulationPage.tsx"
    }
  ],
  "surfaceComparisons": [
    {
      "id": "backend-frontend",
      "left": "Backend app",
      "right": "Frontend app",
      "kind": "bridge",
      "title": "Operacion backend frente a riqueza de interfaz",
      "detail": "El backend concentra 51 scripts y 47 dependencias; el frontend concentra 63 dependencias y la mayor parte de la experiencia visible.",
      "recommendation": "La siguiente comparacion seria debe unir rutas, servicios y procesos del backend con pantallas y decisiones del frontend.",
      "evidence": "backend/package.json + frontend/package.json"
    },
    {
      "id": "frontend-artificial-world",
      "left": "Frontend app",
      "right": "Artificial World app",
      "kind": "alignment",
      "title": "Compresion de complejidad en la capa traductora",
      "detail": "El frontend principal opera con 63 dependencias, mientras Artificial World se mantiene en 2. Eso confirma que la capa nueva esta actuando como traductor ligero, no como clon del producto.",
      "recommendation": "Mantener Artificial World ligero y usarlo para explicar el sistema, no para duplicar la aplicacion principal.",
      "evidence": "frontend/package.json + apps/artificial-world/package.json"
    },
    {
      "id": "root-multiapp",
      "left": "Root workspace",
      "right": "Multi-app reality",
      "kind": "gap",
      "title": "La raiz no declara todavia la realidad multi-app",
      "detail": "La raiz coordina 4 superficies operativas, pero no declara workspaces. La realidad del sistema crece mas rapido que su contrato estructural.",
      "recommendation": "Cerrar este hueco estructural antes de escalar a comparaciones entre repositorios externos.",
      "evidence": "package.json raiz + subproyectos detectados"
    }
  ],
  "referenceProfile": {
    "id": "auditable-product-spine-v1",
    "title": "Auditable Product Spine v1",
    "thesis": "Perfil de referencia interno para productos traducibles: capa ligera, fuentes reales suficientes, puerta visual reutilizable y contrato estructural claro."
  },
  "referenceComparisons": [
    {
      "id": "reference-structure-contract",
      "title": "Contrato estructural del sistema",
      "kind": "gap",
      "actual": "La raiz todavia no declara workspaces pese a operar varias superficies.",
      "target": "El perfil de referencia exige contrato estructural explicito cuando el sistema ya funciona como multi-app.",
      "recommendation": "Declarar workspaces o un contrato equivalente antes de escalar la comparacion fuera del repo.",
      "evidence": "package.json raiz"
    },
    {
      "id": "reference-translator-lightness",
      "title": "Ligereza de la capa traductora",
      "kind": "alignment",
      "actual": "Artificial World opera con 2 dependencias y 7 scripts.",
      "target": "El perfil de referencia espera una capa traductora ligera, facil de iterar y separada del producto principal.",
      "recommendation": "Mantener esta ligereza mientras aumentan las capacidades comparativas.",
      "evidence": "apps/artificial-world/package.json"
    },
    {
      "id": "reference-source-mass",
      "title": "Masa documental suficiente para traduccion",
      "kind": "alignment",
      "actual": "DobackSoft expone 1821 archivos en docs para alimentar lectura y contraste.",
      "target": "El perfil de referencia necesita suficiente masa documental para que World Reveal traduzca sin depender solo del codigo.",
      "recommendation": "Aprovechar esta masa documental para comparaciones semanticas mas finas.",
      "evidence": "docs"
    },
    {
      "id": "reference-visual-door",
      "title": "Puerta visual reutilizable",
      "kind": "alignment",
      "actual": "La superficie training aporta 28 archivos reutilizables como puerta visual.",
      "target": "El perfil de referencia busca una entrada publica con identidad, pero subordinada a la comprension del sistema.",
      "recommendation": "Seguir usando training como semilla visual sin convertirlo en el nucleo del producto.",
      "evidence": "frontend/src/pages/training"
    }
  ],
  "referenceRepos": [
    {
      "id": "dcpesses-vite-react-ts-gh",
      "title": "dcpesses/vite-react-ts-gh",
      "repoUrl": "https://github.com/dcpesses/vite-react-ts-gh",
      "capturedAt": "2026-03-08T00:00:00.000Z",
      "thesis": "Starter publico de React 19 + Redux + TypeScript + Vite con CI, hooks y cobertura, usado aqui como referencia real de frontend mas opinionado y automatizado.",
      "provenance": {
        "repository": "https://github.com/dcpesses/vite-react-ts-gh",
        "packageJson": "https://raw.githubusercontent.com/dcpesses/vite-react-ts-gh/main/package.json",
        "readme": "https://raw.githubusercontent.com/dcpesses/vite-react-ts-gh/main/README.md"
      },
      "packageSummary": {
        "name": "vite-react-ts-gh",
        "scriptCount": 10,
        "dependencyCount": 5,
        "devDependencyCount": 27,
        "type": "module"
      },
      "signals": {
        "hasLint": true,
        "hasTests": true,
        "hasCoverage": true,
        "hasGitHooks": true,
        "hasCommitlint": true,
        "hasGithubActions": true,
        "hasFolderStructureGuide": false,
        "featureCount": 12
      }
    },
    {
      "id": "okradze-vite-react",
      "title": "okradze/vite-react",
      "repoUrl": "https://github.com/okradze/vite-react",
      "capturedAt": "2026-03-08T00:00:00.000Z",
      "thesis": "Starter publico y ligero de React + TypeScript + Vite, usado aqui como referencia real de una capa frontend moderna, documentada y operable.",
      "provenance": {
        "repository": "https://github.com/okradze/vite-react",
        "packageJson": "https://raw.githubusercontent.com/okradze/vite-react/master/package.json",
        "readme": "https://raw.githubusercontent.com/okradze/vite-react/master/README.md"
      },
      "packageSummary": {
        "name": "react-vite-boilerplate",
        "scriptCount": 9,
        "dependencyCount": 4,
        "devDependencyCount": 27,
        "type": "module"
      },
      "signals": {
        "hasLint": true,
        "hasTests": true,
        "hasCoverage": true,
        "hasGitHooks": true,
        "hasCommitlint": true,
        "hasGithubActions": true,
        "hasFolderStructureGuide": true,
        "featureCount": 11
      }
    }
  ],
  "referenceRepoComparisons": [
    {
      "referenceRepoId": "dcpesses-vite-react-ts-gh",
      "id": "repo-frontend-richness",
      "title": "Frontend principal frente a starter moderno",
      "kind": "bridge",
      "actual": "DobackSoft frontend usa 63 dependencias frente a 5 en dcpesses/vite-react-ts-gh.",
      "target": "El repo de referencia representa una base frontend ligera, moderna y fuertemente estandarizada.",
      "recommendation": "Usar Artificial World para traducir por que DobackSoft necesita mas capas que un starter, sin perder legibilidad.",
      "evidence": "frontend/package.json + https://raw.githubusercontent.com/dcpesses/vite-react-ts-gh/main/package.json"
    },
    {
      "referenceRepoId": "dcpesses-vite-react-ts-gh",
      "id": "repo-quality-tooling",
      "title": "Herramientas de calidad frente a referencia publica",
      "kind": "alignment",
      "actual": "La referencia publica declara lint, tests, coverage, git hooks, commitlint y GitHub Actions como stack base.",
      "target": "La comparacion real debe usar referencias que explican su disciplina operativa de forma publica y trazable.",
      "recommendation": "DobackSoft ya debe compararse tambien por guardrails, no solo por volumen de codigo o interfaces.",
      "evidence": "https://raw.githubusercontent.com/dcpesses/vite-react-ts-gh/main/README.md + https://raw.githubusercontent.com/dcpesses/vite-react-ts-gh/main/package.json"
    },
    {
      "referenceRepoId": "dcpesses-vite-react-ts-gh",
      "id": "repo-doc-mass-vs-starter",
      "title": "Sistema documentado frente a starter documentado",
      "kind": "bridge",
      "actual": "DobackSoft expone 1821 archivos documentales, mientras la referencia organiza 12 rasgos publicos clave.",
      "target": "Una referencia ligera sirve para mostrar contraste entre sistema operativo complejo y starter entendible.",
      "recommendation": "Usar el contraste para explicar por que DobackSoft necesita traduccion y no solo documentacion dispersa.",
      "evidence": "docs + https://raw.githubusercontent.com/dcpesses/vite-react-ts-gh/main/README.md"
    },
    {
      "referenceRepoId": "dcpesses-vite-react-ts-gh",
      "id": "repo-visual-door-vs-starter",
      "title": "Puerta visual propia frente a starter sin capa narrativa",
      "kind": "alignment",
      "actual": "DobackSoft ya tiene 28 archivos en training, mientras la referencia publica prioriza estructura y tooling sobre entrada narrativa.",
      "target": "Artificial World debe poder comparar no solo stacks, sino tambien la distancia entre un starter y un sistema con puerta visual propia.",
      "recommendation": "Explotar esta ventaja narrativa sin perder la disciplina de un starter bien curado.",
      "evidence": "frontend/src/pages/training + https://raw.githubusercontent.com/dcpesses/vite-react-ts-gh/main/README.md"
    },
    {
      "referenceRepoId": "okradze-vite-react",
      "id": "repo-frontend-richness",
      "title": "Frontend principal frente a starter moderno",
      "kind": "bridge",
      "actual": "DobackSoft frontend usa 63 dependencias frente a 4 en okradze/vite-react.",
      "target": "El repo de referencia representa una base frontend ligera, moderna y fuertemente estandarizada.",
      "recommendation": "Usar Artificial World para traducir por que DobackSoft necesita mas capas que un starter, sin perder legibilidad.",
      "evidence": "frontend/package.json + https://raw.githubusercontent.com/okradze/vite-react/master/package.json"
    },
    {
      "referenceRepoId": "okradze-vite-react",
      "id": "repo-quality-tooling",
      "title": "Herramientas de calidad frente a referencia publica",
      "kind": "alignment",
      "actual": "La referencia publica declara lint, tests, coverage, git hooks, commitlint y GitHub Actions como stack base.",
      "target": "La comparacion real debe usar referencias que explican su disciplina operativa de forma publica y trazable.",
      "recommendation": "DobackSoft ya debe compararse tambien por guardrails, no solo por volumen de codigo o interfaces.",
      "evidence": "https://raw.githubusercontent.com/okradze/vite-react/master/README.md + https://raw.githubusercontent.com/okradze/vite-react/master/package.json"
    },
    {
      "referenceRepoId": "okradze-vite-react",
      "id": "repo-doc-mass-vs-starter",
      "title": "Sistema documentado frente a starter documentado",
      "kind": "bridge",
      "actual": "DobackSoft expone 1821 archivos documentales, mientras la referencia organiza 11 rasgos publicos clave.",
      "target": "Una referencia ligera sirve para mostrar contraste entre sistema operativo complejo y starter entendible.",
      "recommendation": "Usar el contraste para explicar por que DobackSoft necesita traduccion y no solo documentacion dispersa.",
      "evidence": "docs + https://raw.githubusercontent.com/okradze/vite-react/master/README.md"
    },
    {
      "referenceRepoId": "okradze-vite-react",
      "id": "repo-visual-door-vs-starter",
      "title": "Puerta visual propia frente a starter sin capa narrativa",
      "kind": "alignment",
      "actual": "DobackSoft ya tiene 28 archivos en training, mientras la referencia publica prioriza estructura y tooling sobre entrada narrativa.",
      "target": "Artificial World debe poder comparar no solo stacks, sino tambien la distancia entre un starter y un sistema con puerta visual propia.",
      "recommendation": "Explotar esta ventaja narrativa sin perder la disciplina de un starter bien curado.",
      "evidence": "frontend/src/pages/training + https://raw.githubusercontent.com/okradze/vite-react/master/README.md"
    }
  ]
} as const;
