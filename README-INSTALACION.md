# 📦 GUÍA COMPLETA DE INSTALACIÓN Y CONFIGURACIÓN - DOBACKSOFT V3

Esta guía te permitirá instalar y configurar DobackSoft V3 desde cero en tu equipo local.

---

## 🔐 CREDENCIALES DEL SISTEMA (RESUMEN RÁPIDO)

**Antes de comenzar, aquí están las credenciales que necesitarás:**

### **Base de Datos PostgreSQL:**
- **Usuario:** `postgres`
- **Contraseña:** `cosigein`
- **Puerto:** `5432`
- **Host:** `localhost`
- **Base de datos:** `dobacksoft`

### **Aplicación (Login):**
- **Email:** `antoniohermoso92@manager.com`
- **Password:** `password123`
- **Rol:** `MANAGER` (o según configuración)

**💡 NOTA:** Estas son las credenciales por defecto del proyecto. Si cambias alguna durante la instalación, asegúrate de actualizarla en el archivo `.env` del backend.

---

## 🎯 PREREQUISITOS

Antes de comenzar, asegúrate de tener instalado:

### **Requisitos Obligatorios:**
- ✅ **Node.js** (versión 18.x o superior) - [Descargar aquí](https://nodejs.org/)
- ✅ **npm** (viene con Node.js)
- ✅ **PostgreSQL** (versión 14.x o superior) - [Descargar aquí](https://www.postgresql.org/download/)
- ✅ **Git** - [Descargar aquí](https://git-scm.com/downloads)
- ✅ **PowerShell 5.1+** (viene preinstalado en Windows 10/11)

### **Verificar Instalaciones:**
```powershell
node --version    # Debe mostrar v18.x o superior
npm --version     # Debe mostrar 9.x o superior
psql --version    # Debe mostrar PostgreSQL 14.x o superior
git --version     # Debe mostrar versión de Git
```

---

## 📥 PASO 1: DESCARGA DEL PROYECTO

### **Opción A: Clonar desde la rama específica (Recomendado)**

```powershell
# Clonar el repositorio
git clone https://github.com/hermoso92/dobackv2.git

# Navegar al directorio del proyecto
cd dobackv2

# Cambiar a la rama de optimización
git checkout optimizacion-companeros
```

### **Opción B: Descargar ZIP desde GitHub**

1. Ve a: `https://github.com/hermoso92/dobackv2/tree/optimizacion-companeros`
2. Click en **"Code"** → **"Download ZIP"**
3. Extrae el ZIP en tu equipo
4. Navega a la carpeta extraída

---

## 🗄️ PASO 2: CONFIGURACIÓN DE POSTGRESQL

### **2.1. Instalar PostgreSQL**

Si no tienes PostgreSQL instalado:

1. Descarga desde: https://www.postgresql.org/download/windows/
2. Ejecuta el instalador
3. **Durante la instalación:**
   - Puerto: `5432` (mantener por defecto)
   - Usuario: `postgres`
   - Contraseña: **Usa la contraseña por defecto del proyecto: `cosigein`**
   
   **💡 IMPORTANTE:** Si usas otra contraseña, deberás actualizarla en el archivo `.env` del backend (ver PASO 3).

### **🔐 CREDENCIALES DE LA BASE DE DATOS**

**Credenciales por defecto del proyecto:**
- **Usuario PostgreSQL:** `postgres`
- **Contraseña PostgreSQL:** `cosigein`
- **Puerto:** `5432`
- **Host:** `localhost`
- **Base de datos:** `dobacksoft`

**⚠️ NOTA:** Si durante la instalación de PostgreSQL elegiste una contraseña diferente a `cosigein`, deberás:
1. Cambiar la contraseña del usuario postgres a `cosigein`, O
2. Actualizar la contraseña en el archivo `.env` del backend (PASO 3)

### **2.2. Crear Base de Datos**

Abre **pgAdmin** o **psql** desde la línea de comandos:

**Windows:**
```powershell
# Conectar a PostgreSQL con credenciales por defecto
# Contraseña: cosigein
psql -U postgres -h localhost
```

**Linux/Mac:**
```bash
# Conectar a PostgreSQL con credenciales por defecto
# Contraseña: cosigein
psql -U postgres -h localhost
```

**Credenciales:**
- **Usuario:** `postgres`
- **Contraseña:** `cosigein`

O usando **pgAdmin** (interfaz gráfica):
1. Abre pgAdmin
2. Conecta al servidor local (postgres)
3. Click derecho en **"Databases"** → **"Create"** → **"Database"**

**Ejecuta estos comandos SQL:**

```sql
-- Crear base de datos
CREATE DATABASE dobacksoft;

-- Conectar a la base de datos creada
\c dobacksoft

-- Habilitar extensión PostGIS (necesaria para funciones geoespaciales)
CREATE EXTENSION IF NOT EXISTS postgis;

-- Verificar extensión
SELECT PostGIS_version();
```

**Nota:** Si vas a usar el SQL completo (`Dobacksoft_CMadrid_Octubre.sql`), la extensión PostGIS ya está incluida, así que solo necesitas crear la base de datos vacía.

### **2.3. Verificar Conexión**

```sql
-- Verificar que estás conectado
SELECT current_database();

-- Verificar PostGIS
SELECT PostGIS_version();
```

Si todo está bien, deberías ver:
- Base de datos: `dobacksoft`
- PostGIS version: `3.x.x` o superior

---

## ⚙️ PASO 3: CONFIGURACIÓN DE VARIABLES DE ENTORNO

### **3.1. Crear archivo de configuración del Backend**

Navega a la carpeta `backend` y crea un archivo `.env`:

```powershell
cd backend
```

Crea el archivo `.env` con el siguiente contenido:

```env
# ============================================
# CONFIGURACIÓN BÁSICA - DOBACKSOFT V3
# ============================================

# Entorno
NODE_ENV=development
PORT=9998

# ============================================
# BASE DE DATOS (POSTGRESQL)
# ============================================
# Formato: postgresql://usuario:contraseña@host:puerto/nombre_bd
# Credenciales por defecto del proyecto:
# - Usuario: postgres
# - Contraseña: cosigein
# Si usas otras credenciales, actualiza esta línea
DATABASE_URL=postgresql://postgres:cosigein@localhost:5432/dobacksoft

# ============================================
# JWT - SEGURIDAD (CRÍTICO)
# ============================================
# Genera claves secretas seguras (usa el generador al final de este documento)
JWT_SECRET=tu-jwt-secret-super-seguro-cambiar-en-produccion
JWT_REFRESH_SECRET=tu-jwt-refresh-secret-super-seguro-cambiar-en-produccion
JWT_EXPIRES_IN=1h
JWT_REFRESH_EXPIRES_IN=7d

# ============================================
# CORS - ORIGEN FRONTEND
# ============================================
CORS_ORIGIN=http://localhost:5174
FRONTEND_URL=http://localhost:5174

# ============================================
# APLICACIÓN
# ============================================
APP_NAME=DobackSoft
APP_VERSION=3.0.0
APP_URL=http://localhost:9998

# ============================================
# LOGGING
# ============================================
LOG_LEVEL=info

# ============================================
# SEGURIDAD
# ============================================
RATE_LIMIT_WINDOW=3600000
RATE_LIMIT_MAX=100

# ============================================
# ALMACENAMIENTO (Local por defecto)
# ============================================
STORAGE_TYPE=local

# ============================================
# OPCIONAL: REDIS (puedes omitir si no lo usas)
# ============================================
# REDIS_URL=redis://localhost:6379

# ============================================
# OPCIONAL: EMAIL (puedes omitir si no lo usas)
# ============================================
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=587
# SMTP_USER=tu-email@gmail.com
# SMTP_PASS=tu-password

# ============================================
# OPCIONAL: AWS S3 (puedes omitir si no lo usas)
# ============================================
# AWS_ACCESS_KEY_ID=tu-access-key
# AWS_SECRET_ACCESS_KEY=tu-secret-key
# AWS_REGION=us-east-1
# S3_BUCKET=tu-bucket-name
```

### **3.2. Generar Claves JWT Seguras**

Para generar claves secretas seguras, usa PowerShell:

```powershell
# Generar JWT_SECRET (64 caracteres aleatorios)
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Minimum 0 -Maximum 256 })) | Out-File -FilePath jwt-secret.txt

# Leer el secreto generado
Get-Content jwt-secret.txt
```

O usa Node.js:

```powershell
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

**Copia los valores generados y pégalos en tu archivo `.env`.**

### **3.3. Verificar DATABASE_URL**

El archivo `.env` ya incluye las credenciales por defecto del proyecto. Si usas otras credenciales de PostgreSQL, actualiza la línea `DATABASE_URL`:

```env
# Si tu contraseña de postgres NO es 'cosigein', actualiza esta línea:
DATABASE_URL=postgresql://postgres:TU_CONTRASEÑA@localhost:5432/dobacksoft
```

**Credenciales por defecto del proyecto:**
- Usuario: `postgres`
- Contraseña: `cosigein`
- Base de datos: `dobacksoft`

---

## 📦 PASO 4: INSTALACIÓN DE DEPENDENCIAS

### **4.1. Instalar Dependencias del Backend**

```powershell
# Asegúrate de estar en la carpeta backend
cd backend

# Instalar dependencias
npm install

# Espera a que termine la instalación (puede tardar varios minutos)
```

### **4.2. Instalar Dependencias del Frontend**

Abre una **nueva terminal** (PowerShell):

```powershell
# Navegar a la carpeta frontend
cd frontend

# Instalar dependencias (usa --legacy-peer-deps por compatibilidad)
npm install --legacy-peer-deps

# Espera a que termine la instalación (puede tardar varios minutos)
```

### **4.3. Verificar Instalación**

```powershell
# Backend
cd backend
npm list --depth=0  # Debe mostrar todas las dependencias instaladas

# Frontend
cd frontend
npm list --depth=0  # Debe mostrar todas las dependencias instaladas
```

---

## 🗄️ PASO 5: CONFIGURACIÓN DE LA BASE DE DATOS

Tienes **dos opciones** para configurar la base de datos:

### **OPCIÓN A: Usar Base de Datos Completa con Datos (Recomendado para Pruebas)**

El proyecto incluye un archivo SQL completo con la base de datos ya configurada y con datos de ejemplo (vehículo doback028):

**Windows:**
```powershell
# Conectar a PostgreSQL (contraseña: cosigein)
psql -U postgres -h localhost

# Crear base de datos
CREATE DATABASE dobacksoft;

# Salir de psql
\q

# Restaurar base de datos completa desde SQL
# Contraseña cuando lo pida: cosigein
psql -U postgres -d dobacksoft -f "database/Dobacksoft_CMadrid_Octubre.sql"
```

**Linux/Mac:**
```bash
# Conectar a PostgreSQL (contraseña: cosigein)
psql -U postgres -h localhost

# Crear base de datos
CREATE DATABASE dobacksoft;

# Salir de psql
\q

# Restaurar base de datos completa desde SQL
# Contraseña cuando lo pida: cosigein
psql -U postgres -d dobacksoft -f "database/Dobacksoft_CMadrid_Octubre.sql"
```

**Credenciales necesarias:**
- Usuario PostgreSQL: `postgres`
- Contraseña PostgreSQL: `cosigein`

**Este método:**
- ✅ Incluye todas las tablas creadas
- ✅ Incluye datos de ejemplo del vehículo doback028
- ✅ Ya tiene PostGIS configurado
- ✅ Ya tiene usuarios y organizaciones
- ✅ Más rápido que las migraciones

**Después de restaurar, genera el cliente de Prisma:**

```powershell
cd backend
npx prisma generate
```

### **OPCIÓN B: Crear Base de Datos desde Cero con Migraciones**

Si prefieres crear la base de datos desde cero (sin datos):

#### **5.1. Generar Cliente de Prisma**

```powershell
# Asegúrate de estar en la carpeta backend
cd backend

# Generar el cliente de Prisma
npx prisma generate
```

Deberías ver:
```
✔ Generated Prisma Client
```

#### **5.2. Ejecutar Migraciones**

Las migraciones crearán todas las tablas necesarias en tu base de datos:

```powershell
# Ejecutar migraciones
npx prisma migrate dev --name init

# Si te pide crear una nueva migración, escribe "y" (yes)
```

**Esto puede tardar varios minutos.** Prisma creará:
- ✅ Todas las tablas del sistema
- ✅ Índices necesarios
- ✅ Relaciones entre tablas
- ✅ Extensiones PostGIS

#### **5.3. Verificar Migraciones**

```powershell
# Ver estado de migraciones
npx prisma migrate status
```

Deberías ver todas las migraciones aplicadas.

### **5.4. Crear Usuario Administrador**

Crea el usuario admin en la base de datos:

**Windows/Linux/Mac:**
```bash
# Conectar a la base de datos (contraseña: cosigein)
psql -U postgres -d dobacksoft
```

O desde pgAdmin, ejecutar esta query en la base de datos dobacksoft.

**Ejecuta este SQL** (ya incluido en `crear-admin.sql` en la raíz):

**🔐 Credenciales del Usuario que se creará (opcional - ya está en el SQL completo):**
- **Email:** `antoniohermoso92@manager.com`
- **Password:** `password123`
- **Rol:** `MANAGER` (o según configuración)

```sql
-- Crear organización por defecto
INSERT INTO "Organization" (id, name, "createdAt", "updatedAt") 
VALUES ('org-bomberos', 'Bomberos Madrid', NOW(), NOW()) 
ON CONFLICT (id) DO NOTHING;

-- Crear usuario (opcional - ya está en el SQL completo)
-- Email: antoniohermoso92@manager.com
-- Password: password123
-- NOTA: El hash bcrypt debe generarse con la contraseña actual
-- Para generar el hash, usa Node.js:
-- node -e "const bcrypt = require('bcrypt'); bcrypt.hash('password123', 10).then(h => console.log(h));"
INSERT INTO "User" (id, name, email, password, role, "organizationId", "createdAt", "updatedAt")
VALUES (
    gen_random_uuid(),
    'Antonio Hermoso',
    'antoniohermoso92@manager.com',
    '$2a$10$TU_HASH_AQUI', -- Reemplazar con hash bcrypt de 'password123'
    'MANAGER',
    'org-bomberos',
    NOW(),
    NOW()
)
ON CONFLICT (email) DO NOTHING;

-- Verificar creación
SELECT id, name, email, role, "organizationId" FROM "User" WHERE email = 'antoniohermoso92@manager.com';
```

Si todo está bien, deberías ver:
```
id                 | name            | email                          | role    | organizationId
-------------------+-----------------+--------------------------------+---------+---------------
[uuid-generado]    | Antonio Hermoso | antoniohermoso92@manager.com   | MANAGER | org-bomberos
```

**💡 NOTA:** Si usaste el SQL completo (`Dobacksoft_CMadrid_Octubre.sql`), el usuario ya está creado con estas credenciales:
- **Email:** `antoniohermoso92@manager.com`
- **Password:** `password123`
- **Rol:** `MANAGER` (o según configuración)

Ya puedes usar estas credenciales para hacer login en la aplicación.

---

## 🚀 PASO 6: INICIAR EL SISTEMA

### **6.1. Usar el Script de Inicio Automático (Recomendado)**

El proyecto incluye scripts de inicio para diferentes sistemas operativos:

#### **Windows (PowerShell):**

```powershell
# Volver a la raíz del proyecto
cd ..

# Ejecutar script de inicio
.\iniciar.ps1
```

#### **Linux/Mac (Bash):**

```bash
# Volver a la raíz del proyecto
cd ..

# Dar permisos de ejecución (solo la primera vez)
chmod +x iniciar.sh

# Ejecutar script de inicio
./iniciar.sh
```

**Estos scripts hacen todo automáticamente:**
- ✅ Verifica que Node.js y npm estén instalados
- ✅ Libera los puertos 9998 (backend) y 5174 (frontend)
- ✅ Verifica que existan las dependencias instaladas
- ✅ Inicia el backend en una ventana/terminal separada
- ✅ Inicia el frontend en otra ventana/terminal separada
- ✅ Abre el navegador automáticamente (si es posible)
- ✅ Muestra las credenciales de acceso

### **6.2. Iniciar Manualmente (Alternativa)**

Si prefieres iniciar manualmente:

**Terminal 1 - Backend:**

**Windows:**
```powershell
cd backend
npm run dev
```

**Linux/Mac:**
```bash
cd backend
npm run dev
```

**Terminal 2 - Frontend:**

**Windows:**
```powershell
cd frontend
npm run dev
```

**Linux/Mac:**
```bash
cd frontend
npm run dev
```

---

## 🌐 PASO 7: ACCESO AL SISTEMA

### **URLs del Sistema:**

- **Frontend:** http://localhost:5174
- **Backend API:** http://localhost:9998
- **Health Check Backend:** http://localhost:9998/health

### **🔐 CREDENCIALES DEL SISTEMA**

#### **Credenciales de la Base de Datos PostgreSQL:**

- **Usuario:** `postgres`
- **Contraseña:** `cosigein`
- **Puerto:** `5432`
- **Host:** `localhost`
- **Base de datos:** `dobacksoft`

#### **Credenciales de Acceso a la Aplicación:**

**Usuario de la Aplicación:**
- **Email:** `antoniohermoso92@manager.com`
- **Password:** `password123`
- **Rol:** `MANAGER` (o según configuración en la BD)

**💡 IMPORTANTE:** Estas credenciales ya están configuradas en la base de datos si usaste el SQL completo (`Dobacksoft_CMadrid_Octubre.sql`). Si creaste la base de datos desde cero con migraciones, deberás crear el usuario manualmente (ver PASO 5.4).

### **Verificar que Todo Funciona:**

1. **Backend funcionando:**
   - Abre: http://localhost:9998/health
   - Deberías ver: `{"status":"ok"}`

2. **Frontend funcionando:**
   - Abre: http://localhost:5174
   - Deberías ver la pantalla de login

3. **Login exitoso:**
   - Ingresa las credenciales:
     - **Email:** `antoniohermoso92@manager.com`
     - **Password:** `password123`
   - Deberías ver el Dashboard principal

---

## ✅ VERIFICACIÓN POST-INSTALACIÓN

### **Checklist de Verificación:**

- [ ] ✅ PostgreSQL instalado y corriendo
- [ ] ✅ Base de datos `dobacksoft` creada
- [ ] ✅ Extensión PostGIS habilitada
- [ ] ✅ Archivo `.env` configurado en `backend/`
- [ ] ✅ `DATABASE_URL` apunta a la base de datos correcta
- [ ] ✅ `JWT_SECRET` y `JWT_REFRESH_SECRET` configurados
- [ ] ✅ Dependencias del backend instaladas (`backend/node_modules` existe)
- [ ] ✅ Dependencias del frontend instaladas (`frontend/node_modules` existe)
- [ ] ✅ Cliente de Prisma generado (`backend/node_modules/.prisma` existe)
- [ ] ✅ Migraciones ejecutadas (`npx prisma migrate status` muestra todo OK)
- [ ] ✅ Usuario admin creado en la base de datos
- [ ] ✅ Backend inicia sin errores (puerto 9998)
- [ ] ✅ Frontend inicia sin errores (puerto 5174)
- [ ] ✅ Puedes acceder a http://localhost:5174
- [ ] ✅ Puedes hacer login con `antoniohermoso92@manager.com` / `password123`

---

## 🛠️ TROUBLESHOOTING (SOLUCIÓN DE PROBLEMAS)

### **❌ Error: "Puerto 9998 ya está en uso"**

```powershell
# Liberar puerto manualmente
netstat -ano | findstr :9998
# Anota el PID que aparece
taskkill /PID [PID] /F

# O usar el script iniciar.ps1 que lo hace automáticamente
```

### **❌ Error: "Puerto 5174 ya está en uso"**

```powershell
# Liberar puerto manualmente
netstat -ano | findstr :5174
# Anota el PID que aparece
taskkill /PID [PID] /F
```

### **❌ Error: "Cannot connect to database"**

**Verifica:**
1. PostgreSQL está corriendo (Servicios de Windows → `postgresql-x64-xx`)
2. La contraseña en `DATABASE_URL` es correcta
3. La base de datos `dobacksoft` existe:

```sql
-- Verificar base de datos
SELECT datname FROM pg_database WHERE datname = 'dobacksoft';
```

### **❌ Error: "Prisma Client not found"**

```powershell
cd backend
npx prisma generate
```

### **❌ Error: "Migration failed"**

```powershell
cd backend

# Ver estado de migraciones
npx prisma migrate status

# Resetear migraciones (CUIDADO: borra datos)
npx prisma migrate reset

# Ejecutar migraciones nuevamente
npx prisma migrate dev --name init
```

### **❌ Error: "Module not found" en Frontend**

```powershell
cd frontend
rm -r node_modules  # En PowerShell: Remove-Item -Recurse -Force node_modules
rm package-lock.json
npm install --legacy-peer-deps
```

### **❌ Error: "Module not found" en Backend**

```powershell
cd backend
rm -r node_modules  # En PowerShell: Remove-Item -Recurse -Force node_modules
rm package-lock.json
npm install
```

### **❌ Error: "PostGIS extension not found"**

```sql
-- Conectar a la base de datos
psql -U postgres -d dobacksoft

-- Instalar PostGIS
CREATE EXTENSION IF NOT EXISTS postgis;

-- Verificar
SELECT PostGIS_version();
```

### **❌ Error: "Login fails" / "Invalid credentials"**

**Verifica que el usuario existe:**

```sql
SELECT email, role FROM "User" WHERE email = 'antoniohermoso92@manager.com';
```

Si no existe, ejecuta el SQL de creación del usuario (Paso 5.4).

### **❌ Backend inicia pero Frontend no**

**Verifica:**
1. Estás en la carpeta `frontend` correcta
2. Las dependencias están instaladas: `npm list --depth=0`
3. El puerto 5174 no está bloqueado por firewall

---

## 📚 ESTRUCTURA DEL PROYECTO

```
DobackSoft/
├── backend/                 # API y lógica de negocio
│   ├── src/
│   │   ├── config/         # Configuración (env.ts, database.ts)
│   │   ├── routes/         # Rutas de la API
│   │   ├── services/       # Lógica de negocio
│   │   └── utils/          # Utilidades
│   ├── prisma/
│   │   ├── schema.prisma   # Esquema de base de datos
│   │   └── migrations/     # Migraciones de BD
│   └── .env                # Variables de entorno (CREAR ESTE ARCHIVO)
│
├── frontend/                # Interfaz React
│   ├── src/
│   │   ├── components/     # Componentes React
│   │   ├── pages/          # Páginas
│   │   ├── config/         # Configuración (api.ts)
│   │   └── services/       # Servicios de API
│   └── package.json
│
├── docs/                    # Documentación
├── scripts/                 # Scripts de utilidad
├── database/                # Scripts SQL adicionales
├── iniciar.ps1              # Script de inicio automático
└── README-INSTALACION.md    # Esta guía
```

---

## 🔐 VARIABLES DE ENTORNO IMPORTANTES

### **Críticas (OBLIGATORIAS):**

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `DATABASE_URL` | Conexión a PostgreSQL | `postgresql://postgres:password@localhost:5432/dobacksoft` |
| `JWT_SECRET` | Secreto para tokens JWT | `tu-secret-super-seguro` |
| `JWT_REFRESH_SECRET` | Secreto para refresh tokens | `tu-refresh-secret-super-seguro` |

### **Importantes (Recomendadas):**

| Variable | Descripción | Valor por Defecto |
|----------|-------------|-------------------|
| `PORT` | Puerto del backend | `9998` |
| `NODE_ENV` | Entorno | `development` |
| `CORS_ORIGIN` | Origen permitido | `http://localhost:5174` |
| `FRONTEND_URL` | URL del frontend | `http://localhost:5174` |

### **Opcionales:**

| Variable | Descripción | Cuándo Usar |
|----------|-------------|-------------|
| `REDIS_URL` | Conexión a Redis | Si usas caché |
| `SMTP_*` | Configuración de email | Si usas notificaciones |
| `AWS_*` | Configuración de S3 | Si usas almacenamiento en la nube |

---

## 🎯 COMANDOS ÚTILES

### **Base de Datos:**

```powershell
# Ver estado de migraciones
cd backend
npx prisma migrate status

# Crear nueva migración
npx prisma migrate dev --name nombre_migracion

# Abrir Prisma Studio (interfaz gráfica de BD)
npx prisma studio

# Generar cliente Prisma
npx prisma generate
```

### **Backend:**

```powershell
cd backend

# Modo desarrollo (con hot-reload)
npm run dev

# Compilar TypeScript
npm run build

# Ejecutar producción
npm start

# Ejecutar tests
npm test
```

### **Frontend:**

```powershell
cd frontend

# Modo desarrollo (con hot-reload)
npm run dev

# Compilar para producción
npm run build

# Preview de producción
npm run preview
```

### **Git:**

```powershell
# Ver rama actual
git branch --show-current

# Cambiar a rama de optimización
git checkout optimizacion-companeros

# Ver cambios pendientes
git status
```

---

## 📞 SOPORTE

### **Si Encuentras Problemas:**

1. **Revisa esta guía completa** - La mayoría de problemas están cubiertos en Troubleshooting
2. **Verifica los logs:**
   - Backend: ventana PowerShell donde corriste `npm run dev`
   - Frontend: ventana PowerShell donde corriste `npm run dev`
   - Logs guardados: carpeta `logs/` en la raíz del proyecto

3. **Verifica la configuración:**
   - Archivo `.env` en `backend/` existe y tiene todas las variables
   - `DATABASE_URL` es correcta
   - PostgreSQL está corriendo

4. **Contacta al equipo de desarrollo:**
   - Menciona la rama: `optimizacion-companeros`
   - Incluye el error completo
   - Incluye tu versión de Node.js y PostgreSQL

---

## ✅ CHECKLIST FINAL

Antes de considerar la instalación completa, verifica:

- [ ] ✅ Puedes acceder a http://localhost:5174
- [ ] ✅ Puedes hacer login con `antoniohermoso92@manager.com` / `password123`
- [ ] ✅ El Dashboard se carga correctamente
- [ ] ✅ No hay errores en la consola del navegador (F12)
- [ ] ✅ No hay errores en las ventanas de PowerShell (backend/frontend)
- [ ] ✅ El health check responde: http://localhost:9998/health

---

## 🎉 ¡INSTALACIÓN COMPLETADA!

Si has llegado hasta aquí y todo funciona, **¡felicidades!** 🎊

Ahora puedes:
- ✅ Explorar todas las funcionalidades del sistema
- ✅ Subir archivos de telemetría
- ✅ Ver análisis de estabilidad
- ✅ Usar el chat de IA
- ✅ Configurar geocercas
- ✅ Generar reportes

---

## 📝 NOTAS ADICIONALES

### **Puertos Fijos (NO CAMBIAR):**
- Backend: **9998** (obligatorio)
- Frontend: **5174** (obligatorio)

### **Rama de Trabajo:**
- Esta instalación es para la rama: **`optimizacion-companeros`**
- No mezclar con otras ramas sin consultar

### **Base de Datos:**
- Nombre: `dobacksoft` (no cambiar)
- Usuario: `postgres` (puedes usar otro si configuras DATABASE_URL)
- Requiere PostGIS para funcionalidades geográficas

---

**DobackSoft V3 - Sistema Profesional de Análisis de Estabilidad Vehicular**

**Versión:** 3.0.0  
**Rama:** optimizacion-companeros  
**Última actualización:** 2025

