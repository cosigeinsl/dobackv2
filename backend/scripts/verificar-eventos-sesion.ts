
import { PrismaClient } from '@prisma/client';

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
      console.log(`Session ID: ${session.id}`);
      console.log(`Vehicle ID: ${session.vehicleId}`);
      console.log(`Stability Events for Session ${sessionId}:`);
      if (session.stability_events.length > 0) {
        session.stability_events.forEach((event) => {
          console.log(`  - Event ID: ${event.id}, Type: ${event.type}, Severity: ${event.severity}, Timestamp: ${event.timestamp}`);
        });
      } else {
        console.log(`  No stability events found for session ${sessionId}.`);
      }
    } else {
      console.log(`Session with ID ${sessionId} not found.`);
    }
  } catch (error) {
    console.error(`Error fetching stability events for session ${sessionId}:`, error);
  } finally {
    await prisma.$disconnect();
  }
}

async function main() {
  const sessionIdArg = process.argv[2]?.trim();

  if (sessionIdArg) {
    console.log(`Checking stability events for session (from argument): ${sessionIdArg}\n`);
    await getSessionStabilityEvents(sessionIdArg);
    return;
  }

  const limit = 50;
  const sessions = await prisma.session.findMany({
    select: { id: true, vehicleId: true },
    take: limit,
    orderBy: { startTime: 'desc' },
  });

  console.log(`Sessions (first ${sessions.length}, most recent first):`);
  if (sessions.length === 0) {
    console.log('No sessions found. Run after ingesting data.');
    return;
  }

  sessions.forEach((s) => console.log(`- Session ID: ${s.id}, Vehicle ID: ${s.vehicleId}`));

  for (const s of sessions) {
    const count = await prisma.stability_events.count({ where: { session_id: s.id } });
    if (count > 0) {
      console.log(`\nFound session with ${count} stability event(s): ${s.id}\n`);
      await getSessionStabilityEvents(s.id);
      return;
    }
  }

  console.log(`\nNo session with stability events in first ${sessions.length}. Showing first session anyway:\n`);
  await getSessionStabilityEvents(sessions[0].id);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
