# Guía para Empleados: Setup Completo y Auditoría

Este documento contiene los prompts que debes ejecutar para verificar que podés configurar todo el entorno DobackSoft desde cero y ejecutar una auditoría completa.

---

## 🎯 Objetivo

Al final de este proceso habrás:
1. ✅ Clonado el repositorio desde cero
2. ✅ Levantar toda la infraestructura (Docker)
3. ✅ Configurado backend y frontend
4. ✅ Ejecutado la auditoría técnica completa
5. ✅ Creado una rama con tus cambios

---

## 📋 REQUISITOS PREVIOS

Asegurate de tener instalado:
- [ ] **Git** (configurado con tu SSH key)
- [ ] **Docker** + Docker Compose
- [ ] **Node.js 18+**
- [ ] **npm** o **pnpm**
- [ ] **Acceso a GitHub** (permiso de lectura al repo)

---

## 🚀 PARTE 1: Setup del Entorno (Desde Cero)

### Paso 1: Clonar el repositorio

```bash
# Crear carpeta de trabajo
mkdir -p ~/proyectos/dobacksoft
cd ~/proyectos/dobacksoft

# Clonar (usá HTTPS si no tenés SSH configurado)
git clone git@github.com:hermoso92/dobackv2.git
# O si prefieres HTTPS:
# git clone https://github.com/hermoso92/dobackv2.git

cd dobackv2
```

### Paso 2: Copiar y configurar variables de entorno

```bash
# Copiar .env.example
cp .env.example .env

# ⚠️ IMPORTANTE: Editá .env con tus credenciales
# Mínimo requerido:
# - JWT_SECRET=tu-secret-minimo-32-caracteres
# - DATABASE_URL=postgresql://postgres:postgres@localhost:5434/dobacksoft
# - REDIS_PASSWORD=redis-password
# - OPENAI_API_KEY=sk-... (si vas a usar IA)
```

### Paso 3: Levantar infraestructura con Docker

```bash
# Verificar Docker corriendo
docker --version
docker compose version

# Levantar DB + Redis + Valhalla
docker compose -f docker-compose.dev.yml --profile valhalla up -d

# Verificar contenedores
docker ps
```

**Esperá ver:**
```
NAMES                    STATUS
dobacksoft-db-dev        Up (healthy)
dobacksoft-redis-dev     Up
dobacksoft-valhalla-dev  Up
```

### Paso 4: Instalar dependencias

```bash
# Backend
cd backend
npm install

# Frontend (en otra terminal)
cd ../frontend
npm install
```

### Paso 5: Generar Prisma y migrar BD

```bash
cd backend

# Generar cliente Prisma
npm run prisma:generate

# Aplicar migraciones
npm run prisma:migrate

# Verificar estado
npx prisma migrate status --schema=../prisma/schema.prisma
```

### Paso 6: Iniciar aplicación

```bash
# En terminal 1 (Backend)
cd backend
npm run dev
# Esperar a que muestre "Server running on port 9998"

# En terminal 2 (Frontend)
cd frontend
npm run dev
# Esperar a que muestre "Local: http://localhost:5174"
```

### Paso 7: Verificar que todo funciona

```bash
# Health check backend
curl -s http://localhost:9998/health
# Esperar: {"status":"ok",...}

# Health check API
curl -s http://localhost:9998/api/health
# Esperar: {"status":"ok","database":"up",...}

# Verificar frontend
curl -s http://localhost:5174 | head -5
# Esperar: HTML de la app
```

---

## 🔍 PARTE 2: Ejecutar Auditoría

### Prompt para ejecutar la auditoría

Cargá la skill de auditoría y ejecutá el análisis completo:

```
## AUDITORÍA DOBACKSOFT - Ejecutar análisis completo

Por favor ejecutá una auditoría completa del proyecto DobackSoft V3 que está en: /Users/antoniohermoso/repos/dobackv2

Incluye:
1. System Reconstruction - Arquitectura física, stack, estructura
2. Functional Map - Dominios de negocio, API routes, modelos
3. Architecture & Patterns - Patrones de diseño, estado, auth
4. Data & Persistence - Prisma schema, migraciones, índices
5. Security - Auth, multi-tenant, vulnerabilidades
6. Testing - Cobertura, frameworks, CI/CD
7. AI Integration - OpenAI, pgvector, costos
8. System Operations - Workers, cron, WebSocket

Al final generá un documento maestro con:
- Resumen ejecutivo
- Hallazgos priorizados por severidad
- Plan de acción
- Métricas calculadas

Guardá el resultado en: docs/04-auditorias/AUDITORIA-TU-NOMBRE-FECHA.md
```

### Commands útiles durante auditoría

```bash
# Ver contenedores y su estado
docker ps -a

# Ver logs de un contenedor
docker logs dobacksoft-db-dev
docker logs dobacksoft-redis-dev
docker logs dobacksoft-valhalla-dev

# Ver uso de recursos
docker stats

# Ver variables de entorno de un contenedor
docker exec dobacksoft-db-dev env

# Conectarse a PostgreSQL
docker exec -it dobacksoft-db-dev psql -U postgres -d dobacksoft

# Conectarse a Redis
docker exec -it dobacksoft-redis-dev redis-cli

# Ver endpoints del backend
curl -s http://localhost:9998/api-docs/ | head -20
```

---

## 🌿 PARTE 3: Crear Rama y Realizar Cambios

### Paso 1: Actualizar y crear rama

```bash
# Asegurate de estar en main
git checkout main
git pull origin main

# Crear rama para tus cambios
git checkout -b feat/tu-nombre-auditoria

# Verificar
git status
```

### Paso 2: Realizar cambios de ejemplo

```bash
# Por ejemplo, crear un archivo de prueba
echo "# Mi Auditoria" > docs/04-auditorias/MI-AUDITORIA.md

# Ver estado
git status

# Agregar archivos
git add docs/04-auditorias/MI-AUDITORIA.md

# Commit
git commit -m "feat: add example audit file"

# Push
git push -u origin feat/tu-nombre-auditoria
```

---

## ✅ CHECKLIST DE VERIFICACIÓN

Antes de dar por terminado el setup, verificá cada item:

### Infraestructura
- [ ] Docker corriendo
- [ ] PostgreSQL en puerto 5434
- [ ] Redis en puerto 6379
- [ ] Valhalla en puerto 8002

### Backend
- [ ] Puerto 9998 respondiendo
- [ ] `/health` retorna 200
- [ ] `/api/health` retorna 200
- [ ] Prisma migrate sin errores

### Frontend
- [ ] Puerto 5174 respondiendo
- [ ] App cargando en navegador
- [ ] Login funcionando

### Auditoría
- [ ] Skill de auditoría cargada
- [ ] Documento de auditoría generado
- [ ] Hallazgos documentados

### Git
- [ ] Rama creada
- [ ] Cambios commiteados
- [ ] Rama pusheada a origin

---

## 🆘 SOLUCIÓN DE PROBLEMAS

### "Port already in use"

```bash
# Matar proceso en el puerto
lsof -ti:9998 | xargs kill -9
lsof -ti:5174 | xargs kill -9

# O usar el script de inicio que lo hace automáticamente
./iniciar.sh
```

### "Database connection refused"

```bash
# Verificar PostgreSQL corriendo
docker ps | grep postgres

# Reiniciar
docker restart dobacksoft-db-dev

# Ver logs
docker logs dobacksoft-db-dev
```

### "Prisma migrate fails"

```bash
# Resetear BD (cuidado: pierde datos)
docker compose -f docker-compose.dev.yml down -v
docker compose -f docker-compose.dev.yml up -d

# Luego regenerar
cd backend
npm run prisma:generate
npm run prisma:migrate
```

### "Node modules not found"

```bash
# Reinstalar dependencias
rm -rf node_modules package-lock.json
npm install
```

---

## 📞 COMANDOS RÁPIDOS

```bash
# Iniciar todo desde cero
./iniciar.sh

# Ver estado de contenedores
docker ps

# Ver logs
docker logs dobacksoft-db-dev
docker logs dobacksoft-redis-dev  
docker logs dobacksoft-valhalla-dev
docker logs dobacksoft-backend-dev

# Health checks
curl localhost:9998/health
curl localhost:9998/api/health
curl localhost:5174

# Detener todo
docker compose -f docker-compose.dev.yml down

# Eliminar volúmenes (💥 cuidado)
docker compose -f docker-compose.dev.yml down -v
```

---

**Creado**: 2026-03-31  
**Para**: Empleados DobackSoft  
**Versión**: 1.0
