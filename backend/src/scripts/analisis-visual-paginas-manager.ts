/**
 * Script de Análisis Exhaustivo de Páginas Manager
 * 
 * Detecta anomalías visuales, problemas de UX, inconsistencias de estilo,
 * solapamientos de filtros, problemas de z-index, y más.
 * 
 * @author DobackSoft V3
 * @date 2025-01-XX
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

interface VisualIssue {
    page: string;
    component: string;
    issueType: 'z-index' | 'spacing' | 'color' | 'typography' | 'layout' | 'responsive' | 'filter-overlap' | 'consistency';
    severity: 'critical' | 'high' | 'medium' | 'low';
    description: string;
    location: string;
    recommendation: string;
}

interface PageAnalysis {
    pageName: string;
    route: string;
    components: string[];
    issues: VisualIssue[];
    score: number; // 0-100
}

const MANAGER_ACCESSIBLE_PAGES = [
    { name: 'Panel de Control', route: '/dashboard', file: 'UnifiedDashboard.tsx' },
    { name: 'Vehículos', route: '/vehicles', file: 'UnifiedVehicles.tsx' },
    { name: 'Operaciones', route: '/operations', file: 'UnifiedOperations.tsx' },
    { name: 'Reportes', route: '/reports', file: 'UnifiedReports.tsx' },
    { name: 'Geofences', route: '/geofences', file: 'UnifiedGeofences.tsx' },
];

const CRITICAL_Z_INDEX_VALUES = {
    navigation: 1000,
    filters: 999,
    dialogs: 1300,
    tooltips: 1500,
    datePickers: 9999,
};

async function analyzePageFile(filePath: string, pageName: string): Promise<PageAnalysis> {
    const issues: VisualIssue[] = [];
    let score = 100;
    let content = '';

    try {
        content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n');

        // Análisis de z-index
        const zIndexMatches = content.match(/zIndex[:\s]*(\d+)/g);
        const zIndexValues = zIndexMatches?.map(m => {
            const match = m.match(/(\d+)/);
            return match ? parseInt(match[1]) : 0;
        }) || [];

        // Verificar z-index de filtros
        if (content.includes('GlobalFiltersBar') || content.includes('filters')) {
            const filterZIndex = zIndexValues.find(z => z >= 900 && z < 1000);
            if (!filterZIndex || filterZIndex !== CRITICAL_Z_INDEX_VALUES.filters) {
                issues.push({
                    page: pageName,
                    component: 'GlobalFiltersBar',
                    issueType: 'z-index',
                    severity: 'critical',
                    description: `Filtros globales con z-index incorrecto o solapándose con navegación`,
                    location: filePath,
                    recommendation: `Asegurar z-index de filtros en ${CRITICAL_Z_INDEX_VALUES.filters} (debajo de navegación en ${CRITICAL_Z_INDEX_VALUES.navigation})`
                });
                score -= 15;
            }
        }

        // Análisis de DatePicker z-index
        if (content.includes('DatePicker')) {
            const datePickerZIndex = zIndexValues.find(z => z >= 9999);
            if (!datePickerZIndex) {
                issues.push({
                    page: pageName,
                    component: 'DatePicker',
                    issueType: 'z-index',
                    severity: 'high',
                    description: `DatePicker sin z-index alto, puede quedar oculto detrás de otros elementos`,
                    location: filePath,
                    recommendation: `Añadir zIndex: ${CRITICAL_Z_INDEX_VALUES.datePickers} en slotProps.popper.sx`
                });
                score -= 10;
            }
        }

        // Análisis de padding/margin inconsistente
        const paddingPatterns = [
            /padding[:\s]*['"]?(\d+)/g,
            /p[:\s]*['"]?(\d+)/g,
            /px[:\s]*['"]?(\d+)/g,
            /py[:\s]*['"]?(\d+)/g,
        ];

        const paddingValues = new Set<number>();
        paddingPatterns.forEach(pattern => {
            const matches = content.match(pattern);
            matches?.forEach(m => {
                const value = parseInt(m.match(/(\d+)/)?.[1] || '0');
                if (value > 0) paddingValues.add(value);
            });
        });

        if (paddingValues.size > 8) {
            issues.push({
                page: pageName,
                component: 'Layout',
                issueType: 'spacing',
                severity: 'medium',
                description: `Demasiados valores de padding diferentes (${paddingValues.size}), falta consistencia`,
                location: filePath,
                recommendation: 'Estandarizar valores de padding usando theme.spacing() con valores consistentes (1, 2, 3, 4)'
            });
            score -= 5;
        }

        // Análisis de colores hardcodeados
        const hardcodedColors = content.match(/#[0-9a-fA-F]{3,6}/g);
        if (hardcodedColors && hardcodedColors.length > 5) {
            issues.push({
                page: pageName,
                component: 'Styling',
                issueType: 'color',
                severity: 'medium',
                description: `${hardcodedColors.length} colores hardcodeados encontrados, deberían usar theme.palette`,
                location: filePath,
                recommendation: 'Reemplazar colores hardcodeados con valores del theme (theme.palette.primary.main, etc.)'
            });
            score -= 8;
        }

        // Análisis de position fixed sin z-index
        if (content.includes('position:') && content.includes('fixed')) {
            const fixedWithoutZIndex = /position[:\s]*['"]?fixed['"]?[^}]*}(?!.*zIndex)/g.test(content);
            if (fixedWithoutZIndex) {
                issues.push({
                    page: pageName,
                    component: 'Layout',
                    issueType: 'z-index',
                    severity: 'high',
                    description: 'Elementos con position: fixed sin z-index definido',
                    location: filePath,
                    recommendation: 'Todos los elementos fixed deben tener z-index explícito'
                });
                score -= 12;
            }
        }

        // Análisis de filtros solapados
        if (content.includes('FilteredPageWrapper') || content.includes('GlobalFiltersBar')) {
            const paddingTop = content.match(/paddingTop[:\s]*['"]?(\d+)/);
            const expectedPadding = 130; // 60px nav + 70px filters
            if (paddingTop) {
                const value = parseInt(paddingTop[1]);
                if (value < expectedPadding - 10 || value > expectedPadding + 20) {
                    issues.push({
                        page: pageName,
                        component: 'FilteredPageWrapper',
                        issueType: 'filter-overlap',
                        severity: 'critical',
                        description: `paddingTop incorrecto (${value}px), puede causar solapamiento con filtros`,
                        location: filePath,
                        recommendation: `Ajustar paddingTop a ${expectedPadding}px para evitar solapamiento`
                    });
                    score -= 20;
                }
            }
        }

        // Análisis de responsive design
        const hasResponsiveBreakpoints = /useMediaQuery|breakpoints\.(xs|sm|md|lg|xl)/g.test(content);
        if (!hasResponsiveBreakpoints && content.length > 500) {
            issues.push({
                page: pageName,
                component: 'Layout',
                issueType: 'responsive',
                severity: 'medium',
                description: 'Falta implementación responsive, puede no funcionar bien en móviles',
                location: filePath,
                recommendation: 'Añadir breakpoints y useMediaQuery para diseño responsive'
            });
            score -= 10;
        }

        // Análisis de tipografía inconsistente
        const typographyVariants = content.match(/variant[:\s]*['"]?(h[1-6]|body[12]|subtitle[12]|caption|overline)/g);
        if (typographyVariants) {
            const variants = new Set(typographyVariants.map(v => v.match(/['"]?(\w+)/)?.[1]));
            if (variants.size > 6) {
                issues.push({
                    page: pageName,
                    component: 'Typography',
                    issueType: 'typography',
                    severity: 'low',
                    description: `Demasiadas variantes de tipografía (${variants.size}), falta consistencia`,
                    location: filePath,
                    recommendation: 'Estandarizar a máximo 4-5 variantes por página'
                });
                score -= 3;
            }
        }

        // Análisis de componentes sin ErrorBoundary
        if (content.length > 1000 && !content.includes('ErrorBoundary') && !content.includes('DashboardErrorBoundary')) {
            issues.push({
                page: pageName,
                component: 'Error Handling',
                issueType: 'layout',
                severity: 'medium',
                description: 'Página sin ErrorBoundary, errores pueden romper toda la UI',
                location: filePath,
                recommendation: 'Envolver contenido principal con ErrorBoundary'
            });
            score -= 5;
        }

        // Análisis de loading states
        const hasLoadingState = /loading|isLoading|CircularProgress|Skeleton/g.test(content);
        if (!hasLoadingState && content.length > 800) {
            issues.push({
                page: pageName,
                component: 'UX',
                issueType: 'layout',
                severity: 'low',
                description: 'Falta estado de carga, usuarios no saben si la página está cargando',
                location: filePath,
                recommendation: 'Añadir estados de carga con CircularProgress o Skeleton'
            });
            score -= 3;
        }

    } catch (error) {
        logger.error(`Error analizando archivo ${filePath}:`, error);
        issues.push({
            page: pageName,
            component: 'File',
            issueType: 'layout',
            severity: 'critical',
            description: `Error al leer archivo: ${error instanceof Error ? error.message : 'Unknown error'}`,
            location: filePath,
            recommendation: 'Verificar que el archivo existe y es accesible'
        });
        score = 0;
    }

    return {
        pageName,
        route: MANAGER_ACCESSIBLE_PAGES.find(p => p.name === pageName)?.route || '',
        components: content ? extractComponents(content) : [],
        issues,
        score: Math.max(0, score)
    };
}

function extractComponents(content: string): string[] {
    const components = new Set<string>();
    
    // Buscar imports de componentes
    const importMatches = content.match(/import\s+.*?\s+from\s+['"](.*?)['"]/g);
    importMatches?.forEach(match => {
        const path = match.match(/['"](.*?)['"]/)?.[1];
        if (path && path.includes('components')) {
            const componentName = path.split('/').pop()?.replace('.tsx', '').replace('.ts', '');
            if (componentName) components.add(componentName);
        }
    });

    // Buscar componentes usados
    const componentMatches = content.match(/<(?:[A-Z][a-zA-Z0-9]+|lazy\(\(\)\s*=>\s*import\(['"](.*?)['"]\))/g);
    componentMatches?.forEach(match => {
        const name = match.match(/([A-Z][a-zA-Z0-9]+)/)?.[1];
        if (name) components.add(name);
    });

    return Array.from(components);
}

async function analyzeGlobalFilters(): Promise<VisualIssue[]> {
    const issues: VisualIssue[] = [];
    const filtersPath = path.join(__dirname, '../../../frontend/src/components/filters/GlobalFiltersBar.tsx');

    try {
        const content = fs.readFileSync(filtersPath, 'utf-8');

        // Verificar z-index
        const zIndexMatch = content.match(/zIndex[:\s]*(\d+)/);
        if (zIndexMatch) {
            const zIndex = parseInt(zIndexMatch[1]);
            if (zIndex !== CRITICAL_Z_INDEX_VALUES.filters) {
                issues.push({
                    page: 'Global',
                    component: 'GlobalFiltersBar',
                    issueType: 'z-index',
                    severity: 'critical',
                    description: `z-index de filtros (${zIndex}) no coincide con el estándar (${CRITICAL_Z_INDEX_VALUES.filters})`,
                    location: filtersPath,
                    recommendation: `Cambiar z-index a ${CRITICAL_Z_INDEX_VALUES.filters}`
                });
            }
        } else {
            issues.push({
                page: 'Global',
                component: 'GlobalFiltersBar',
                issueType: 'z-index',
                severity: 'critical',
                description: 'Filtros globales sin z-index definido',
                location: filtersPath,
                recommendation: `Añadir zIndex: ${CRITICAL_Z_INDEX_VALUES.filters}`
            });
        }

        // Verificar position fixed
        if (!content.includes('position:') || !content.includes('fixed')) {
            issues.push({
                page: 'Global',
                component: 'GlobalFiltersBar',
                issueType: 'layout',
                severity: 'high',
                description: 'Filtros globales no están en position: fixed',
                location: filtersPath,
                recommendation: 'Añadir position: fixed para que los filtros se mantengan visibles al hacer scroll'
            });
        }

        // Verificar top position
        const topMatch = content.match(/top[:\s]*['"]?(\d+)/);
        if (topMatch) {
            const top = parseInt(topMatch[1]);
            if (top !== 60) {
                issues.push({
                    page: 'Global',
                    component: 'GlobalFiltersBar',
                    issueType: 'layout',
                    severity: 'high',
                    description: `top position (${top}px) no coincide con altura de navegación (60px)`,
                    location: filtersPath,
                    recommendation: 'Ajustar top a 60px para que quede justo debajo de la navegación'
                });
            }
        }

    } catch (error) {
        logger.error('Error analizando GlobalFiltersBar:', error);
    }

    return issues;
}

async function analyzeLayoutFiles(): Promise<VisualIssue[]> {
    const issues: VisualIssue[] = [];
    const layoutPath = path.join(__dirname, '../../../frontend/src/components/Layout/MainLayout.tsx');
    const filterWrapperPath = path.join(__dirname, '../../../frontend/src/components/filters/FilteredPageWrapper.tsx');

    // Analizar MainLayout
    try {
        const layoutContent = fs.readFileSync(layoutPath, 'utf-8');
        
        if (!layoutContent.includes('navigation-container') && !layoutContent.includes('Navigation')) {
            issues.push({
                page: 'Global',
                component: 'MainLayout',
                issueType: 'layout',
                severity: 'critical',
                description: 'MainLayout no incluye componente de navegación',
                location: layoutPath,
                recommendation: 'Asegurar que MainLayout renderiza Navigation'
            });
        }
    } catch (error) {
        logger.error('Error analizando MainLayout:', error);
    }

    // Analizar FilteredPageWrapper
    try {
        const wrapperContent = fs.readFileSync(filterWrapperPath, 'utf-8');
        
        const paddingTopMatch = wrapperContent.match(/paddingTop[:\s]*['"]?(\d+)/);
        if (paddingTopMatch) {
            const paddingTop = parseInt(paddingTopMatch[1]);
            if (paddingTop < 120 || paddingTop > 140) {
                issues.push({
                    page: 'Global',
                    component: 'FilteredPageWrapper',
                    issueType: 'filter-overlap',
                    severity: 'critical',
                    description: `paddingTop (${paddingTop}px) puede causar solapamiento con filtros`,
                    location: filterWrapperPath,
                    recommendation: 'Ajustar paddingTop a 130px (60px nav + 70px filters)'
                });
            }
        }
    } catch (error) {
        logger.error('Error analizando FilteredPageWrapper:', error);
    }

    return issues;
}

async function generateReport(analyses: PageAnalysis[], globalIssues: VisualIssue[]): Promise<string> {
    const totalIssues = analyses.reduce((sum, a) => sum + a.issues.length, 0) + globalIssues.length;
    const criticalIssues = [...analyses.flatMap(a => a.issues), ...globalIssues].filter(i => i.severity === 'critical');
    const highIssues = [...analyses.flatMap(a => a.issues), ...globalIssues].filter(i => i.severity === 'high');
    const averageScore = analyses.reduce((sum, a) => sum + a.score, 0) / analyses.length;

    let report = `# 📊 INFORME DE ANÁLISIS VISUAL - PÁGINAS MANAGER\n\n`;
    report += `**Fecha:** ${new Date().toLocaleString('es-ES')}\n`;
    report += `**Total de páginas analizadas:** ${analyses.length}\n`;
    report += `**Total de problemas encontrados:** ${totalIssues}\n`;
    report += `**Problemas críticos:** ${criticalIssues.length}\n`;
    report += `**Problemas altos:** ${highIssues.length}\n`;
    report += `**Score promedio:** ${averageScore.toFixed(1)}/100\n\n`;

    report += `## 🎯 RESUMEN EJECUTIVO\n\n`;
    report += `### Puntuación por Página:\n\n`;
    analyses.forEach(analysis => {
        const emoji = analysis.score >= 80 ? '✅' : analysis.score >= 60 ? '⚠️' : '❌';
        report += `- ${emoji} **${analysis.pageName}**: ${analysis.score}/100 (${analysis.issues.length} problemas)\n`;
    });

    report += `\n### Problemas por Tipo:\n\n`;
    const issuesByType = new Map<string, number>();
    [...analyses.flatMap(a => a.issues), ...globalIssues].forEach(issue => {
        issuesByType.set(issue.issueType, (issuesByType.get(issue.issueType) || 0) + 1);
    });
    Array.from(issuesByType.entries())
        .sort((a, b) => b[1] - a[1])
        .forEach(([type, count]) => {
            report += `- **${type}**: ${count} problemas\n`;
        });

    report += `\n## 🚨 PROBLEMAS CRÍTICOS\n\n`;
    if (criticalIssues.length === 0) {
        report += `✅ No se encontraron problemas críticos.\n\n`;
    } else {
        criticalIssues.forEach((issue, index) => {
            report += `### ${index + 1}. ${issue.component} - ${issue.page}\n\n`;
            report += `**Tipo:** ${issue.issueType}\n`;
            report += `**Descripción:** ${issue.description}\n`;
            report += `**Ubicación:** ${issue.location}\n`;
            report += `**Recomendación:** ${issue.recommendation}\n\n`;
        });
    }

    report += `\n## ⚠️ PROBLEMAS ALTOS\n\n`;
    if (highIssues.length === 0) {
        report += `✅ No se encontraron problemas altos.\n\n`;
    } else {
        highIssues.slice(0, 10).forEach((issue, index) => {
            report += `### ${index + 1}. ${issue.component} - ${issue.page}\n\n`;
            report += `**Tipo:** ${issue.issueType}\n`;
            report += `**Descripción:** ${issue.description}\n`;
            report += `**Recomendación:** ${issue.recommendation}\n\n`;
        });
    }

    report += `\n## 📄 ANÁLISIS DETALLADO POR PÁGINA\n\n`;
    analyses.forEach(analysis => {
        report += `### ${analysis.pageName} (${analysis.route})\n\n`;
        report += `**Score:** ${analysis.score}/100\n`;
        report += `**Componentes:** ${analysis.components.join(', ')}\n`;
        report += `**Problemas:** ${analysis.issues.length}\n\n`;

        if (analysis.issues.length > 0) {
            report += `#### Problemas encontrados:\n\n`;
            analysis.issues.forEach((issue, index) => {
                report += `${index + 1}. **[${issue.severity.toUpperCase()}]** ${issue.issueType}: ${issue.description}\n`;
                report += `   - Recomendación: ${issue.recommendation}\n\n`;
            });
        } else {
            report += `✅ No se encontraron problemas en esta página.\n\n`;
        }
    });

    report += `\n## 🎨 RECOMENDACIONES GENERALES\n\n`;
    report += `1. **Estandarizar z-index:** Crear constantes para z-index (navigation: 1000, filters: 999, dialogs: 1300)\n`;
    report += `2. **Unificar espaciado:** Usar theme.spacing() con valores consistentes (1, 2, 3, 4)\n`;
    report += `3. **Eliminar colores hardcodeados:** Migrar a theme.palette\n`;
    report += `4. **Asegurar paddingTop correcto:** 130px en FilteredPageWrapper para evitar solapamiento\n`;
    report += `5. **Añadir ErrorBoundary:** Envolver todas las páginas principales\n`;
    report += `6. **Implementar responsive:** Usar breakpoints de MUI en todas las páginas\n`;
    report += `7. **Estandarizar tipografía:** Máximo 4-5 variantes por página\n`;
    report += `8. **Estados de carga:** Añadir loading states consistentes\n\n`;

    return report;
}

async function main() {
    logger.info('🔍 Iniciando análisis visual de páginas manager...');

    const frontendPath = path.join(__dirname, '../../../frontend/src/pages');
    const analyses: PageAnalysis[] = [];
    const globalIssues: VisualIssue[] = [];

    // Analizar páginas
    for (const page of MANAGER_ACCESSIBLE_PAGES) {
        const filePath = path.join(frontendPath, page.file);
        if (fs.existsSync(filePath)) {
            logger.info(`Analizando ${page.name}...`);
            const analysis = await analyzePageFile(filePath, page.name);
            analyses.push(analysis);
        } else {
            logger.warn(`Archivo no encontrado: ${filePath}`);
        }
    }

    // Analizar componentes globales
    logger.info('Analizando componentes globales...');
    const filterIssues = await analyzeGlobalFilters();
    const layoutIssues = await analyzeLayoutFiles();
    globalIssues.push(...filterIssues, ...layoutIssues);

    // Generar informe
    const report = await generateReport(analyses, globalIssues);
    
    // Guardar informe
    const reportPath = path.join(__dirname, 'INFORME_ANALISIS_VISUAL_MANAGER.md');
    fs.writeFileSync(reportPath, report, 'utf-8');
    
    logger.info(`✅ Análisis completado. Informe guardado en: ${reportPath}`);
    logger.info(`📊 Resumen:`);
    logger.info(`   - Páginas analizadas: ${analyses.length}`);
    logger.info(`   - Problemas totales: ${analyses.reduce((sum, a) => sum + a.issues.length, 0) + globalIssues.length}`);
    logger.info(`   - Score promedio: ${(analyses.reduce((sum, a) => sum + a.score, 0) / analyses.length).toFixed(1)}/100`);

    console.log('\n' + report);
}

main()
    .catch(error => {
        logger.error('Error en análisis:', error);
        process.exit(1);
    })
    .finally(() => {
        prisma.$disconnect();
    });

