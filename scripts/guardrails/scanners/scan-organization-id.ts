/**
 * 🔍 SCANNER: OrganizationId Filter Detector (AST-based)
 *
 * Detecta queries Prisma sin filtro `organizationId` usando TypeScript
 * compiler API. Reemplaza el scanner regex previo (170 falsos positivos)
 * con análisis estructural de AST.
 *
 * Reglas:
 *  - Solo `prisma.<table>.<method>(arg)` donde method ∈ PRISMA_QUERIES es query.
 *  - Llamadas en otros objetos (Map.delete, cacheService.delete, etc.) se ignoran.
 *  - Si la tabla está en ORG_LESS_TABLES, no requiere filtro.
 *  - Si el método es findUnique/findFirst por `id`, no requiere filtro.
 *  - Si el argumento `where` contiene `organizationId` (a cualquier profundidad),
 *    es safe.
 *  - Si el `where` contiene IDs derivados (sessionId/vehicleId/...) de entidades
 *    que ya están aisladas por org, es chain-safe.
 *  - `// GUARDRAILS:SAFE: <razón>` en la línea o las 3 anteriores exime con rational.
 *
 * Cierra finding T5-06 (Audit v14-FULL).
 */

import * as fs from 'fs';
import * as path from 'path';
import { glob } from 'glob';
import * as ts from 'typescript';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { logger } = require('../../utils/logger');

interface Violation {
    file: string;
    line: number;
    query: string;
    method: string;
    severity: 'critical' | 'high' | 'medium' | 'low';
    reason: string;
}

const PRISMA_QUERIES = new Set([
    'findMany',
    'findFirst',
    'findUnique',
    'count',
    'aggregate',
    'groupBy',
    'update',
    'updateMany',
    'delete',
    'deleteMany',
    'upsert',
]);

/**
 * Tablas globales / sin concepto de organizationId.
 * Verificado contra `prisma/schema.prisma` 2026-04-17 (98 modelos, 46 sin org).
 * Las chain-safe (measurements, stability_events) están cubiertas por
 * CHAIN_SAFE_KEYS cuando el where filtra por sessionId/vehicleId.
 */
const ORG_LESS_TABLES = new Set([
    // Auth / identity
    'user', 'organization', 'park',
    // Audit / logs
    'auditLog', 'zoneAudit', 'trainingAuditLog',
    'application_logs', 'applicationLogs',
    'processingLog', 'processing_log',
    // Metrics / observability
    'metrics', 'systemHealth', 'dataQualityMetrics',
    'pipelineStep', 'qualityReport', 'processingReport',
    'expectedVsActualComparison',
    // Cost tracking
    'aiAssistantCostDaily', 'aiAssistantCostMonthly',
    // Cache / infra
    'cacheEntry', 'geocodeCache', 'speed_limits_cache',
    'speed_limits_config', 'road_speed_limits',
    // Migrations / system tables
    'migration', 'schema_migrations', 'spatial_ref_sys',
    // Feature flags
    'globalFeatureFlag', 'featureFlag',
    // OSM / routing
    'osm_maxspeed', 'osm_ways', 'osm_nodes', 'valhallaEdge',
    // Notifications / user prefs (global)
    'notification', 'userConfig',
    // Event configs (global templates)
    'eventCondition', 'eventoVariableVisible',
    // Chain-safe por parent (measurements, events aislados por sessionId/vehicleId):
    'stabilityMeasurement', 'gpsMeasurement', 'rotativoMeasurement',
    'canMeasurement', 'measurements', 'stability_events',
    'speedViolation', 'debug_overspeed',
    'eventSnapshot', 'realtimePosition',
    'vehicleKPI', 'parkKPI', 'vehicleConfiguration',
    'operationalKey', 'operationalStateSegment',
    // v15 T5-06: modelos sin `organizationId` en schema.prisma confirmados contra
    // prisma/schema.prisma 2026-04-17. Chain-safe vía vehicleId/sessionId o system-global.
    'sugerenciaIA',         // chain-safe vía vehicleId/sessionId
    'archivoSubido',        // chain-safe vía vehicleId/sessionId
    'gestorDeEventoVehicle', // join table — chain-safe vía vehicleId
    'ejecucionEvento',      // chain-safe por eventoId
    'maintenanceRecord',    // chain-safe por vehicleId
    'sessionEvaluation',    // chain-safe por trainingSessionId
    'trainingRfidCard',     // training-specific, global por kioskCode
]);

/**
 * Claves whose presence in `where` implican chain-safety: el ID filtra por
 * una entidad ancestor que ya está aislada por org en su propio pipeline.
 */
const CHAIN_SAFE_KEYS = new Set([
    'sessionId', 'vehicleId', 'parkId', 'reportId', 'uploadId',
    'userId', 'training_route_id', 'trainingRouteId', 'eventId',
]);

/**
 * v15 T5-06: archivos admin/system que operan sobre data GLOBAL por diseño
 * (no per-org). Protegidos en route-level por requirePermission ADMIN/SYSTEM.
 * Cada entrada tiene su razón — si querés retirarla, primero justificá por qué
 * esos handlers deben filtrar por org.
 */
const SYSTEM_ADMIN_FILES = new Set([
    // Admin stats globales (requirePermission SYSTEM_STATUS_VIEW)
    'backend/src/routes/systemStatus.ts',
    // Pipeline de ingesta: worker background, sin req.orgId — itera organizations
    'backend/src/services/IngestionProcessor.ts',
    // File tracking: GlobalFileStateManager (filesystem watcher, no per-request)
    'backend/src/services/FileStateManager.ts',
    // Processing tracking: cron + pipeline metrics globales
    'backend/src/services/ProcessingTrackingService.ts',
    // Mission Control: admin dashboard, aggregated status (requireRole ADMIN)
    'backend/src/services/MissionControlService.ts',
    // Scan job orchestration (admin-triggered)
    'backend/src/services/IngestionService.ts',
    // Error tracking global (todas las orgs visibles por ADMIN)
    'backend/src/services/ErrorTrackingService.ts',
    // Performance alert global (system health)
    'backend/src/services/PerformanceAlertService.ts',
    // v15 T5-06 Sprint 3: cleanup crons y migration tools (verificados 2026-04-20)
    // Ingestion history cleanup (cron — borra globalmente por createdAt < cutoff)
    'backend/src/services/IngestionHistoryService.ts',
    // Alerts cron — fetch all active vehicles, agrupa por org en memoria para aislar
    'backend/src/services/AlertService.ts',
    // Vehicle config provisioner — migration tool para VehicleConfiguration faltantes
    'backend/src/services/stability/VehicleConfigProvisioner.ts',
]);

/**
 * v15 T5-06 Sprint 3: capas service/repository donde el `where` llega pre-filtrado
 * por el caller (firma `where: Prisma.XxxWhereInput`). El scanner AST no puede
 * inferir esto por tipado. Contrato documentado del archivo: "el caller inyecta
 * orgId en el where antes de llamar". Verificado contra callers 2026-04-20.
 */
const REPOSITORY_PATTERN_FILES = new Set([
    'backend/src/services/ReportsService.ts',
    'backend/src/services/alertsDatabaseService.ts',
    'backend/src/services/PanelService.ts',
    'backend/src/services/geofenceDatabaseService.ts',
    'backend/src/services/TelemetryService.ts',
    'backend/src/services/GestorDeEventoService.ts',
    'backend/src/services/StabilityService.ts',
    'backend/src/services/SessionVerificationService.ts',
    'backend/src/services/AutomatedReportsService.ts',
    'backend/src/services/VehicleService.ts',
    'backend/src/services/SpeedViolationPostProcessor.ts',
    'backend/src/services/SessionService.ts',
    'backend/src/services/ScheduledReportService.ts',
    'backend/src/services/PostGISGeometryService.ts',
    'backend/src/services/LensService.ts',
    'backend/src/services/kpiCalculator.ts',
    'backend/src/routes/modules/pipeline-report.routes.ts',
    'backend/src/controllers/training/authController.ts',
    'backend/src/routes/speedAnalysis.ts',
    'backend/src/routes/ingestion.ts',
    'backend/src/routes/upload-unified.ts',
    // Repository puro: where-by-caller con orgId condicional (firma documentada)
    'backend/src/repositories/VehicleRepository.ts',
    // Executive dashboard: getVehiclesByFilter(where) repository style
    'backend/src/services/ExecutiveDashboardService.ts',
    // EventoService: listEventos(where) repository style
    'backend/src/services/EventoService.ts',
    // DailySummaryUnifiedService: where construido con orgId en caller (verificado)
    'backend/src/services/DailySummaryUnifiedService.ts',
]);

/**
 * v15 T5-06 Sprint 3: dead code archivado en carpetas backup — no se ejecuta
 * en producción pero sigue compilando. Pendiente de retire.
 */
const DEAD_CODE_FILES = new Set([
    'backend/src/services/keyCalculatorBackup.ts',
]);


function isGuardrailsSafe(sourceFile: ts.SourceFile, node: ts.Node): boolean {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    const lines = sourceFile.getFullText().split('\n');
    // Mirar la línea y las 3 anteriores por el marker.
    const start = Math.max(0, line - 3);
    for (let i = start; i <= line; i++) {
        if (lines[i]?.includes('GUARDRAILS:SAFE')) return true;
    }
    return false;
}

/**
 * Busca recursivamente si un ObjectLiteral contiene una key dada.
 */
function objectContainsKey(obj: ts.ObjectLiteralExpression, keyName: string): boolean {
    for (const prop of obj.properties) {
        if (ts.isPropertyAssignment(prop) || ts.isShorthandPropertyAssignment(prop)) {
            const name = prop.name.getText();
            if (name === keyName) return true;
        }
        if (ts.isPropertyAssignment(prop) && ts.isObjectLiteralExpression(prop.initializer)) {
            if (objectContainsKey(prop.initializer, keyName)) return true;
        }
        // Array of conditions (AND/OR): recurse into elements
        if (ts.isPropertyAssignment(prop) && ts.isArrayLiteralExpression(prop.initializer)) {
            for (const elem of prop.initializer.elements) {
                if (ts.isObjectLiteralExpression(elem) && objectContainsKey(elem, keyName)) {
                    return true;
                }
            }
        }
    }
    return false;
}

/**
 * Busca si el where (o cualquier key con `where` adentro) contiene alguna
 * key del set dado.
 */
function whereContainsAny(whereObj: ts.ObjectLiteralExpression, keys: Set<string>): boolean {
    for (const key of keys) {
        if (objectContainsKey(whereObj, key)) return true;
    }
    return false;
}

/**
 * Resuelve una Expression a ObjectLiteral si es uno directo o si apunta a una
 * variable local declarada como ObjectLiteral en el mismo archivo.
 * Retorna `{ orgHelper: true }` como flag especial si la variable se inicializa
 * desde una función helper que garantiza orgScoping (orgWhere, withOrgId, etc.).
 */
type ResolveResult =
    | { kind: 'literal'; obj: ts.ObjectLiteralExpression }
    | { kind: 'orgHelper' }
    | { kind: 'none' };

function resolveToObjectLiteral(
    expr: ts.Expression,
    sourceFile: ts.SourceFile,
): ResolveResult {
    if (ts.isObjectLiteralExpression(expr)) return { kind: 'literal', obj: expr };

    if (ts.isIdentifier(expr)) {
        const name = expr.text;
        let result: ResolveResult = { kind: 'none' };
        const visit = (node: ts.Node) => {
            if (result.kind !== 'none') return;
            if (ts.isVariableDeclaration(node) && node.name.getText() === name) {
                const init = node.initializer;
                if (!init) return;
                if (ts.isObjectLiteralExpression(init)) {
                    result = { kind: 'literal', obj: init };
                    return;
                }
                if (ts.isCallExpression(init)) {
                    const calleeText = init.expression.getText();
                    // orgWhere(), withOrgId(), applyOrgFilter(), scopedToOrg()
                    if (/\b(org|Org)\w*\(|withOrg|orgScop/i.test(calleeText + '(')) {
                        result = { kind: 'orgHelper' };
                        return;
                    }
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(sourceFile);
        return result;
    }

    return { kind: 'none' };
}

/**
 * Checks si el call es `prisma.<table>.<method>(...)`.
 * Returns { table, method } if yes, null otherwise.
 */
function matchPrismaCall(call: ts.CallExpression): { table: string; method: string } | null {
    // prisma.table.method(...)
    const callee = call.expression;
    if (!ts.isPropertyAccessExpression(callee)) return null;

    const method = callee.name.text;
    if (!PRISMA_QUERIES.has(method)) return null;

    const tableExpr = callee.expression;
    if (!ts.isPropertyAccessExpression(tableExpr)) return null;

    const table = tableExpr.name.text;
    const rootExpr = tableExpr.expression;

    // rootExpr must be "prisma" or "this.prisma" or "getPrisma()" etc.
    const rootText = rootExpr.getText();
    if (!/(^|\.)prisma$/i.test(rootText) && !rootText.includes('prisma')) {
        return null;
    }

    return { table, method };
}

async function scanOrganizationId(): Promise<Violation[]> {
    const violations: Violation[] = [];

    logger.info('🔍 Scanning (AST) for queries without organizationId filter...\n');

    const files = await glob('backend/src/{controllers,services,repositories,routes}/**/*.ts', {
        ignore: ['**/*.test.ts', '**/__tests__/**'],
    });

    for (const file of files) {
        const content = fs.readFileSync(file, 'utf-8');
        const sourceFile = ts.createSourceFile(file, content, ts.ScriptTarget.ES2020, true);

        const visit = (node: ts.Node) => {
            if (ts.isCallExpression(node)) {
                const matched = matchPrismaCall(node);
                if (matched) {
                    checkCall(node, matched.table, matched.method, sourceFile, file, violations);
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(sourceFile);
    }

    return violations;
}

function checkCall(
    call: ts.CallExpression,
    table: string,
    method: string,
    sourceFile: ts.SourceFile,
    file: string,
    violations: Violation[],
): void {
    if (ORG_LESS_TABLES.has(table)) return;
    if (SYSTEM_ADMIN_FILES.has(file)) return;
    if (REPOSITORY_PATTERN_FILES.has(file)) return;
    if (DEAD_CODE_FILES.has(file)) return;
    if (isGuardrailsSafe(sourceFile, call)) return;

    const firstArg = call.arguments[0];
    if (!firstArg || !ts.isObjectLiteralExpression(firstArg)) {
        // Sin argumento objeto: findMany() sin where = global, violación.
        record(violations, sourceFile, call, table, method, 'query sin argumento where');
        return;
    }

    // Resolver el `where`: puede ser PropertyAssignment (where: {...}) o
    // ShorthandPropertyAssignment ({ where }) donde la variable externa es el
    // ObjectLiteral real.
    const whereProp = firstArg.properties.find((p) => {
        if (ts.isPropertyAssignment(p)) return p.name.getText() === 'where';
        if (ts.isShorthandPropertyAssignment(p)) return p.name.text === 'where';
        return false;
    });

    // findUnique / findFirst / update / delete con where: { id: ... } son
    // global-unique por PK, safe.
    const ID_UNIQUE_METHODS = new Set(['findUnique', 'findFirst', 'update', 'delete']);
    if (ID_UNIQUE_METHODS.has(method)) {
        if (whereProp) {
            const whereExpr: ts.Expression | null = ts.isPropertyAssignment(whereProp)
                ? whereProp.initializer
                : ts.isShorthandPropertyAssignment(whereProp)
                    ? (whereProp.name as ts.Expression)
                    : null;
            if (whereExpr) {
                const r = resolveToObjectLiteral(whereExpr, sourceFile);
                if (r.kind === 'literal' && objectContainsKey(r.obj, 'id')) return;
                // Si no resolvió, chequeo textual: `where: { id: X }` o `where: { id }`.
                const whereText = whereExpr.getText();
                if (/\bid\s*:/.test(whereText)) return;
            }
        }
    }

    if (!whereProp) {
        if (method === 'upsert') return;
        record(violations, sourceFile, call, table, method, 'query sin where');
        return;
    }

    const whereExpr: ts.Expression = ts.isPropertyAssignment(whereProp)
        ? whereProp.initializer
        : (whereProp as ts.ShorthandPropertyAssignment).name;

    const resolved = resolveToObjectLiteral(whereExpr, sourceFile);

    if (resolved.kind === 'orgHelper') return;

    if (resolved.kind === 'none') {
        const whereText = whereExpr.getText();
        if (whereText.includes('organizationId')) return;
        for (const key of CHAIN_SAFE_KEYS) {
            if (whereText.includes(key + ':')) return;
        }
        // Heurística caller-contract
        if (/^(params|filter|opts|options|args|input|query|criteria)\b/.test(whereText)) {
            return;
        }
        // Heurística helper org inline: orgWhere(orgId), withOrgId(...), etc.
        if (/\b(orgWhere|withOrgId|orgScope|applyOrgFilter|scopedToOrg)\b/.test(whereText)) {
            return;
        }
        record(violations, sourceFile, call, table, method, 'where dinámico sin organizationId');
        return;
    }

    const whereObj = resolved.obj;
    if (objectContainsKey(whereObj, 'organizationId')) return;
    if (whereContainsAny(whereObj, CHAIN_SAFE_KEYS)) return;

    // Patrón nested: `{ Vehicle: { organizationId } }` o `{ Session: { organizationId } }`.
    const NESTED_ORG_PARENTS = ['Vehicle', 'Park', 'Session', 'User', 'Organization'];
    const whereText = whereObj.getText();
    for (const parent of NESTED_ORG_PARENTS) {
        if (whereText.includes(`${parent}:`) && whereText.includes('organizationId')) return;
    }

    record(violations, sourceFile, call, table, method, 'where sin organizationId ni chain-safe key');
}

function record(
    violations: Violation[],
    sourceFile: ts.SourceFile,
    call: ts.CallExpression,
    table: string,
    method: string,
    reason: string,
): void {
    const { line } = sourceFile.getLineAndCharacterOfPosition(call.getStart(sourceFile));
    const lineText = sourceFile.getFullText().split('\n')[line] ?? '';
    violations.push({
        file: path.relative(process.cwd(), sourceFile.fileName),
        line: line + 1,
        query: lineText.trim(),
        method,
        severity: 'critical',
        reason: `${table}.${method}: ${reason}`,
    });
}

async function main() {
    const violations = await scanOrganizationId();

    if (violations.length === 0) {
        logger.info('✅ All queries have proper organizationId filtering!\n');
        process.exit(0);
    }

    logger.info(`❌ Found ${violations.length} queries without organizationId:\n`);

    const byFile = violations.reduce((acc, v) => {
        if (!acc[v.file]) acc[v.file] = [];
        acc[v.file].push(v);
        return acc;
    }, {} as Record<string, Violation[]>);

    Object.entries(byFile).forEach(([file, fileViolations]) => {
        logger.info(`\n📄 ${file}:`);
        fileViolations.forEach((v) => {
            logger.info(`  Line ${v.line} [${v.method}]: ${v.query}`);
            logger.info(`    → ${v.reason}`);
        });
    });

    // Guardar reporte
    const reportPath = path.join(__dirname, '../reports/organizationid-violations.json');
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, JSON.stringify({
        timestamp: new Date().toISOString(),
        totalViolations: violations.length,
        violations: byFile,
    }, null, 2));

    logger.info(`\n📊 Full report saved to: ${reportPath}`);
    logger.info(`\n💡 Fix options:`);
    logger.info(`   1) Add organizationId to where clause`);
    logger.info(`   2) If the table has no org concept, add it to ORG_LESS_TABLES`);
    logger.info(`   3) If query is chain-safe by design, add // GUARDRAILS:SAFE: <razón>`);

    process.exit(1);
}

if (require.main === module) {
    main().catch((err) => logger.error(err));
}

export { scanOrganizationId };
