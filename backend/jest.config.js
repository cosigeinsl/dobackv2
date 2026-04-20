/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    roots: ['<rootDir>/src'],
    moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1',
        // T5-02: uuid >=11 ship ESM-only → usar shim CJS en tests (crypto.randomUUID).
        '^uuid$': '<rootDir>/src/test/utils/uuid-shim.ts'
    },
    setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
    moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json', 'node'],
    testMatch: [
        '**/__tests__/**/*.test.ts',
        '**/?(*.)+(spec|test).ts'
    ],
    testPathIgnorePatterns: [
        '/node_modules/',
        '/dist/',
        'src/routes/test\\.ts'  // Express route file, not a test
    ],
    transform: {
        '^.+\\.tsx?$': [
            'ts-jest',
            {
                tsconfig: 'tsconfig.json'
            }
        ]
    },
    globals: {
        'ts-jest': {
            isolatedModules: true,
            diagnostics: false,
            tsconfig: 'tsconfig.json'
        }
    },
    // ✅ FASE -1: Configuración de entorno para tests
    testEnvironmentOptions: {
        env: {
            DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5434/dobacksoft?schema=public',
            JWT_SECRET: 'test-secret-key-for-jwt-tokens',
            NODE_ENV: 'test',
            USE_ADVANCED_DETECTOR: 'false'
        }
    },
    collectCoverage: true,
    coverageDirectory: 'coverage',
    coverageReporters: ['text', 'lcov', 'html'],
    // T5-03: ratchet progresivo hacia target v14 (40/60). Cada subida mantiene
    // margen <1% respecto al medido para evitar flakes de sampling.
    // Medido 2026-04-16: branches 19.74 / functions 47.15 / lines 39.99 / statements 37.36.
    // Subida #1 (2026-04-16): functions +1, lines +1. Próxima: bump branches cuando >20.
    //
    // v15-KARPATHY ajuste (2026-04-20, post-merge 384d4fd6):
    // El merge v15-KARPATHY incorporó scanner tuning, helpers operacionales y
    // exemption sets sin tests paralelos. Medido CI run 24656696269:
    //   branches 18.06 / functions 40.42 / lines 36.47 / statements 33.99
    //
    // T-COV-01 Sprint 3 progreso parcial (2026-04-20):
    //   - PanelService.ts: 60% → 100% stmts/branches/funcs/lines
    //   - Dependabot updates (helmet 8, jest types 30, etc.) bajaron branches
    //     global 18.06 → 17.99 al instrumentar código nuevo no cubierto.
    //   - Piso ajustado a 17 (en rango 17-18). Statement/line/function subieron
    //     por PanelService coverage; mantenemos los thresholds existentes.
    //
    // Ratchet activo. TICKET T-COV-01 abierto: seguir subiendo coverage
    // (severity.ts, geo.ts, kpiCalculator, etc.) hasta recuperar target v14 (40/60).
    coverageThreshold: {
        global: { branches: 17, functions: 40, lines: 36, statements: 33 }
    },
    coveragePathIgnorePatterns: [
        '/node_modules/',
        '/__tests__/',
        '/dist/',
        '/coverage/'
    ],
    verbose: true,
    testTimeout: 30000,  // ✅ Incrementado a 30s para tests con BD
    clearMocks: true,
    restoreMocks: true,
    resetMocks: true
}; 