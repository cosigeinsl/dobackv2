/**
 * Script Node.js para aplicar migración 011
 * Usa la configuración del backend para conectarse
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '../../backend/config.env') });
require('dotenv').config({ path: path.join(__dirname, '../../backend/.env') });

// Parsear DATABASE_URL
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
    console.error('❌ ERROR: DATABASE_URL no encontrada en variables de entorno');
    process.exit(1);
}

// Crear pool de conexión
const pool = new Pool({
    connectionString: databaseUrl
});

async function applyMigration() {
    const client = await pool.connect();
    
    try {
        console.log('========================================');
        console.log('  APLICANDO MIGRACIÓN 011');
        console.log('  Sistema de Ejercicios de Estudiantes');
        console.log('========================================');
        console.log('');

        // Leer archivo SQL
        const migrationFile = path.join(__dirname, '011_add_student_exercises.sql');
        const sql = fs.readFileSync(migrationFile, 'utf8');

        console.log('✅ Archivo de migración leído');
        console.log('📝 Aplicando migración...');
        console.log('');

        // Ejecutar migración
        await client.query(sql);

        console.log('');
        console.log('✅ MIGRACIÓN 011 APLICADA EXITOSAMENTE');
        console.log('');
        console.log('Cambios aplicados:');
        console.log('  • Campo correct_answers agregado a case_studies');
        console.log('  • Tabla student_exercises creada');
        console.log('  • Campo exercise_id agregado a evaluations');
        console.log('  • Índices y triggers creados');
        console.log('');

        // Verificar
        const checkTable = await client.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_name = 'student_exercises'
            );
        `);
        
        const checkField1 = await client.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.columns 
                WHERE table_name = 'case_studies' AND column_name = 'correct_answers'
            );
        `);
        
        const checkField2 = await client.query(`
            SELECT EXISTS (
                SELECT FROM information_schema.columns 
                WHERE table_name = 'evaluations' AND column_name = 'exercise_id'
            );
        `);

        console.log('Verificación:');
        console.log(`  • Tabla student_exercises: ${checkTable.rows[0].exists ? '✅' : '❌'}`);
        console.log(`  • Campo correct_answers: ${checkField1.rows[0].exists ? '✅' : '❌'}`);
        console.log(`  • Campo exercise_id: ${checkField2.rows[0].exists ? '✅' : '❌'}`);
        console.log('');

        if (checkTable.rows[0].exists && checkField1.rows[0].exists && checkField2.rows[0].exists) {
            console.log('========================================');
            console.log('  MIGRACIÓN COMPLETADA EXITOSAMENTE');
            console.log('========================================');
            process.exit(0);
        } else {
            console.log('⚠️  Algunas verificaciones fallaron');
            process.exit(1);
        }

    } catch (error) {
        console.error('');
        console.error('❌ ERROR aplicando migración:');
        console.error(error.message);
        console.error('');
        process.exit(1);
    } finally {
        client.release();
        await pool.end();
    }
}

applyMigration();
