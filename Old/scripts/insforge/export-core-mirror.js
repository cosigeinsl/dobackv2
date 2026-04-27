#!/usr/bin/env node
/**
 * Export core mirror snapshot from Prisma/Postgres to JSON for InsForge labs
 * Usage:
 *   node scripts/insforge/export-core-mirror.js [--org <orgId>] [--upload]
 *     --org <orgId>   Filter by organization ID (optional)
 *     --upload        Upload the snapshot to InsForge storage bucket 'labs-artifacts'
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const OUTPUT_DIR = path.join(process.cwd(), 'insforge', 'artifacts', 'core-mirror');
const DEFAULT_SESSION_LIMIT = Number(process.env.INSFORGE_MIRROR_SESSION_LIMIT || 200);
const DEFAULT_EVENT_LIMIT = Number(process.env.INSFORGE_MIRROR_EVENT_LIMIT || 500);
const DEFAULT_ALERT_LIMIT = Number(process.env.INSFORGE_MIRROR_ALERT_LIMIT || 300);

// --- HELPERS ---

function anonymizeEmail(email) {
  if (!email) return null;
  const [local, domain] = String(email).split('@');
  return `${local.slice(0, 2)}***@${domain || 'labs.local'}`;
}

function anonymizeName(name) {
  if (!name) return 'Usuario Labs';
  return `${String(name).slice(0, 1)}***`;
}

// --- MAIN LOGIC ---

async function main() {
  const args = process.argv.slice(2);
  const orgArg = args.find((arg) => arg.startsWith('--org='));
  const orgId = orgArg ? orgArg.split('=')[1] : null;
  const upload = args.includes('--upload');

  const whereOrg = orgId ? { id: orgId } : {};

  console.log(`📦 Exporting core mirror snapshot...`);
  console.log(`   Filter: ${orgId || '(all organizations)'}`);
  console.log(`   Limits: sessions=${DEFAULT_SESSION_LIMIT}, events=${DEFAULT_EVENT_LIMIT}, alerts=${DEFAULT_ALERT_LIMIT}`);

  // 1. Organizations
  const organizations = await prisma.organization.findMany({
    where: whereOrg,
    select: {
      id: true,
      name: true,
      viewMode: true,
      anonymize: true,
      updatedAt: true,
    },
    orderBy: { name: 'asc' },
  });

  // 2. Users (filtered by org if set)
  const organizationIds = organizations.map((org) => org.id);
  const users = await prisma.user.findMany({
    where: organizationIds.length > 0 ? { organizationId: { in: organizationIds } } : {},
    select: {
      id: true,
      organizationId: true,
      email: true,
      name: true,
      role: true,
      status: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: 'desc' },
  });

  // 3. Vehicles
  const vehicles = await prisma.vehicle.findMany({
    where: organizationIds.length > 0 ? { organizationId: { in: organizationIds } } : {},
    select: {
      id: true,
      organizationId: true,
      userId: true,
      name: true,
      identifier: true,
      licensePlate: true,
      type: true,
      status: true,
      active: true,
      updatedAt: true,
    },
    orderBy: { updatedAt: 'desc' },
  });

  // 4. Sessions (limited)
  const sessions = await prisma.session.findMany({
    where: organizationIds.length > 0 ? { organizationId: { in: organizationIds } } : {},
    select: {
      id: true,
      organizationId: true,
      vehicleId: true,
      userId: true,
      startTime: true,
      endTime: true,
      status: true,
      type: true,
      source: true,
      updatedAt: true,
    },
    orderBy: { startTime: 'desc' },
    take: DEFAULT_SESSION_LIMIT,
  });

  const sessionIds = sessions.map((s) => s.id);
  const vehicleIds = vehicles.map((v) => v.id);

  // 5. Events (from stability_events via event table mapping? we'll use Event for now as placeholder)
  // NOTE: In production, 'Event' comes from many sources; stability_events is a cleaner source for mirror.
  // For phase 1, we'll use Event but flag this as a known limitation to refine later.
  const events = await prisma.event.findMany({
    where: organizationIds.length > 0 ? { organizationId: { in: organizationIds } } : {},
    select: {
      id: true,
      organizationId: true,
      type: true,
      status: true,
      timestamp: true,
      source: true,
      confidence: true,
      data: true,
      displayData: true,
    },
    orderBy: { timestamp: 'desc' },
    take: DEFAULT_EVENT_LIMIT,
  });

  // 6. Alerts (limited)
  const alerts = await prisma.alert.findMany({
    where: organizationIds.length > 0 ? { organizationId: { in: organizationIds } } : {},
    select: {
      id: true,
      organizationId: true,
      vehicleId: true,
      type: true,
      severity: true,
      title: true,
      description: true,
      acknowledged: true,
      resolvedAt: true,
      metadata: true,
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: 'desc' },
    take: DEFAULT_ALERT_LIMIT,
  });

  // Build final payload
  const payload = {
    exportedAt: new Date().toISOString(),
    counts: {
      organizations: organizations.length,
      users: users.length,
      vehicles: vehicles.length,
      sessions: sessions.length,
      events: events.length,
      alerts: alerts.length,
    },
    organizations: organizations.map((org) => ({
      id: org.id,
      name: org.name,
      viewMode: org.viewMode,
      anonymize: org.anonymize,
      sourceUpdatedAt: org.updatedAt,
    })),
    users: users.map((user) => ({
      id: user.id,
      organizationId: user.organizationId,
      email: anonymizeEmail(user.email),
      displayName: anonymizeName(user.name),
      role: user.role,
      status: user.status,
      sourceUpdatedAt: user.updatedAt,
    })),
    vehicles,
    sessions,
    events: events.map((event) => ({
      id: event.id,
      organizationId: event.organizationId,
      type: event.type,
      status: event.status,
      eventTimestamp: event.timestamp,
      source: event.source,
      confidence: event.confidence,
      data: event.data,
      displayData: event.displayData,
    })),
    alerts,
  };

  // Ensure output dir exists
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Write JSON file
  const fileName = `core-mirror-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const outputPath = path.join(OUTPUT_DIR, fileName);

  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2));
  console.log(`💾 Snapshot written: ${outputPath}`);

  // Optional: upload to InsForge storage
  if (upload) {
    const storageKey = `core-mirror/${fileName}`;
    console.log(`📤 Uploading to InsForge storage: labs-artifacts/${storageKey}...`);
    execSync(
      `npx @insforge/cli storage upload "${outputPath}" --bucket labs-artifacts --key "${storageKey}"`,
      { stdio: 'inherit' }
    );
    console.log(`✅ Upload complete.`);
  }

  await prisma.$disconnect();
}

// Run
main().catch(async (error) => {
  console.error('❌ Export failed:', error);
  await prisma.$disconnect();
  process.exit(1);
});