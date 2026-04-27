/**
 * Trello Daily Check-in Script
 * 
 * Crea una card de check-in matutino en Trello para tracking de productividad personal.
 * 
 * Uso:
 *   npx ts-node scripts/trello-daily-checkin.ts
 *   npx ts-node scripts/trello-daily-checkin.ts "Hoy: test DOBACK000, cerrar bug X" "Teletrabajo: SÍ"
 * 
 * Variables de entorno requeridas (ver .env.trello.example):
 *   TRELLO_API_KEY
 *   TRELLO_TOKEN
 *   TRELLO_BOARD_ID
 *   TRELLO_DEVELOPMENT_LIST_ID (opcional, se crea auto si no existe)
 */

import axios from 'axios';
import * as dotenv from 'dotenv';
import * as readline from 'readline';
import * as path from 'path';
import * as fs from 'fs';

// Cargar .env.trello si existe, si no usar .env
const trelloEnvPath = path.join(process.cwd(), '.env.trello');
if (fs.existsSync(trelloEnvPath)) {
  dotenv.config({ path: trelloEnvPath });
} else {
  dotenv.config();
}

// Configuración
const TRELLO_API_KEY = process.env.TRELLO_API_KEY;
const TRELLO_TOKEN = process.env.TRELLO_TOKEN;
const TRELLO_BOARD_ID = process.env.TRELLO_BOARD_ID;
const DEVELOPMENT_LIST_NAME = 'Desarrollo - Antonio';

// Validar configuración
if (!TRELLO_API_KEY || !TRELLO_TOKEN || !TRELLO_BOARD_ID) {
  console.error('❌ Faltan variables de entorno: TRELLO_API_KEY, TRELLO_TOKEN, TRELLO_BOARD_ID');
  console.error('   Copia .env.trello.example a .env.trello y completa los valores');
  process.exit(1);
}

// Client Trello
const trelloApi = axios.create({
  baseURL: 'https://api.trello.com/1',
  params: {
    key: TRELLO_API_KEY,
    token: TRELLO_TOKEN
  }
});

// Interfaces
interface CheckInData {
  fecha: string;
  hoyVoyA: string;
  bloqueador: string;
  teletrabajo: string;
}

// Helper: obtener listas del board
async function getBoardLists(): Promise<Record<string, string>> {
  const { data: lists } = await trelloApi.get(`/boards/${TRELLO_BOARD_ID}/lists`);
  const listMap: Record<string, string> = {};
  lists.forEach((list: any) => {
    listMap[list.name.toLowerCase()] = list.id;
  });
  return listMap;
}

// Helper: crear lista si no existe
async function ensureList(name: string, listMap: Record<string, string>): Promise<string> {
  if (listMap[name.toLowerCase()]) {
    return listMap[name.toLowerCase()];
  }
  
  console.log(`📋 Creando lista "${name}"...`);
  const { data: newList } = await trelloApi.post(`/boards/${TRELLO_BOARD_ID}/lists`, {
    name: name
  });
  
  listMap[name.toLowerCase()] = newList.id;
  return newList.id;
}

// Helper: formatear fecha
function formatDate(date: Date): string {
  return date.toLocaleDateString('es-ES', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

// Helper: obtener emoji del día
function getDayEmoji(): string {
  const day = new Date().getDay();
  const emojis = ['😴', '💪', '🚀', '🔥', '⚡', '🎉', '🛋️']; // Dom a Sáb
  return emojis[day];
}

// Helper: leer input del usuario
function askQuestion(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });
  
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

// Generar contenido de la card
function generateCardContent(data: CheckInData): { name: string; desc: string } {
  const emoji = getDayEmoji();
  const cardName = `${emoji} [${data.fecha}] Check-in`;
  
  let desc = `## Check-in Diario\n\n`;
  desc += `**Fecha:** ${data.fecha}\n\n`;
  desc += `### Hoy voy a:\n${data.hoyVoyA}\n\n`;
  desc += `### Bloqueador:\n${data.bloqueador}\n\n`;
  desc += `### Teletrabajo:\n${data.teletrabajo}\n\n`;
  desc += `---\n`;
  desc += `*Check-in generado automáticamente a las ${new Date().toLocaleTimeString('es-ES')}*`;
  
  return { name: cardName, desc };
}

// Función principal
async function main(): Promise<void> {
  console.log('🌅 Trello Daily Check-in\n');
  
  try {
    // Verificar conexión
    await trelloApi.get(`/boards/${TRELLO_BOARD_ID}`);
    console.log('✅ Conexión con Trello verificada');
    
    // Obtener o crear lista
    const listMap = await getBoardLists();
    const listId = await ensureList(DEVELOPMENT_LIST_NAME, listMap);
    console.log(`✅ Lista "${DEVELOPMENT_LIST_NAME}" lista\n`);
    
    // Obtener fecha de hoy
    const today = new Date();
    const fechaStr = today.toISOString().split('T')[0]; // YYYY-MM-DD
    const fechaDisplay = formatDate(today);
    
    // Verificar si ya hay check-in hoy
    const { data: cards } = await trelloApi.get(`/lists/${listId}/cards`);
    const existingCard = cards.find((card: any) => card.name.includes(`[${fechaStr}]`));
    
    if (existingCard) {
      console.log(`⚠️  Ya existe un check-in para hoy:`);
      console.log(`   ${existingCard.name}`);
      console.log(`\n¿Quieres actualizarlo? (s/n)`);
      const answer = await askQuestion('> ');
      
      if (answer.toLowerCase() !== 's') {
        console.log('Cancelado.');
        process.exit(0);
      }
    }
    
    // Leer datos del check-in (de argumentos o interactivo)
    let checkInData: CheckInData;
    
    if (process.argv.length >= 4) {
      // Modo argumentos
      checkInData = {
        fecha: fechaStr,
        hoyVoyA: process.argv[2] || 'No especificado',
        bloqueador: process.argv[3] || 'Ninguno',
        teletrabajo: process.argv[4] || 'No especificado'
      };
    } else {
      // Modo interactivo
      console.log(`📅 Fecha: ${fechaDisplay}\n`);
      
      const hoyVoyA = await askQuestion('🎯 Hoy voy a: ');
      const bloqueador = await askQuestion('🚧 Bloqueador (o "ninguno"): ');
      const teletrabajo = await askQuestion('🏠 Teletrabajo (SÍ/NO/descripción): ');
      
      checkInData = {
        fecha: fechaStr,
        hoyVoyA: hoyVoyA || 'No especificado',
        bloqueador: bloqueador || 'Ninguno',
        teletrabajo: teletrabajo || 'No especificado'
      };
    }
    
    // Generar card
    const { name, desc } = generateCardContent(checkInData);
    
    if (existingCard) {
      // Actualizar existente
      await trelloApi.put(`/cards/${existingCard.id}`, {
        name: name,
        desc: desc
      });
      console.log(`\n✅ Check-in actualizado: ${name}`);
    } else {
      // Crear nueva
      const { data: newCard } = await trelloApi.post('/cards', {
        idList: listId,
        name: name,
        desc: desc,
        pos: 'top',
        due: null
      });
      console.log(`\n✅ Check-in creado: ${name}`);
      console.log(`   URL: ${newCard.url}`);
    }
    
  } catch (error: any) {
    console.error('\n❌ Error:', error.message);
    if (error.response) {
      console.error('   Status:', error.response.status);
      console.error('   Data:', error.response.data);
    }
    process.exit(1);
  }
}

// Ejecutar
if (require.main === module) {
  main();
}

export { main as dailyCheckin };
