# Session Auditor System — Design Document

## 1. Executive Summary

The Session Auditor is a post-hoc analysis system that loads any session from the existing DobackSoft V3 database, reconstructs its full lifecycle (ingestion, processing, event detection, KPI calculation), validates its integrity against a categorized rule engine, and produces a scored audit report with actionable findings. It plugs into the existing architecture (Express + Prisma + React) without modifying any ingestion pipeline code, operating purely as a read-only analysis layer.

The system addresses the S2 Auditability gap score of 5.0/10 by:
- Persisting `StabilityProcessingMeta` as audit snapshots (currently only in logs)
- Creating explicit measurement-to-event traceability
- Versioning audit rules so results are reproducible
- Enabling side-by-side comparison of old vs. new audit runs

MVP scope: 1-2 weeks, focusing on session recovery, 15-20 core validation rules, a scored report, and a 4-zone dashboard (search, summary, findings, raw).

---

## 2. General Architecture

```
                        ┌─────────────────────────────────┐
                        │      Frontend (React 18)        │
                        │  SessionAuditorDashboard.tsx     │
                        │  [Search][Summary][Timeline]     │
                        │  [Findings][Comparison][Raw]     │
                        └──────────────┬──────────────────┘
                                       │ REST
                        ┌──────────────▼──────────────────┐
                        │   /api/audit/*                   │
                        │   AuditController.ts             │
                        │   authenticate → requireOrg      │
                        └──────────────┬──────────────────┘
                                       │
              ┌────────────────────────▼────────────────────────┐
              │            SessionAuditorService.ts             │
              │  orchestrates: Recovery → Validation → Scoring  │
              └───┬──────────┬──────────┬──────────┬───────────┘
                  │          │          │          │
         ┌───────▼──┐ ┌─────▼────┐ ┌───▼───┐ ┌───▼───────┐
         │ Recovery  │ │ Rule     │ │Scoring│ │ Snapshot  │
         │ Service   │ │ Engine   │ │Engine │ │ Service   │
         │(load all  │ │(temporal,│ │(weight│ │(persist   │
         │ session   │ │ data,    │ │ & calc│ │ audit to  │
         │ data)     │ │ business)│ │ score)│ │ DB)       │
         └───────────┘ └──────────┘ └───────┘ └───────────┘
                  │
         ┌───────▼──────────────┐
         │  Existing Prisma DB  │
         │  Session, GPS,       │
         │  Stability, CAN,     │
         │  Rotativo, Events,   │
         │  Evidence, etc.      │
         └──────────────────────┘
```

Key design decisions:
- **Read-only on existing data**: The auditor never writes to Session, measurements, or events. It only reads them and writes to new `SessionAudit*` tables.
- **Batch-safe queries**: With 56.6M stability rows, all measurement queries use cursor-based streaming or aggregate SQL with session-scoped WHERE clauses and existing indexes.
- **Multi-tenant by default**: Every query filters by `organizationId` via the existing `requireOrg` middleware.

---

## 3. Data Model (New Prisma Models)

```prisma
enum AuditStatus {
  RUNNING
  COMPLETED
  FAILED
}

enum AuditFindingSeverity {
  CRITICAL
  HIGH
  MEDIUM
  LOW
  INFO
}

model SessionAudit {
  id                String               @id @default(dbgenerated("gen_random_uuid()"))
  sessionId         String
  organizationId    String
  triggeredBy       String               // userId or "SYSTEM"
  status            AuditStatus          @default(RUNNING)
  ruleEngineVersion String               // e.g. "1.0.0"
  integrityScore    Float?               // 0.0 - 100.0
  scoreBreakdown    Json?                // { temporal: 95, sequential: 100, data: 80, ... }
  overallStatus     String?              // "PASS" | "WARN" | "FAIL"
  summary           Json?                // { totalRules, passed, failed, warnings, ... }
  sessionSnapshot   Json?                // frozen session metadata at audit time
  configSnapshot    Json?                // VehicleConfiguration + Lens at audit time
  durationMs        Int?
  errorMessage      String?
  createdAt         DateTime             @default(now())
  updatedAt         DateTime             @updatedAt

  Session           Session              @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  Organization      Organization         @relation(fields: [organizationId], references: [id])
  findings          SessionAuditFinding[]

  @@index([sessionId])
  @@index([organizationId, createdAt(sort: Desc)])
  @@index([status])
}

model SessionAuditFinding {
  id              String                @id @default(dbgenerated("gen_random_uuid()"))
  auditId         String
  ruleId          String                // e.g. "TEMPORAL_001"
  ruleVersion     String
  category        String                // temporal | sequential | state | data | functional | business
  severity        AuditFindingSeverity
  title           String
  description     String
  evidence        Json?                 // { measurementIds, timestamps, values, expected vs actual }
  recommendation  String?
  passed          Boolean
  score           Float?
  createdAt       DateTime              @default(now())

  SessionAudit    SessionAudit          @relation(fields: [auditId], references: [id], onDelete: Cascade)

  @@index([auditId])
  @@index([category])
  @@index([severity])
}

model AuditRuleDefinition {
  id          String   @id @default(dbgenerated("gen_random_uuid()"))
  ruleId      String   @unique
  version     String   @default("1.0")
  category    String
  name        String
  description String
  severity    AuditFindingSeverity
  weight      Float    @default(1.0)
  enabled     Boolean  @default(true)
  config      Json?    // rule-specific thresholds
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([category])
  @@index([enabled])
}
```

---

## 4. Functional Flow

### Step 1: Session Recovery (`SessionRecoveryService.ts`)

15 parallel queries loading all session data using existing indexes:
1. Session + Vehicle + VehicleConfiguration
2. GPS: count + first/last 10 + aggregate stats (AVG/MIN/MAX via raw SQL)
3. Stability: count + boundary samples + stats (never SELECT * on 56.6M rows)
4. CAN: count + boundary samples
5. Rotativo: all (small count per session)
6. stability_events: all events for session
7. Evidence: all links
8. SessionProcessingReport
9. ProcessingLog
10. DataQualityMetrics
11. ArchivoSubido (uploaded files)
12. OperationalKey
13. SpeedViolation
14. AuditLog (existing trail)
15. Lens (active at session time)

### Step 2: Validation (`AuditRuleEngine.ts`)

Execute all enabled rules. Each rule implements:
```typescript
interface AuditRule {
  id: string;
  evaluate(context: AuditContext): Promise<AuditRuleResult>;
}
```

### Step 3: Scoring (`AuditScoringEngine.ts`)

```
integrityScore = SUM(rule.weight * rule.score) / SUM(rule.weight) * 100

overallStatus:
  PASS: score >= 80 AND no CRITICAL findings
  WARN: score >= 50 OR has HIGH findings
  FAIL: score < 50 OR has CRITICAL findings
```

### Step 4: Persistence (`AuditSnapshotService.ts`)

Write `SessionAudit` + findings in single transaction. Snapshots are immutable.

---

## 5. Rule Catalog (22 rules, 6 categories)

### Temporal
| ID | Name | Logic | Severity |
|----|------|-------|----------|
| TEMP_001 | endTime before startTime | `endTime < startTime` | CRITICAL |
| TEMP_002 | Impossible duration | >24h or <1s | HIGH |
| TEMP_003 | GPS outside session window | timestamp < start-5min or > end+5min | HIGH |
| TEMP_004 | Stability outside session | Same for stability | HIGH |
| TEMP_005 | GPS gap > 5min | Consecutive gap > 300s | MEDIUM |
| TEMP_006 | Rotativo without GPS coverage | No GPS within 30s of state change | LOW |

### Sequential
| SEQQ_001 | Missing processing report | null for COMPLETED session | HIGH |
| SEQ_002 | Processing shows ERROR | Any log status ERROR | HIGH |
| SEQ_003 | No events for long session | >30min with 0 events | MEDIUM |
| SEQ_004 | Events without evidence | No matching Evidence row | MEDIUM |

### State
| STATE_001 | COMPLETED but no endTime | status COMPLETED, endTime null | CRITICAL |
| STATE_002 | ERROR with measurements | Has data but ERROR status | MEDIUM |
| STATE_003 | Rotativo vs operational keys | State conflicts | MEDIUM |

### Data Integrity
| DATA_001 | GPS count mismatch | Actual vs metadata | HIGH |
| DATA_002 | Missing sensor data | COMPLETED with 0 stability | CRITICAL |
| DATA_003 | GPS quality below 50% | DataQualityMetrics check | HIGH |
| DATA_004 | SI values out of range | Outside [0, 1] | HIGH |
| DATA_005 | Roll physically impossible | Exceeds vehicle-type limits | CRITICAL |

### Functional
| FUNC_001 | No vehicle configuration | VehicleConfig null | HIGH |
| FUNC_002 | Default params used | Default trackWidth/cgHeight | MEDIUM |

### Business
| BIZ_001 | DRS threshold inconsistency | GRAVE events but high SI | HIGH |
| BIZ_002 | Speed violations without GPS quality | Poor hdop | HIGH |

---

## 6. API Endpoints

```
POST   /api/audit/session/:sessionId        → Trigger audit
GET    /api/audit/session/:sessionId         → Get latest audit
GET    /api/audit/session/:sessionId/history → List all audits
GET    /api/audit/:auditId                   → Get audit + findings
GET    /api/audit/:auditId/findings          → Findings (filterable)
GET    /api/audit/list                       → List audits (paginated)
POST   /api/audit/compare                    → Compare two audits
GET    /api/audit/rules                      → List rules (admin)
GET    /api/audit/stats                      → Aggregate stats
```

---

## 7. Dashboard (6 Zones)

**Zone 1: Search** — Vehicle selector, date range, status filter, session ID input, "Run Audit" button
**Zone 2: Summary** — Score gauge (0-100), status badge (PASS/WARN/FAIL), measurement counts, duration
**Zone 3: Timeline** — Recharts horizontal timeline with event markers colored by severity
**Zone 4: Findings** — Table sorted by severity, expandable with evidence + recommendation
**Zone 5: Comparison** — Expected vs actual, old audit vs new audit diff
**Zone 6: Raw JSON** — Expandable drawer with full audit data, copy-to-clipboard

---

## 8. Implementation Phases

### MVP (Days 1-10)

**Backend (Days 1-5):**
1. Add 3 Prisma models + migration
2. `backend/src/services/audit/SessionRecoveryService.ts`
3. `backend/src/services/audit/AuditRuleEngine.ts` + 15 MVP rules
4. `backend/src/services/audit/AuditScoringEngine.ts`
5. `backend/src/services/audit/AuditSnapshotService.ts`
6. `backend/src/controllers/AuditController.ts` + `backend/src/routes/audit.ts`

**Frontend (Days 6-8):**
7. `frontend/src/pages/SessionAuditorPage.tsx` — Zones 1, 2, 4, 6
8. `frontend/src/api/audit.ts`
9. Route registration

**Testing (Days 9-10):**
10. Test against real sessions (2302 available)
11. Performance test on highest measurement count sessions

### V2 (Weeks 3-4)
- Zone 3 timeline + Zone 5 comparison
- Remaining 7 rules
- Batch audit (all sessions for vehicle/date range)
- Audit history + dual-run diff

### Vision (Weeks 5-8)
- VehicleConfiguration changelog (addresses S2 gap)
- StabilityProcessingMeta persistence
- Scheduled nightly audits via cron
- Custom rule creation admin UI
- PDF export via existing pdfExportService
- AI-generated audit narrative via AIService

---

## 9. Risks and Key Decisions

| Risk | Mitigation |
|------|------------|
| Performance on 56.6M rows | Never SELECT * on stability. Use COUNT + aggregates via raw SQL. Targeted windows only. |
| Audit takes too long | 60s timeout. Gap detection on GPS (~2,260/session) not stability (~24,600/session). |
| Rule version drift | Every finding stores ruleVersion. SessionAudit stores ruleEngineVersion. |
| Multi-tenant leak | All queries include organizationId. requireOrg middleware enforced. |
| Schema migration risk | All new models are additive. No ALTER on existing tables. |

### Key Decisions
1. **Read-only**: Never modifies existing data. Non-negotiable for judicial auditability.
2. **Rules as TypeScript classes**: Allows complex logic (targeted measurement queries). DB stores metadata + thresholds only.
3. **Aggregates over full scans**: SQL AVG/MIN/MAX/STDDEV instead of loading rows to Node.js.
4. **Snapshot immutability**: COMPLETED audits never modified. New audit = new row.
5. **Weighted scoring**: CRITICAL=3.0, HIGH=2.0, MEDIUM=1.0, LOW=0.5.

---

## 10. File Structure

```
backend/src/services/audit/
├── SessionRecoveryService.ts    — parallel data loading
├── AuditRuleEngine.ts           — rule registry + execution
├── AuditScoringEngine.ts        — weighted scoring
├── AuditSnapshotService.ts      — persist results
├── types.ts                     — AuditContext, AuditRule interfaces
└── rules/
    ├── temporal/
    │   ├── TEMP_001_EndBeforeStart.ts
    │   ├── TEMP_002_ImpossibleDuration.ts
    │   └── ...
    ├── data/
    │   ├── DATA_001_GpsCountMismatch.ts
    │   └── ...
    ├── sequential/
    ├── state/
    ├── functional/
    └── business/

backend/src/controllers/AuditController.ts
backend/src/routes/audit.ts

frontend/src/pages/SessionAuditorPage.tsx
frontend/src/api/audit.ts
```
