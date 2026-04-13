# InsForge Labs Mirror - Operational Guide

## Purpose
This document describes how to operate the InsForge experimental mirror for DobackSoft labs.

## Architecture
- **Source of Truth**: VPS + Docker Compose + PostgreSQL (production)
- **Mirror Target**: InsForge (read-only labs slice)
- **Direction**: Export from production → Import to InsForge (never write-back)

## Phase 1 Components (Current)
- **Mirrored Tables** (read-only in InsForge):
  - `lab_organizations`
  - `lab_users`
  - `lab_vehicles`
  - `lab_sessions`
  - `lab_events` (derived from stability/events)
  - `lab_alerts`
  - `lab_artifacts` (for snapshots, datasets, reports)
  - `mirror_sync_runs` (audit of sync runs)

- **Storage Buckets**:
  - `labs-artifacts`: Core mirror snapshots, experiment outputs
  - `labs-datasets`: Normalized datasets for analysis
  - `labs-reports`: Lab reports, PDFs, visualizations

- **Edge Functions**:
  - `ai-gateway`: Secure OpenRouter wrapper for labs AI experiments
  - `hello-insforge`: Health check and version endpoint

## Operational Procedures

### 1. Exporting Mirror Snapshot from Production
```bash
# Export latest core mirror snapshot (JSON)
node scripts/insforge/export-core-mirror.js

# Export and upload to InsForge storage in one step
node scripts/insforge/export-core-mirror.js --upload

# Export for specific organization (useful for multi-tenant testing)
node scripts/insforge/export-core-mirror.js --org <orgId> --upload
```

### 2. Importing Snapshot into InsForge
After upload, the snapshot lives in `labs-artifacts/core-mirror/<filename>.json`.
To load into InsForge mirror tables:
```bash
# Download from storage (example)
npx @insforge/cli storage download labs-artifacts/core-mirror/core-mirror-2026-04-13T10-30-00Z.json --file /tmp/snapshot.json

# Then load into InsForge using custom loader script (TBD in later phase)
# For phase 1, manual inspection is sufficient.
```

### 3. Using the Labs Edge Function
The AI labs analyzer function is available at:
```
POST https://ifaw7dz5.functions.insforge.app/ai-gateway/ai/labs/session-summary
```

Example payload:
```json
{
  "sessionData": { "id": "sess_123", "organizationId": "org_456", "startTime": "...", "endTime": "...", "status": "COMPLETED", "type": "ROUTINE" },
  "vehicleData": { "id": "veh_789", "organizationId": "org_456", "userId": "user_101", "name": "Test Vehicle", "identifier": "ABC123", "licensePlate": "XYZ-789", "type": "CAR", "status": "ACTIVE", "active": true },
  "eventSummary": { "totalEvents": 5, "criticalEvents": 0, "eventTypes": ["ACCELERATION_EVENT", "BRAKING_EVENT"] }
}
```

Response format:
```json
{
  "executiveSummary": "string",
  "stabilityAssessment": "string",
  "eventAnalysis": "string",
  "recommendations": ["string"],
  "confidence": 0.0-1.0
}
```

### 4. Verification & Smoke Tests
Run the verification script:
```bash
node scripts/insforge/verify-mirror-setup.js
```

Or manually:
1. Check health endpoints:
   - `curl https://ifaw7dz5.functions.insforge.app/hello-insforge/health`
   - `curl https://ifaw7dz5.functions.insforge.app/ai-gateway/health`
2. Verify buckets exist:
   - `npx @insforge/cli storage buckets`
3. Verify mirror tables exist:
   - `npx @insforge/cli db tables`
4. Check that no write operations are possible in phase 1 (by design).

## Safety Boundaries
- **No writes to InsForge from production** in phase 1 (export-only).
- **No raw telemetry** (GPS, Stability, CAN, Rotativo) in mirror.
- **No upload pipeline** or heavy processing in mirror.
- **No report generation engines** in mirror.
- **Secrets are never hardcoded**; all use environment variables.
- **Production stack remains unchanged and authoritative**.

## Next Phases
- Phase 2: Implement incremental sync with watermarks.
- Phase 3: Add real read-only labs edge functions (e.g., session risk analyzer).
- Phase 4: Experiment with AI/labs patterns using exported artifacts.
- Phase 5: Evaluate promotion of safe patterns to production stack.

## Contact
For questions about this mirror, refer to the SDD change `insforge-experimental-mirror` in engram.