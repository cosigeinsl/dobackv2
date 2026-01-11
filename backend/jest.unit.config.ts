/**
 * Jest config para tests UNITARIOS (sin BD)
 * 
 * Uso: npx jest --config jest.unit.config.ts
 */
import type { Config } from 'jest';

const config: Config = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    rootDir: '.',
    testMatch: ['**/tests/**/*.test.ts'],
    // NO incluye setupFilesAfterEnv para evitar conexión a BD
    moduleFileExtensions: ['ts', 'js', 'json'],
    transform: {
        '^.+\\.ts$': 'ts-jest'
    },
    clearMocks: true,
    testTimeout: 10000,
    verbose: true
};

export default config;
