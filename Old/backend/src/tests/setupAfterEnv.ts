import { prisma } from '../config/database';

// Limpiar la base de datos después de cada prueba (solo en entorno test con BD dedicada)
// Tablas: GestorDeEvento (eventos), User, Vehicle, Session
afterEach(async () => {
    try {
        const tables = ['GestorDeEvento', 'User', 'Vehicle', 'Session'];
        for (const table of tables) {
            await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${table}" CASCADE;`);
        }
    } catch (e) {
        // Ignorar si las tablas no existen o hay restricciones FK
    }
});

afterAll(async () => {
    await prisma.$disconnect();
}); 