/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    roots: ['<rootDir>/src'],
    moduleNameMapper: {
        '^@/(.*)$': '<rootDir>/src/$1'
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
    coverageThreshold: {
        global: { branches: 20, functions: 20, lines: 20, statements: 20 }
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