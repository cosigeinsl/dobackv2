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
        '**/__tests__/**/*plasma*.test.ts',
        '**/__tests__/**/*PLASMA*.test.ts',
        '**/__tests__/**/*LensService*.test.ts',
        '**/__tests__/**/*AuditService*.test.ts',
        '**/__tests__/**/*Confidence*.test.ts',
        '**/__tests__/**/*Evidence*.test.ts',
        '**/__tests__/integration/*plasma*.test.ts'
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
            tsconfig: 'tsconfig.json'
        }
    },
    testEnvironmentOptions: {
        env: {
            DATABASE_URL: process.env.TEST_DATABASE_URL || 'postgresql://postgres:cosigein@localhost:5432/dobacksoft_test',
            JWT_SECRET: 'test-secret-key-for-jwt-tokens',
            NODE_ENV: 'test',
            USE_ADVANCED_DETECTOR: 'false'
        }
    },
    collectCoverage: true,
    coverageDirectory: 'coverage/plasma',
    coverageReporters: ['text', 'lcov', 'html'],
    coveragePathIgnorePatterns: [
        '/node_modules/',
        '/__tests__/',
        '/dist/',
        '/coverage/'
    ],
    coverageCollectCoverageFrom: [
        'src/services/LensService.ts',
        'src/services/AuditService.ts',
        'src/utils/confidenceCalculators.ts',
        'src/services/EventDetectorWithGPS.ts',
        'src/services/DataCorrelationService.ts',
        'src/services/parsers/RobustGPSParser.ts',
        'src/services/parsers/RobustStabilityParser.ts'
    ],
    verbose: true,
    testTimeout: 60000,  // 60s para tests de integración con BD
    clearMocks: true,
    restoreMocks: true,
    resetMocks: true,
    // Setup y teardown global
    globalSetup: '<rootDir>/src/test/setup.ts',
    globalTeardown: '<rootDir>/src/test/teardown.ts'
};
