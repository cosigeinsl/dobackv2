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
 * Mantener alineado con `prisma/schema.prisma`.
 */
const ORG_LESS_TABLES = new Set([
    'metrics', 'auditLog', 'zoneAudit', 'user', 'organization', 'park',
    'aiAssistantCostDaily', 'aiAssistantCostMonthly',
    'application_logs', 'applicationLogs',
    'systemHealth', 'cacheEntry',
    'migration', 'schema_migrations',
    'globalFeatureFlag', 'featureFlag',
    'osm_maxspeed', 'osm_ways', 'osm_nodes',
    'valhallaEdge',
    // Inferred org via parent:
    'stabilityMeasurement', 'gpsMeasurement', 'rotativoMeasurement',
    'measurements', 'stability_events', 'speedViolation',
]);

/**
 * Claves whose presence in `where` implican chain-safety: el ID filtra por
 * una entidad ancestor que ya está aislada por org en su propio pipeline.
 */
const CHAIN_SAFE_KEYS = new Set([
    'sessionId', 'vehicleId', 'parkId', 'reportId', 'uploadId',
    'userId', 'training_route_id', 'trainingRouteId', 'eventId',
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
 */
function resolveToObjectLiteral(
    expr: ts.Expression,
    sourceFile: ts.SourceFile,
): ts.ObjectLiteralExpression | null {
    if (ts.isObjectLiteralExpression(expr)) return expr;

    if (ts.isIdentifier(expr)) {
        const name = expr.text;
        let found: ts.ObjectLiteralExpression | null = null;
        const visit = (node: ts.Node) => {
            if (found) return;
            if (ts.isVariableDeclaration(node) && node.name.getText() === name) {
                if (node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
                    found = node.initializer;
                    return;
                }
            }
            ts.forEachChild(node, visit);
        };
        visit(sourceFile);
        return found;
    }

    return null;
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

    // findUnique / findFirst con where: { id: ... } son global-unique, safe.
    if (method === 'findUnique' || method === 'findFirst') {
        if (whereProp) {
            const whereExpr: ts.Expression | null = ts.isPropertyAssignment(whereProp)
                ? whereProp.initializer
                : ts.isShorthandPropertyAssignment(whereProp)
                    ? (whereProp.name as ts.Expression)
                    : null;
            if (whereExpr) {
                const whereObj = resolveToObjectLiteral(whereExpr, sourceFile);
                if (whereObj && objectContainsKey(whereObj, 'id')) return;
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

    const whereObj = resolveToObjectLiteral(whereExpr, sourceFile);
    if (!whereObj) {
        // No pudo resolver el where a un ObjectLiteral (expresión compleja).
        // Mirar si la expresión textual del where contiene 'organizationId'.
        const whereText = whereExpr.getText();
        if (whereText.includes('organizationId')) return;
        for (const key of CHAIN_SAFE_KEYS) {
            if (whereText.includes(key + ':')) return;
        }
        // Heurística caller-contract: si el where viene de un parámetro
        // (`params.where`, `filter.where`, `opts.where`, `args.where`, `input.where`)
        // o es literalmente `params`/`filter`, la garantía de org es del caller.
        // Esto es estándar en repositorios que encapsulan Prisma.
        if (/^(params|filter|opts|options|args|input|query|criteria)\b/.test(whereText)) {
            return;
        }
        record(violations, sourceFile, call, table, method, 'where dinámico sin organizationId');
        return;
    }

    if (objectContainsKey(whereObj, 'organizationId')) return;
    if (whereContainsAny(whereObj, CHAIN_SAFE_KEYS)) return;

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
