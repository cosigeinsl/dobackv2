# 🧪 Guía Completa de Testing - DobackSoft

## 📋 Índice

1. [Visión General](#visión-general)
2. [Configuración Inicial](#configuración-inicial)
3. [Tests Unitarios](#tests-unitarios)
4. [Tests de Integración](#tests-de-integración)
5. [Tests E2E (End-to-End)](#tests-e2e-end-to-end)
6. [Testing Manual](#testing-manual)
7. [Cobertura de Código](#cobertura-de-código)
8. [CI/CD y Testing Automatizado](#cicd-y-testing-automatizado)
9. [Mejores Prácticas](#mejores-prácticas)
10. [Troubleshooting](#troubleshooting)

---

## 🎯 Visión General

DobackSoft utiliza una estrategia de testing en múltiples niveles:

```
┌─────────────────────────────────────┐
│   Tests E2E (Playwright)            │  ← Nivel más alto
│   - Flujos completos                │
│   - Interacción usuario              │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│   Tests de Integración              │
│   - APIs completas                  │
│   - Base de datos                   │
│   - Servicios externos              │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│   Tests Unitarios                   │  ← Nivel más bajo
│   - Funciones individuales         │
│   - Componentes aislados           │
│   - Lógica de negocio               │
└─────────────────────────────────────┘
```

### Herramientas Utilizadas

- **Backend**: Jest + Vitest
- **Frontend**: Vitest + React Testing Library
- **E2E**: Playwright
- **Cobertura**: v8 (integrado en Vitest)

---

## 🔧 Configuración Inicial

### Prerrequisitos

```bash
# Verificar versiones
node --version  # >= 18.0.0
npm --version   # >= 9.0.0

# Verificar servicios
# PostgreSQL debe estar corriendo
# Redis (opcional para tests de cache)
```

### Instalación

```bash
# 1. Instalar dependencias del proyecto
cd backend && npm install
cd ../frontend && npm install

# 2. Configurar base de datos de pruebas
cd backend
npm run prisma:generate
# Crear BD de pruebas manualmente o usar script de setup
```

### Variables de Entorno para Testing

**Backend** (`backend/.env.test`):
```env
NODE_ENV=test
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/dobacksoft_test"
JWT_SECRET="test-jwt-secret-key-for-testing-only"
REDIS_URL="redis://localhost:6379/1"
PORT=9998
```

**Frontend** (`frontend/.env.test`):
```env
VITE_API_URL=http://localhost:9998
VITE_NODE_ENV=test
```

---

## 🧩 Tests Unitarios

### Backend

#### Estructura
```
backend/
├── src/
│   ├── services/
│   │   └── __tests__/
│   │       └── MyService.test.ts
│   ├── controllers/
│   │   └── __tests__/
│   │       └── MyController.test.ts
│   └── utils/
│       └── __tests__/
│           └── myUtil.test.ts
├── jest.config.js
└── vitest.config.ts
```

#### Ejecutar Tests Unitarios

```bash
# Desde backend/
cd backend

# Todos los tests unitarios
npm test

# Modo watch (desarrollo)
npm run test:watch

# Tests específicos
npm test -- MyService.test.ts
npm test -- --testNamePattern="debería autenticar usuario"

# Con cobertura
npm test -- --coverage

# Solo tests unitarios (excluir integración)
npm test -- --exclude="**/integration/**"
```

#### Ejemplo de Test Unitario

```typescript
// backend/src/services/__tests__/AuthService.test.ts
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService } from '../AuthService';
import { logger } from '../../utils/logger';

// Mock de logger
vi.mock('../../utils/logger', () => ({
    logger: {
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn()
    }
}));

describe('AuthService', () => {
    let authService: AuthService;
    let mockPrisma: any;

    beforeEach(() => {
        // Setup antes de cada test
        mockPrisma = {
            user: {
                findUnique: vi.fn(),
                create: vi.fn()
            }
        };
        authService = new AuthService(mockPrisma);
        vi.clearAllMocks();
    });

    describe('login', () => {
        it('debería autenticar usuario con credenciales válidas', async () => {
            // Arrange
            const email = 'test@example.com';
            const password = 'password123';
            const mockUser = {
                id: '1',
                email,
                password: '$2b$10$hashedPassword'
            };
            
            mockPrisma.user.findUnique.mockResolvedValue(mockUser);
            vi.spyOn(require('bcrypt'), 'compare').mockResolvedValue(true);

            // Act
            const result = await authService.login(email, password);

            // Assert
            expect(result).toHaveProperty('token');
            expect(result).toHaveProperty('user');
            expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
                where: { email }
            });
        });

        it('debería rechazar credenciales inválidas', async () => {
            // Arrange
            const email = 'test@example.com';
            const password = 'wrongpassword';
            
            mockPrisma.user.findUnique.mockResolvedValue(null);

            // Act & Assert
            await expect(authService.login(email, password))
                .rejects.toThrow('Credenciales inválidas');
        });
    });
});
```

### Frontend

#### Estructura
```
frontend/
├── src/
│   ├── components/
│   │   └── MyComponent/
│   │       └── __tests__/
│   │           └── MyComponent.test.tsx
│   ├── hooks/
│   │   └── __tests__/
│   │       └── useMyHook.test.ts
│   └── utils/
│       └── __tests__/
│           └── myUtil.test.ts
├── vitest.config.ts
└── src/test/setup.ts
```

#### Ejecutar Tests Unitarios

```bash
# Desde frontend/
cd frontend

# Todos los tests
npm test

# Modo watch
npm test -- --watch

# Tests específicos
npm test -- MyComponent.test.tsx

# Con cobertura
npm test -- --coverage
```

#### Ejemplo de Test de Componente

```typescript
// frontend/src/components/Dashboard/__tests__/KPICard.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { KPICard } from '../KPICard';

describe('KPICard', () => {
    it('debería renderizar el título y valor correctamente', () => {
        // Arrange
        const props = {
            title: 'Disponibilidad',
            value: 95.5,
            unit: '%',
            trend: 'up'
        };

        // Act
        render(<KPICard {...props} />);

        // Assert
        expect(screen.getByText('Disponibilidad')).toBeInTheDocument();
        expect(screen.getByText('95.5%')).toBeInTheDocument();
    });

    it('debería mostrar el color correcto según el valor', () => {
        // Arrange
        const props = {
            title: 'Alertas',
            value: 10,
            unit: '',
            trend: 'down'
        };

        // Act
        const { container } = render(<KPICard {...props} />);

        // Assert
        const card = container.querySelector('.kpi-card');
        expect(card).toHaveClass('trend-down');
    });
});
```

---

## 🔗 Tests de Integración

### Backend

#### Estructura
```
backend/
└── src/
    └── __tests__/
        └── integration/
            ├── AuthFlow.test.ts
            ├── VehicleMonitoring.test.ts
            └── DataProcessing.test.ts
```

#### Ejecutar Tests de Integración

```bash
# Desde backend/
cd backend

# Solo tests de integración
npm test -- --include="**/integration/**"

# Test específico
npm test -- AuthFlow.test.ts
```

#### Ejemplo de Test de Integración

```typescript
// backend/src/__tests__/integration/AuthFlow.test.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../../index';
import { setupTestDatabase, cleanupTestDatabase } from '../utils/testDatabase';

describe('Auth Flow Integration', () => {
    beforeAll(async () => {
        await setupTestDatabase();
    });

    afterAll(async () => {
        await cleanupTestDatabase();
    });

    it('debería registrar y autenticar usuario completo', async () => {
        // Arrange
        const userData = {
            email: 'test@example.com',
            name: 'Test User',
            password: 'password123',
            organizationId: 'org-1'
        };

        // Act - Registro
        const registerResponse = await request(app)
            .post('/api/auth/register')
            .send(userData)
            .expect(201);

        expect(registerResponse.body).toHaveProperty('user');
        expect(registerResponse.body.user.email).toBe(userData.email);

        // Act - Login
        const loginResponse = await request(app)
            .post('/api/auth/login')
            .send({
                email: userData.email,
                password: userData.password
            })
            .expect(200);

        // Assert
        expect(loginResponse.body).toHaveProperty('token');
        expect(loginResponse.body).toHaveProperty('user');
        expect(loginResponse.body.user.email).toBe(userData.email);
    });

    it('debería proteger rutas con autenticación', async () => {
        // Act - Intentar acceder sin token
        const response = await request(app)
            .get('/api/vehicles')
            .expect(401);

        // Assert
        expect(response.body).toHaveProperty('error');
    });
});
```

### Frontend

#### Tests de Integración de Hooks

```typescript
// frontend/src/hooks/__tests__/useObservabilityData.test.ts
import { describe, it, expect } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useObservabilityData } from '../useObservabilityData';

describe('useObservabilityData Integration', () => {
    it('debería cargar logs correctamente', async () => {
        // Arrange
        const queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } }
        });
        const wrapper = ({ children }: { children: React.ReactNode }) => (
            <QueryClientProvider client={queryClient}>
                {children}
            </QueryClientProvider>
        );

        // Act
        const { result } = renderHook(
            () => useObservabilityData().useLogs({ limit: 10 }),
            { wrapper }
        );

        // Assert
        await waitFor(() => {
            expect(result.current.isLoading).toBe(false);
        });

        expect(result.current.data).toBeDefined();
        expect(Array.isArray(result.current.data)).toBe(true);
    });
});
```

---

## 🎭 Tests E2E (End-to-End)

### Configuración de Playwright

**Archivo**: `frontend/playwright.config.ts`

```typescript
import { PlaywrightTestConfig } from '@playwright/test';

const config: PlaywrightTestConfig = {
    testDir: './tests',
    timeout: 60000,
    retries: process.env.CI ? 2 : 0,
    use: {
        baseURL: 'http://localhost:5174',
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'on-first-retry'
    }
};

export default config;
```

### Estructura de Tests E2E

```
frontend/
├── tests/
│   ├── e2e/
│   │   ├── authentication.spec.ts
│   │   ├── dashboard.spec.ts
│   │   └── stability-analysis.spec.ts
│   ├── login.spec.ts
│   └── navigation.spec.ts
└── playwright.config.ts
```

### Ejecutar Tests E2E

```bash
# Desde frontend/
cd frontend

# Instalar navegadores (solo primera vez)
npm run test:install

# Ejecutar todos los tests E2E
npx playwright test

# Ejecutar test específico
npx playwright test tests/login.spec.ts

# Modo UI (interactivo)
npx playwright test --ui

# Modo headed (ver navegador)
npx playwright test --headed

# Generar reporte HTML
npx playwright test --reporter=html
```

### Ejemplo de Test E2E

```typescript
// frontend/tests/e2e/authentication.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Autenticación', () => {
    test('debería hacer login exitoso', async ({ page }) => {
        // Arrange
        await page.goto('/login');

        // Act
        await page.fill('input[name="email"]', 'admin@example.com');
        await page.fill('input[name="password"]', 'password123');
        await page.click('button[type="submit"]');

        // Assert
        await expect(page).toHaveURL(/.*dashboard/);
        await expect(page.locator('text=Panel de Control')).toBeVisible();
    });

    test('debería mostrar error con credenciales inválidas', async ({ page }) => {
        // Arrange
        await page.goto('/login');

        // Act
        await page.fill('input[name="email"]', 'wrong@example.com');
        await page.fill('input[name="password"]', 'wrongpassword');
        await page.click('button[type="submit"]');

        // Assert
        await expect(page.locator('text=Credenciales inválidas')).toBeVisible();
    });
});

test.describe('Navegación', () => {
    test('debería navegar entre módulos', async ({ page }) => {
        // Arrange - Login primero
        await page.goto('/login');
        await page.fill('input[name="email"]', 'admin@example.com');
        await page.fill('input[name="password"]', 'password123');
        await page.click('button[type="submit"]');
        await page.waitForURL(/.*dashboard/);

        // Act - Navegar a Estabilidad
        await page.click('text=Estabilidad');

        // Assert
        await expect(page).toHaveURL(/.*estabilidad/);
        await expect(page.locator('text=Análisis de Estabilidad')).toBeVisible();
    });
});
```

### Flujo Completo E2E

```typescript
// frontend/tests/e2e/stability-analysis.spec.ts
import { test, expect } from '@playwright/test';

test.describe('Análisis de Estabilidad - Flujo Completo', () => {
    test.beforeEach(async ({ page }) => {
        // Login antes de cada test
        await page.goto('/login');
        await page.fill('input[name="email"]', 'admin@example.com');
        await page.fill('input[name="password"]', 'password123');
        await page.click('button[type="submit"]');
        await page.waitForURL(/.*dashboard/);
    });

    test('debería completar flujo de análisis de estabilidad', async ({ page }) => {
        // 1. Navegar a Estabilidad
        await page.click('text=Estabilidad');
        await expect(page).toHaveURL(/.*estabilidad/);

        // 2. Seleccionar vehículo
        await page.selectOption('select[name="vehicle"]', 'vehicle-1');

        // 3. Seleccionar rango de fechas
        await page.fill('input[name="from"]', '2024-01-01');
        await page.fill('input[name="to"]', '2024-01-31');

        // 4. Aplicar filtros
        await page.click('button:has-text("Aplicar")');

        // 5. Verificar que se cargan los datos
        await expect(page.locator('.stability-chart')).toBeVisible({ timeout: 10000 });

        // 6. Exportar PDF
        await page.click('button:has-text("Exportar PDF")');
        
        // 7. Verificar descarga (opcional)
        const downloadPromise = page.waitForEvent('download');
        await downloadPromise;
    });
});
```

---

## 🖐️ Testing Manual

### Checklist de Testing Manual

#### Funcionalidades Core

- [ ] **Autenticación**
  - [ ] Login con credenciales válidas
  - [ ] Login con credenciales inválidas
  - [ ] Logout
  - [ ] Recuperación de contraseña
  - [ ] Sesión expirada

- [ ] **Panel de Control**
  - [ ] Carga de KPIs
  - [ ] Actualización automática
  - [ ] Modo TV Wall
  - [ ] Exportación PDF

- [ ] **Estabilidad**
  - [ ] Visualización de gráficas
  - [ ] Filtros por vehículo/fecha
  - [ ] Comparador de sesiones
  - [ ] Exportación PDF

- [ ] **Telemetría**
  - [ ] Visualización de datos CAN
  - [ ] Mapa GPS
  - [ ] Alarmas configurables
  - [ ] Comparador CAN/GPS

- [ ] **Inteligencia Artificial**
  - [ ] Chat IA
  - [ ] Patrones detectados
  - [ ] Recomendaciones
  - [ ] Generación de reportes

- [ ] **Geofences**
  - [ ] Crear geocerca
  - [ ] Editar geocerca
  - [ ] Eliminar geocerca
  - [ ] Eventos de entrada/salida

- [ ] **Operaciones**
  - [ ] Visualización de eventos
  - [ ] Gestión de alertas
  - [ ] Mantenimiento preventivo
  - [ ] Calendario de tareas

- [ ] **Reportes**
  - [ ] Generación de reportes
  - [ ] Exportación PDF
  - [ ] Filtros y parámetros

- [ ] **Administración**
  - [ ] Gestión de usuarios
  - [ ] Gestión de vehículos
  - [ ] Configuración del sistema
  - [ ] Base de conocimiento

### Scripts de Testing Manual

```bash
# Desde raíz del proyecto

# Test de endpoints API
cd scripts/testing
node test-endpoints-completo.js

# Test de KPIs
node test-kpis-completo.js

# Test de sistema completo
node test-sistema-completo.js

# Test de hotspots
node test-hotspots-detallado.js
```

---

## 📊 Cobertura de Código

### Backend

```bash
# Desde backend/
cd backend

# Generar reporte de cobertura
npm test -- --coverage

# Ver reporte HTML
open coverage/index.html
```

**Umbrales configurados** (en `vitest.config.ts`):
- Branches: 70%
- Functions: 70%
- Lines: 70%
- Statements: 70%

### Frontend

```bash
# Desde frontend/
cd frontend

# Generar reporte de cobertura
npm test -- --coverage

# Ver reporte HTML
open coverage/index.html
```

**Umbrales configurados** (en `vitest.config.ts`):
- Branches: 60%
- Functions: 60%
- Lines: 60%
- Statements: 60%

### Interpretar Cobertura

- **Lines**: Porcentaje de líneas ejecutadas
- **Functions**: Porcentaje de funciones ejecutadas
- **Branches**: Porcentaje de ramas condicionales ejecutadas (if/else, switch)
- **Statements**: Porcentaje de declaraciones ejecutadas

### Mejorar Cobertura

1. Identificar archivos con baja cobertura
2. Escribir tests para casos no cubiertos
3. Verificar ramas condicionales (if/else)
4. Probar casos de error

---

## 🤖 CI/CD y Testing Automatizado

### GitHub Actions

**Archivo**: `.github/workflows/test.yml`

```yaml
name: Tests

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - name: Install dependencies
        run: |
          cd backend
          npm install
      - name: Run tests
        run: |
          cd backend
          npm test -- --coverage
      - name: Upload coverage
        uses: codecov/codecov-action@v3

  frontend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - name: Install dependencies
        run: |
          cd frontend
          npm install
      - name: Run tests
        run: |
          cd frontend
          npm test -- --coverage
      - name: Install Playwright
        run: |
          cd frontend
          npx playwright install --with-deps
      - name: Run E2E tests
        run: |
          cd frontend
          npx playwright test
```

### Ejecutar Tests en CI

```bash
# Simular CI localmente
CI=true npm test
CI=true npx playwright test
```

---

## ✅ Mejores Prácticas

### 1. **Nomenclatura Clara**

```typescript
// ✅ Bueno
describe('AuthService', () => {
    describe('login', () => {
        it('debería autenticar usuario con credenciales válidas', () => {});
        it('debería rechazar credenciales inválidas', () => {});
    });
});

// ❌ Malo
describe('test', () => {
    it('should work', () => {});
});
```

### 2. **Estructura AAA (Arrange-Act-Assert)**

```typescript
it('debería crear usuario exitosamente', async () => {
    // Arrange - Preparar datos
    const userData = { email: 'test@example.com', name: 'Test' };
    mockPrisma.user.create.mockResolvedValue(mockUser);

    // Act - Ejecutar acción
    const result = await userService.createUser(userData);

    // Assert - Verificar resultado
    expect(result).toEqual(mockUser);
    expect(mockPrisma.user.create).toHaveBeenCalledWith({ data: userData });
});
```

### 3. **Tests Independientes**

```typescript
// ✅ Cada test es independiente
it('test 1', () => {
    // No depende de otros tests
});

it('test 2', () => {
    // No depende de otros tests
});
```

### 4. **Mocks Específicos**

```typescript
// ✅ Bueno - Mock específico
mockPrisma.user.findUnique.mockResolvedValue(mockUser);

// ❌ Malo - Mock genérico
vi.mock('@prisma/client');
```

### 5. **Cleanup**

```typescript
beforeEach(() => {
    vi.clearAllMocks(); // Limpiar mocks
});

afterEach(async () => {
    // Limpiar base de datos si es necesario
    await cleanupDatabase();
});
```

### 6. **Manejo de Errores**

```typescript
it('debería manejar errores de base de datos', async () => {
    // Arrange
    const error = new Error('Database connection failed');
    mockPrisma.user.create.mockRejectedValue(error);

    // Act & Assert
    await expect(userService.createUser(userData))
        .rejects.toThrow('Database connection failed');
});
```

---

## 🔧 Troubleshooting

### Problemas Comunes

#### 1. **Error de Conexión a BD**

```bash
Error: Authentication failed against database server
```

**Solución:**
```bash
# Verificar que PostgreSQL esté ejecutándose
pg_isready -h localhost -p 5432

# Crear usuario y BD de prueba
createdb dobacksoft_test
```

#### 2. **Tests Lentos**

```bash
# Ejecutar tests en paralelo
npm test -- --threads

# Excluir tests lentos temporalmente
npm test -- --exclude="**/integration/**"
```

#### 3. **Mocks No Funcionan**

```typescript
// Verificar que el mock esté antes de la importación
vi.mock('module-name');

import { moduleFunction } from 'module-name';
```

#### 4. **Variables de Entorno**

```bash
# Verificar variables de entorno
echo $DATABASE_URL

# Usar archivo .env.test
npm test -- --env-file=.env.test
```

#### 5. **Tests que Fallan Intermitentemente**

```typescript
// Usar waitFor para operaciones asíncronas
import { waitFor } from '@testing-library/react';

await waitFor(() => {
    expect(mockFunction).toHaveBeenCalled();
});
```

### Debug de Tests

```bash
# Ejecutar un test específico con debug
npm test -- --reporter=verbose AuthService.test.ts

# Ejecutar con logs detallados
DEBUG=vitest npm test

# Usar breakpoints en VS Code
// Colocar breakpoint en el test y ejecutar con debugger
```

### Limpieza de Tests

```bash
# Limpiar archivos de cobertura
rm -rf coverage/

# Limpiar cache de tests
npm test -- --clearCache

# Resetear base de datos de pruebas
npm run test:db:reset
```

---

## 📚 Comandos Rápidos

### Backend

```bash
cd backend

# Tests unitarios
npm test

# Tests con cobertura
npm test -- --coverage

# Tests en modo watch
npm run test:watch

# Test específico
npm test -- AuthService.test.ts
```

### Frontend

```bash
cd frontend

# Tests unitarios
npm test

# Tests con cobertura
npm test -- --coverage

# Tests E2E
npx playwright test

# Tests E2E con UI
npx playwright test --ui
```

### Todo el Proyecto

```bash
# Desde raíz
# Backend
cd backend && npm test && cd ..

# Frontend
cd frontend && npm test && cd ..

# E2E
cd frontend && npx playwright test && cd ..
```

---

## 🎯 Estrategia de Testing Recomendada

### Desarrollo Diario

1. **Tests unitarios** mientras desarrollas
2. **Tests de integración** antes de commit
3. **Tests E2E** antes de merge a develop

### Antes de Release

1. ✅ Todos los tests unitarios pasan
2. ✅ Todos los tests de integración pasan
3. ✅ Todos los tests E2E pasan
4. ✅ Cobertura > 70% (backend) y > 60% (frontend)
5. ✅ Testing manual de funcionalidades críticas
6. ✅ Revisión de código

---

## 📖 Recursos Adicionales

- [Documentación de Vitest](https://vitest.dev/)
- [Documentación de Jest](https://jestjs.io/)
- [Documentación de Playwright](https://playwright.dev/)
- [React Testing Library](https://testing-library.com/react)
- [Guía de Testing de Express](https://expressjs.com/en/guide/testing.html)

---

**Última actualización**: 2024-01-16

**Mantenedor**: Equipo DobackSoft
