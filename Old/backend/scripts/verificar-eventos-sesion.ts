import { PrismaClient } from '@prisma/client';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

async function getSessionStabilityEvents(sessionId: string) {
  try {
    const session = await prisma.session.findUnique({
      where: {
        id: sessionId,
      },
      include: {
        stability_events: true,
      },
    });

    if (session) {
      logger.info(`Session ID: ${session.id}`);
      logger.info(`Vehicle ID: ${session.vehicleId}`);
      logger.info(`Stability Events for Session ${sessionId}:`);
      if (session.stability_events.length > 0) {
        session.stability_events.forEach((event) => {
          logger.info(`  - Event ID: ${event.id}, Type: ${event.type}, Severity: ${event.severity}, Timestamp: ${event.timestamp}`);
        });
      } else {
        logger.info(`  No stability events found for session ${sessionId}.`);
      }
    } else {
      logger.info(`Session with ID ${sessionId} not found.`);
    }
  } catch (error) {
    logger.error(`Error fetching stability events for session ${sessionId}:`, error);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const sessionIdArg = process.argv[2]?.trim();

  if (sessionIdArg) {
    logger.info(`Checking stability events for session (from argument): ${sessionIdArg}\n`);
    await getSessionStabilityEvents(sessionIdArg);
    return;
  }

  const limit = 50;
  const sessions = await prisma.session.findMany({
    select: { id: true, vehicleId: true },
    take: limit,
    orderBy: { startTime: 'desc' },
  });

  logger.info(`Sessions (first ${sessions.length}, most recent first):`);
  if (sessions.length === 0) {
    logger.info('No sessions found. Run after ingesting data.');
    return;
  }

  sessions.forEach((s) => logger.info(`- Session ID: ${s.id}, Vehicle ID: ${s.vehicleId}`));

  for (const s of sessions) {
    const count = await prisma.stability_events.count({ where: { session_id: s.id } });
    if (count > 0) {
      logger.info(`\nFound session with ${count} stability event(s): ${s.id}\n`);
      await getSessionStabilityEvents(s.id);
      return;
    }
  }

  logger.info(`\nNo session with stability events in first ${sessions.length}. Showing first session anyway:\n`);
  await getSessionStabilityEvents(sessions[0].id);
}

main()
  .catch((e) => {
    logger.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
