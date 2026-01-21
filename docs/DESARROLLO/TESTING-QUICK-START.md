# ⚡ Testing Quick Start - DobackSoft

## 🚀 Inicio Rápido

### Ejecutar Todos los Tests

**Windows (PowerShell):**
```powershell
.\scripts\testing\test-completo.ps1
```

**Linux/Mac:**
```bash
./scripts/testing/test-completo.sh
```

### Opciones Disponibles

```bash
# Solo backend
./scripts/testing/test-completo.sh --backend

# Solo frontend
./scripts/testing/test-completo.sh --frontend

# Solo E2E
./scripts/testing/test-completo.sh --e2e

# Con cobertura
./scripts/testing/test-completo.sh --coverage

# Modo watch (desarrollo)
./scripts/testing/test-completo.sh --watch

# Modo verbose
./scripts/testing/test-completo.sh --verbose
```

## 📋 Comandos Individuales

### Backend

```bash
cd backend

# Tests unitarios
npm test

# Con cobertura
npm test -- --coverage

# Modo watch
npm run test:watch

# Test específico
npm test -- AuthService.test.ts
```

### Frontend

```bash
cd frontend

# Tests unitarios
npm test

# Con cobertura
npm test -- --coverage

# Modo watch
npm test -- --watch
```

### E2E (Playwright)

```bash
cd frontend

# Instalar navegadores (primera vez)
npm run test:install

# Ejecutar todos los tests E2E
npx playwright test

# Modo UI (interactivo)
npx playwright test --ui

# Test específico
npx playwright test tests/login.spec.ts
```

## 📊 Ver Cobertura

```bash
# Backend
cd backend && npm test -- --coverage
open coverage/index.html

# Frontend
cd frontend && npm test -- --coverage
open coverage/index.html
```

## 🎯 Estrategia Recomendada

1. **Durante desarrollo**: Tests unitarios en modo watch
2. **Antes de commit**: Todos los tests unitarios
3. **Antes de merge**: Todos los tests + E2E
4. **Antes de release**: Todo + cobertura + testing manual

## 📖 Documentación Completa

Ver: `docs/DESARROLLO/GUIA-TESTING-COMPLETA.md`
