module.exports = {
    root: true,
    env: {
        browser: true,
        es2021: true,
        node: true,
    },
    extends: [
        'eslint:recommended',
        'plugin:@typescript-eslint/recommended',
        'plugin:react/recommended',
        'plugin:react-hooks/recommended',
    ],
    parser: '@typescript-eslint/parser',
    parserOptions: {
        ecmaFeatures: {
            jsx: true,
        },
        ecmaVersion: 12,
        sourceType: 'module',
    },
    plugins: ['@typescript-eslint', 'react', 'react-hooks'],
    rules: {
        // Regla ROTA en AGENTS.md: migrar console.log a logger. Ver docs/BACKLOG-CONSOLE-LOG.md
        'no-console': ['warn', { allow: ['warn', 'error'] }],
        'react/prop-types': 'off',
        'react/react-in-jsx-scope': 'off',
        '@typescript-eslint/explicit-module-boundary-types': 'off',
        '@typescript-eslint/no-explicit-any': 'warn',
        '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
        // bundle-barrel-imports: evitar barrel de MUI; usar path imports (ej. @mui/material/Box)
        'no-restricted-imports': ['warn', {
            paths: [
                { name: '@mui/material', message: "Use path imports e.g. import Box from '@mui/material/Box'" },
                { name: '@mui/icons-material', message: "Use path imports e.g. import Delete from '@mui/icons-material/Delete'" },
            ],
        }],
        'no-case-declarations': 'warn',
        '@typescript-eslint/no-empty-interface': 'warn',
        '@typescript-eslint/no-non-null-assertion': 'warn',
    },
    settings: {
        react: {
            version: 'detect',
        },
    },
}; 