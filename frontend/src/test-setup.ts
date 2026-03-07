// Mock localStorage
const localStorageMock = {
    getItem: (_key: string) => null,
    setItem: (_key: string, _value: string) => { /* noop */ },
    removeItem: (_key: string) => { /* noop */ },
    clear: () => { /* noop */ },
    key: (_index: number) => null,
    length: 0
};

global.localStorage = localStorageMock;

// Mock window (para tests en Node - api.ts usa window.location)
global.window = {
    localStorage: localStorageMock,
    location: { hostname: 'localhost', protocol: 'http:' },
} as unknown as Window;

// Configuración global para las pruebas
process.env.NODE_ENV = 'test'; 