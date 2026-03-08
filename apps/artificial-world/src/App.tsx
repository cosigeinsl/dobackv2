import { useEffect, useMemo, useState } from 'react'
import './App.css'
import { buildDobacksoftWorldReveal } from './lib/worldReveal'
import { loadComparisonMemory, saveComparisonMemoryEntry, type ComparisonMemoryEntry } from './lib/persistentMemory'

const NODE_EVIDENCE_PROFILES: Record<string, { sourceTerms: string[]; fragmentTerms: string[] }> = {
  docs: {
    sourceTerms: ['docs/'],
    fragmentTerms: ['principios', 'criticas', 'funcionalidades', 'marketing', 'impacto'],
  },
  frontend: {
    sourceTerms: ['frontend/', 'rollover', 'training'],
    fragmentTerms: ['visualizacion', 'telemetria', 'metricas', 'teatro', 'minijuego'],
  },
  training: {
    sourceTerms: ['/training/', 'simulator', 'rollover'],
    fragmentTerms: ['intervencion', 'estabilidad', 'telemetria', 'teatro', 'evolucion'],
  },
  backend: {
    sourceTerms: ['backend/', 'package.json'],
    fragmentTerms: ['build', 'compilacion', 'verificacion', 'scripts'],
  },
  scripts: {
    sourceTerms: ['scripts', 'package.json', 'auditoria'],
    fragmentTerms: ['build', 'compilacion', 'verificacion', 'criticas'],
  },
  'audit trail': {
    sourceTerms: ['docs/', 'frontend/', 'package.json', 'training'],
    fragmentTerms: ['verificacion', 'build', 'compilacion', 'criticas', 'marketing'],
  },
}

function normalizeEvidenceText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function getSourceRoleLabel(role: 'vision' | 'audit' | 'ui' | 'roadmap' | 'technical' | 'ops') {
  if (role === 'vision') return 'Vision'
  if (role === 'audit') return 'Audit'
  if (role === 'ui') return 'UI'
  if (role === 'roadmap') return 'Roadmap'
  if (role === 'technical') return 'Technical'
  return 'Ops'
}

function getFocusedForensicFragments(
  source: {
    path: string
    note: string
    firstHeading: string
    forensicFragments: ReadonlyArray<{ label: string; snippet: string }>
  },
  nodeTitle: string,
) {
  const profile = NODE_EVIDENCE_PROFILES[nodeTitle]
  if (!profile || source.forensicFragments.length === 0) {
    return source.forensicFragments.slice(0, 2).map((fragment) => ({
      ...fragment,
      reason: 'Fragmento base sin perfil especifico para este nodo.',
    }))
  }

  const normalizedPath = normalizeEvidenceText(source.path)
  const normalizedNote = normalizeEvidenceText(source.note)
  const normalizedHeading = normalizeEvidenceText(source.firstHeading)

  const rankedFragments = source.forensicFragments
    .map((fragment) => {
      const normalizedLabel = normalizeEvidenceText(fragment.label)
      const normalizedSnippet = normalizeEvidenceText(fragment.snippet)

      let score = 0
      const matchedSourceTerms: string[] = []
      const matchedFragmentTerms: string[] = []

      for (const term of profile.sourceTerms) {
        if (
          normalizedPath.includes(term) ||
          normalizedNote.includes(term) ||
          normalizedHeading.includes(term)
        ) {
          score += 2
          matchedSourceTerms.push(term)
        }
      }

      for (const term of profile.fragmentTerms) {
        if (normalizedLabel.includes(term)) {
          score += 3
          matchedFragmentTerms.push(term)
        }
        if (normalizedSnippet.includes(term)) {
          score += 1
          if (!matchedFragmentTerms.includes(term)) {
            matchedFragmentTerms.push(term)
          }
        }
      }

      const reasonParts = []
      if (matchedFragmentTerms.length > 0) {
        reasonParts.push(`Coincide con ${matchedFragmentTerms.slice(0, 2).join(', ')}`)
      }
      if (matchedSourceTerms.length > 0) {
        reasonParts.push(`anclado en ${matchedSourceTerms.slice(0, 2).join(', ')}`)
      }

      return {
        ...fragment,
        reason: reasonParts.length > 0
          ? reasonParts.join(' · ')
          : 'Fragmento visible por proximidad general al nodo.',
        score,
      }
    })
    .filter((fragment) => fragment.score > 0)
    .sort((a, b) => b.score - a.score)

  if (rankedFragments.length > 0) {
    return rankedFragments.slice(0, 3)
  }

  return source.forensicFragments.slice(0, 2).map((fragment) => ({
    ...fragment,
    reason: 'Fragmento base sin coincidencia directa; se mantiene como respaldo forense.',
  }))
}

function resolveMemoryEntryContext(
  entry: ComparisonMemoryEntry,
  viewModel: ReturnType<typeof buildDobacksoftWorldReveal>,
) {
  const exactReferenceRepo = viewModel.referenceRepos.find(
    (repo) => repo.id === entry.selectedReferenceRepoId && repo.title === entry.selectedReferenceRepoTitle,
  )
  const titleReferenceRepo = viewModel.referenceRepos.find(
    (repo) => normalizeEvidenceText(repo.title) === normalizeEvidenceText(entry.selectedReferenceRepoTitle),
  )
  const referenceRepo = exactReferenceRepo ?? titleReferenceRepo

  const exactNode = viewModel.worldNodes.find(
    (node) => node.id === entry.selectedNodeId && node.title === entry.selectedNodeTitle,
  )
  const titleNode = viewModel.worldNodes.find(
    (node) => normalizeEvidenceText(node.title) === normalizeEvidenceText(entry.selectedNodeTitle),
  )
  const node = exactNode ?? titleNode

  if (!referenceRepo || !node) {
    return {
      isRestorable: false,
      referenceRepoId: null,
      nodeId: null,
      detail: 'El snapshot actual ya no contiene esta referencia o este nodo.',
    }
  }

  if (exactReferenceRepo && exactNode) {
    return {
      isRestorable: true,
      referenceRepoId: exactReferenceRepo.id,
      nodeId: exactNode.id,
      detail: 'Restauracion exacta disponible en el snapshot actual.',
    }
  }

  return {
    isRestorable: true,
    referenceRepoId: referenceRepo.id,
    nodeId: node.id,
    detail: 'Restauracion segura por titulo tras cambios de IDs entre snapshots.',
  }
}

function App() {
  const viewModel = buildDobacksoftWorldReveal()
  const [selectedNodeId, setSelectedNodeId] = useState(viewModel.worldNodes[0]?.id ?? '')
  const [detailMode, setDetailMode] = useState<'summary' | 'forensic'>('summary')
  const [selectedReferenceRepoId, setSelectedReferenceRepoId] = useState(viewModel.referenceRepos[0]?.id ?? '')
  const [memoryEntries, setMemoryEntries] = useState<ComparisonMemoryEntry[]>(() => loadComparisonMemory())

  const selectedNode = useMemo(
    () => viewModel.worldNodes.find((node) => node.id === selectedNodeId) ?? viewModel.worldNodes[0],
    [selectedNodeId, viewModel.worldNodes],
  )

  const selectedReferenceRepo = useMemo(
    () => viewModel.referenceRepos.find((repo) => repo.id === selectedReferenceRepoId) ?? viewModel.referenceRepos[0],
    [selectedReferenceRepoId, viewModel.referenceRepos],
  )

  const selectedReferenceRepoComparisons = useMemo(
    () => viewModel.referenceRepoComparisons.filter((comparison) => comparison.referenceRepoId === selectedReferenceRepo?.id),
    [selectedReferenceRepo, viewModel.referenceRepoComparisons],
  )

  const selectedNodeContext = useMemo(() => {
    if (!selectedNode) {
      return {
        sources: [],
        subprojects: [],
        contradictions: [],
        relatedNodes: [],
        action: null,
        stats: {
          sourceCount: 0,
          contradictionCount: 0,
          subprojectCount: 0,
        },
      }
    }

    const title = selectedNode.title.toLowerCase()

    const relatedSources = viewModel.sources.filter((source) => {
      if (title === 'docs') return source.path.startsWith('docs/')
      if (title === 'frontend') return source.path.startsWith('frontend/')
      if (title === 'training') return source.path.includes('/training/')
      if (title === 'backend') return source.path.startsWith('backend/')
      if (title === 'scripts') return source.path.startsWith('scripts/') || source.role === 'ops'
      if (title === 'audit trail') return true
      return false
    }).map((source) => {
      const focusedFragments = getFocusedForensicFragments(source, title)
      let priority = 1
      if (title === 'docs' && source.role === 'vision') priority = 3
      if (title === 'docs' && source.role === 'audit') priority = 2
      if (title === 'training' && source.path.includes('/training/')) priority = 3
      if (title === 'frontend' && source.path.startsWith('frontend/')) priority = 3
      if (title === 'backend' && source.path.startsWith('backend/')) priority = 3
      if (title === 'audit trail') priority = 2
      if (focusedFragments.length > 0) priority += 1
      return { ...source, focusedFragments, priority }
    }).sort((a, b) => b.priority - a.priority)

    const relatedSubprojects = viewModel.subprojects.filter((project) => {
      if (title === 'frontend') return project.id === 'frontend'
      if (title === 'backend') return project.id === 'backend'
      if (title === 'scripts') return project.id === 'root'
      if (title === 'audit trail') return true
      return false
    })

    const relatedContradictions = viewModel.contradictions.filter((item) => {
      const evidence = item.evidence.toLowerCase()
      if (title === 'docs') return evidence.includes('docs/')
      if (title === 'frontend') return evidence.includes('frontend') || evidence.includes('roadmap')
      if (title === 'training') return evidence.includes('training')
      if (title === 'backend') return evidence.includes('backend') || evidence.includes('package.json')
      if (title === 'scripts') return evidence.includes('package.json') || evidence.includes('scripts')
      if (title === 'audit trail') return true
      return false
    }).map((item) => {
      let priority = 1
      if (item.severity === 'high') priority += 2
      if (title === 'audit trail') priority += 1
      if (title === 'training' && item.evidence.toLowerCase().includes('training')) priority += 1
      if (title === 'docs' && item.evidence.toLowerCase().includes('docs/')) priority += 1
      return { ...item, priority }
    }).sort((a, b) => b.priority - a.priority)

    let suggestedAction = viewModel.actions[0] ?? null
    if (title === 'backend' || title === 'scripts') {
      suggestedAction = viewModel.actions[1] ?? suggestedAction
    }
    if (title === 'audit trail') {
      suggestedAction = viewModel.actions[2] ?? suggestedAction
    }

    const relatedNodes = viewModel.worldNodes.filter((node) => {
      if (node.id === selectedNode.id) return false
      const nodeTitle = node.title.toLowerCase()

      if (title === 'docs') return nodeTitle === 'training' || nodeTitle === 'audit trail'
      if (title === 'frontend') return nodeTitle === 'training' || nodeTitle === 'docs'
      if (title === 'training') return nodeTitle === 'frontend' || nodeTitle === 'docs' || nodeTitle === 'audit trail'
      if (title === 'backend') return nodeTitle === 'scripts' || nodeTitle === 'audit trail'
      if (title === 'scripts') return nodeTitle === 'backend' || nodeTitle === 'audit trail'
      if (title === 'audit trail') return nodeTitle === 'docs' || nodeTitle === 'backend' || nodeTitle === 'training'
      return false
    })

    return {
      sources: relatedSources,
      subprojects: relatedSubprojects,
      contradictions: relatedContradictions,
      relatedNodes,
      action: suggestedAction,
      stats: {
        sourceCount: relatedSources.length,
        contradictionCount: relatedContradictions.length,
        subprojectCount: relatedSubprojects.length,
      },
    }
  }, [selectedNode, viewModel.actions, viewModel.contradictions, viewModel.sources, viewModel.subprojects, viewModel.worldNodes])

  useEffect(() => {
    if (!selectedNode || !selectedReferenceRepo) {
      return
    }

    const memoryEntry: ComparisonMemoryEntry = {
      id: `${viewModel.generatedAt}::${selectedReferenceRepo.id}::${selectedNode.id}`,
      recordedAt: new Date().toISOString(),
      projectName: viewModel.projectName,
      snapshotGeneratedAt: viewModel.generatedAt,
      selectedReferenceRepoId: selectedReferenceRepo.id,
      selectedReferenceRepoTitle: selectedReferenceRepo.title,
      selectedNodeId: selectedNode.id,
      selectedNodeTitle: selectedNode.title,
      contradictionCount: selectedNodeContext.stats.contradictionCount,
      referenceComparisonCount: selectedReferenceRepoComparisons.length,
      sourceCount: selectedNodeContext.stats.sourceCount,
    }

    const existingEntry = memoryEntries.find((entry) => entry.id === memoryEntry.id)
    if (existingEntry) {
      return
    }

    const nextEntries = saveComparisonMemoryEntry(memoryEntry)
    const timeoutId = window.setTimeout(() => {
      setMemoryEntries(nextEntries)
    }, 0)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [
    memoryEntries,
    selectedNode,
    selectedNodeContext.stats.contradictionCount,
    selectedNodeContext.stats.sourceCount,
    selectedReferenceRepo,
    selectedReferenceRepoComparisons.length,
    viewModel.generatedAt,
    viewModel.projectName,
  ])

  const resolvedMemoryEntries = useMemo(
    () =>
      memoryEntries.map((entry) => ({
        entry,
        resolution: resolveMemoryEntryContext(entry, viewModel),
      })),
    [memoryEntries, viewModel],
  )

  return (
    <div className="app-shell">
      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Artificial World / World Reveal</p>
          <h1>Convierte proyectos complejos en mundos visibles, auditables y accionables.</h1>
          <p className="hero-text">
            La primera capa publica de Artificial World no abre con un chat. Abre con un mundo:
            mapa, historia ejecutiva, contradicciones y siguientes pasos.
          </p>
          <div className="hero-actions">
            <button type="button" className="primary-btn">Reveal DobackSoft</button>
            <button type="button" className="ghost-btn">Read Audit Trail</button>
          </div>
          <p className="hero-meta">
            Snapshot generado {new Date(viewModel.generatedAt).toLocaleString()} · {viewModel.sourceCount} fuentes indexadas
          </p>
          <p className="hero-meta">
            {viewModel.packageSummary.scriptCount} scripts raiz · {viewModel.packageSummary.dependencyCount} dependencias · {viewModel.packageSummary.devDependencyCount} dependencias de desarrollo
          </p>
          <ul className="pillars" aria-label="Product pillars">
            {viewModel.pillars.map((pillar) => (
              <li key={pillar}>{pillar}</li>
            ))}
          </ul>
        </div>

        <div className="hero-portal" aria-label="Hero 7x7 portal preview">
          <div className="portal-caption">
            <span className="portal-label">Portal 7x7</span>
            <span className="portal-subtitle">Ver tu mundo - Entrar en tu mundo - Construir tu mundo</span>
          </div>
          <div className="portal-grid">
            {Array.from({ length: 49 }).map((_, index) => {
              const isHero = index === 24
              const isHot = [9, 17, 31, 39].includes(index)
              return (
                <div
                  key={index}
                  className={`grid-cell${isHero ? ' hero-cell' : ''}${isHot ? ' hot-cell' : ''}`}
                >
                  {isHero ? '⚔' : ''}
                </div>
              )
            })}
          </div>
          <p className="portal-note">
            El heroe 7x7 se mantiene como puerta visual e identidad de lanzamiento. El valor del MVP
            aparece despues: entender el proyecto real.
          </p>
        </div>
      </header>

      <main className="main-layout">
        <section className="panel world-panel">
          <div className="section-head">
            <div>
              <p className="eyebrow">World Map</p>
              <h2>{viewModel.projectName} como primer mundo real</h2>
            </div>
            <span className="status-chip">Case emblematic</span>
          </div>
          <p className="section-copy">
            {viewModel.projectStatus}. Este mapa sintetiza la direccion inicial del producto:
            tomar un sistema real, exponer su estructura, hacer visibles sus contradicciones y
            devolver acciones con trazabilidad.
          </p>
          <div className="world-grid">
            {viewModel.worldNodes.map((node) => (
              <button
                key={node.id}
                type="button"
                className={`world-node world-node-button ${node.kind}${selectedNode?.id === node.id ? ' selected' : ''}`}
                onClick={() => setSelectedNodeId(node.id)}
                aria-pressed={selectedNode?.id === node.id}
              >
                <span className="node-id">{node.id}</span>
                <h3>{node.title}</h3>
                <p>{node.summary}</p>
              </button>
            ))}
          </div>
          {selectedNode && (
            <div className="node-detail">
              <div className="section-head">
                <div>
                  <p className="eyebrow">Node Detail</p>
                  <h2>{selectedNode.title}</h2>
                </div>
                <div className="detail-toolbar">
                  <div className="mode-toggle" role="tablist" aria-label="Node detail mode">
                    <button
                      type="button"
                      className={`mode-btn${detailMode === 'summary' ? ' active' : ''}`}
                      onClick={() => setDetailMode('summary')}
                    >
                      Summary
                    </button>
                    <button
                      type="button"
                      className={`mode-btn${detailMode === 'forensic' ? ' active' : ''}`}
                      onClick={() => setDetailMode('forensic')}
                    >
                      Forensic
                    </button>
                  </div>
                  <span className="status-chip">{selectedNode.kind}</span>
                </div>
              </div>
              <p className="section-copy">{selectedNode.summary}</p>
              <div className="detail-stats">
                <span className="detail-stat">{selectedNodeContext.stats.sourceCount} fuentes</span>
                <span className="detail-stat">{selectedNodeContext.stats.contradictionCount} contradicciones</span>
                <span className="detail-stat">{selectedNodeContext.stats.subprojectCount} superficies</span>
              </div>

              <div className="detail-grid">
                <div className="detail-card">
                  <h3>Evidencia conectada</h3>
                  {selectedNodeContext.sources.length > 0 ? (
                    <div className="mini-list">
                      {(detailMode === 'summary'
                        ? selectedNodeContext.sources.slice(0, 2)
                        : selectedNodeContext.sources
                      ).map((source) => (
                        <article key={source.path} className="mini-card">
                          <strong>{source.path}</strong>
                          <small className="mini-meta">
                            Prioridad {source.priority} · {getSourceRoleLabel(source.role)} · {source.contentType} · {source.lines} lineas
                          </small>
                          <p>{source.note}</p>
                          <div className="evidence-header">
                            <small className="mini-meta">{source.firstHeading}</small>
                            {detailMode === 'forensic' && (
                              <span className="evidence-chip">Fuente base</span>
                            )}
                          </div>
                          <p className="mini-excerpt">
                            {detailMode === 'summary' ? source.excerpt : source.forensicExcerpt}
                          </p>
                          {detailMode === 'forensic' && source.focusedFragments.length > 0 && (
                            <div className="fragment-section">
                              <div className="evidence-header">
                                <small className="mini-meta">Fragmentos relevantes para {selectedNode.title}</small>
                                <span className="evidence-chip">Forensic focus</span>
                              </div>
                              <div className="fragment-list">
                              {source.focusedFragments.map((fragment) => (
                                <article key={`${source.path}-${fragment.label}`} className="fragment-card">
                                  <strong>{fragment.label}</strong>
                                  <small className="mini-meta">{fragment.reason}</small>
                                  <p className="mini-excerpt">{fragment.snippet}</p>
                                </article>
                              ))}
                              </div>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="detail-empty">Todavia no hay evidencia fuente enlazada directamente a este nodo.</p>
                  )}
                </div>

                <div className="detail-card">
                  <h3>Contradicciones relacionadas</h3>
                  {selectedNodeContext.contradictions.length > 0 ? (
                    <div className="mini-list">
                      {(detailMode === 'summary'
                        ? selectedNodeContext.contradictions.slice(0, 2)
                        : selectedNodeContext.contradictions
                      ).map((item) => (
                        <article key={item.title} className="mini-card">
                          <strong>{item.title}</strong>
                          <small className="mini-meta">Prioridad {item.priority} · Severidad {item.severity}</small>
                          <p>{item.detail}</p>
                          <small className="mini-meta">{item.evidence}</small>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="detail-empty">Este nodo todavia no tiene contradicciones asignadas automaticamente.</p>
                  )}
                </div>

                <div className="detail-card">
                  <h3>Superficies relacionadas</h3>
                  {selectedNodeContext.subprojects.length > 0 ? (
                    <div className="mini-list">
                      {selectedNodeContext.subprojects.map((project) => (
                        <article key={project.id} className="mini-card">
                          <strong>{project.title}</strong>
                          <p>{project.purpose}</p>
                          <small className="mini-meta">
                            {project.scriptCount} scripts · {project.dependencyCount} deps · {project.license}
                          </small>
                          <p className="mini-excerpt">
                            {project.sampleScripts.length > 0
                              ? `Scripts ejemplo: ${project.sampleScripts.join(', ')}`
                              : 'Sin scripts de referencia visibles'}
                          </p>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="detail-empty">No hay subproyectos enlazados directamente a este nodo.</p>
                  )}
                </div>

                <div className="detail-card">
                  <h3>Siguiente accion sugerida</h3>
                  {selectedNodeContext.action ? (
                    <article className="mini-card">
                      <strong>{selectedNodeContext.action.title}</strong>
                      <p>{selectedNodeContext.action.outcome}</p>
                      <small className="mini-meta">Sugerencia contextual para el nodo seleccionado</small>
                    </article>
                  ) : (
                    <p className="detail-empty">No hay accion sugerida para este nodo todavia.</p>
                  )}
                </div>

                <div className="detail-card">
                  <h3>Nodos relacionados</h3>
                  {selectedNodeContext.relatedNodes.length > 0 ? (
                    <div className="related-node-list">
                      {(detailMode === 'summary'
                        ? selectedNodeContext.relatedNodes.slice(0, 2)
                        : selectedNodeContext.relatedNodes
                      ).map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          className="related-node-btn"
                          onClick={() => setSelectedNodeId(node.id)}
                        >
                          <strong>{node.title}</strong>
                          <span>{node.summary}</span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="detail-empty">Este nodo todavia no tiene conexiones navegables derivadas.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="panel split-panel">
          <div className="stack-panel">
            <div className="section-head">
              <div>
                <p className="eyebrow">Derived Signals</p>
                <h2>Lo que el repo ya esta diciendo por si mismo</h2>
              </div>
            </div>
            <div className="list-stack">
              {viewModel.derivedSignals.map((signal) => (
                <article key={signal.title} className="list-card">
                  <div className="list-topline">
                    <h3>{signal.title}</h3>
                    <span className={`signal signal-${signal.kind}`}>{signal.kind}</span>
                  </div>
                  <p>{signal.detail}</p>
                  <small>{signal.evidence}</small>
                </article>
              ))}
            </div>
          </div>

          <div className="stack-panel">
            <div className="section-head">
              <div>
                <p className="eyebrow">Executive Story</p>
                <h2>Lo que el usuario debe entender rapido</h2>
              </div>
            </div>
            <div className="story-card">
              <p>
                {viewModel.thesis}
              </p>
              <p>
                El MVP debe hacer una cosa de forma memorable: convertir complejidad dispersa en una
                lectura humana, util y verificable.
              </p>
            </div>
          </div>

          <div className="stack-panel">
            <div className="section-head">
              <div>
                <p className="eyebrow">Contradictions</p>
                <h2>Lo que no puede seguir difuso</h2>
              </div>
            </div>
            <div className="list-stack">
              {viewModel.contradictions.map((item) => (
                <article key={item.title} className="list-card">
                  <div className="list-topline">
                    <h3>{item.title}</h3>
                    <span className={`severity severity-${item.severity}`}>{item.severity}</span>
                  </div>
                  <p>{item.detail}</p>
                  <small>{item.evidence}</small>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <p className="eyebrow">Surface Comparison</p>
              <h2>Primer comparador real entre superficies del sistema</h2>
            </div>
            <span className="status-chip">intra-repo comparison</span>
          </div>
          <p className="section-copy">
            Esta capa no compara aun contra repositorios externos. Compara superficies reales ya
            detectadas en el sistema para hacer visible donde hay alineacion, puentes pendientes y
            huecos estructurales.
          </p>
          <div className="source-list">
            {viewModel.surfaceComparisons.map((comparison) => (
              <article key={comparison.id} className="source-card">
                <div className="list-topline">
                  <h3>{comparison.title}</h3>
                  <span className={`comparison comparison-${comparison.kind}`}>{comparison.kind}</span>
                </div>
                <p>{comparison.left} → {comparison.right}</p>
                <p>{comparison.detail}</p>
                <small>{comparison.recommendation}</small>
                <small>{comparison.evidence}</small>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <p className="eyebrow">Reference Profile Comparison</p>
              <h2>{viewModel.referenceProfile.title} frente a DobackSoft</h2>
            </div>
            <span className="status-chip">controlled reference</span>
          </div>
          <p className="section-copy">{viewModel.referenceProfile.thesis}</p>
          <div className="source-list">
            {viewModel.referenceComparisons.map((comparison) => (
              <article key={comparison.id} className="source-card">
                <div className="list-topline">
                  <h3>{comparison.title}</h3>
                  <span className={`comparison comparison-${comparison.kind}`}>{comparison.kind}</span>
                </div>
                <p>{comparison.actual}</p>
                <small>Objetivo de referencia: {comparison.target}</small>
                <small>Recomendacion: {comparison.recommendation}</small>
                <small>{comparison.evidence}</small>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <p className="eyebrow">Reference Repo Snapshot</p>
              <h2>{selectedReferenceRepo?.title} como referencia publica real</h2>
            </div>
            <span className="status-chip">public repo snapshot</span>
          </div>
          <p className="section-copy">{selectedReferenceRepo?.thesis}</p>
          <div className="detail-toolbar">
            <div className="mode-toggle" role="tablist" aria-label="Reference repo selection">
              {viewModel.referenceRepos.map((repo) => (
                <button
                  key={repo.id}
                  type="button"
                  className={`mode-btn${selectedReferenceRepo?.id === repo.id ? ' active' : ''}`}
                  onClick={() => setSelectedReferenceRepoId(repo.id)}
                >
                  {repo.title}
                </button>
              ))}
            </div>
          </div>
          <div className="source-list">
            {selectedReferenceRepo && (
              <article className="source-card">
              <div className="list-topline">
                <h3>{selectedReferenceRepo.packageSummary.name}</h3>
                <span className="owner-chip">capturado</span>
              </div>
              <p>{selectedReferenceRepo.repoUrl}</p>
              <small>
                {selectedReferenceRepo.packageSummary.scriptCount} scripts · {selectedReferenceRepo.packageSummary.dependencyCount} deps · {selectedReferenceRepo.packageSummary.devDependencyCount} dev deps · {selectedReferenceRepo.packageSummary.type}
              </small>
              <small>
                lint {selectedReferenceRepo.signals.hasLint ? 'yes' : 'no'} · tests {selectedReferenceRepo.signals.hasTests ? 'yes' : 'no'} · hooks {selectedReferenceRepo.signals.hasGitHooks ? 'yes' : 'no'} · ci {selectedReferenceRepo.signals.hasGithubActions ? 'yes' : 'no'}
              </small>
              <small>capturedAt: {new Date(selectedReferenceRepo.capturedAt).toLocaleDateString()}</small>
              </article>
            )}
            {selectedReferenceRepoComparisons.map((comparison) => (
              <article key={`${comparison.referenceRepoId}-${comparison.id}`} className="source-card">
                <div className="list-topline">
                  <h3>{comparison.title}</h3>
                  <span className={`comparison comparison-${comparison.kind}`}>{comparison.kind}</span>
                </div>
                <p>{comparison.actual}</p>
                <small>Objetivo de referencia: {comparison.target}</small>
                <small>Recomendacion: {comparison.recommendation}</small>
                <small>{comparison.evidence}</small>
              </article>
            ))}
          </div>
        </section>

        <section className="panel split-panel">
          <div className="stack-panel">
            <div className="section-head">
              <div>
                <p className="eyebrow">Action Stack</p>
                <h2>Que se construye primero</h2>
              </div>
            </div>
            <div className="list-stack">
              {viewModel.actions.map((item) => (
                <article key={item.title} className="list-card">
                  <div className="list-topline">
                    <h3>{item.title}</h3>
                    <span className="owner-chip">{item.owner}</span>
                  </div>
                  <p>{item.outcome}</p>
                </article>
              ))}
            </div>
          </div>

          <div className="stack-panel">
            <div className="section-head">
              <div>
                <p className="eyebrow">Audit Trail</p>
                <h2>Por que esta propuesta es defendible</h2>
              </div>
            </div>
            <div className="trail">
              {viewModel.auditTrail.map((entry) => (
                <article key={`${entry.step}-${entry.source}`} className="trail-item">
                  <span className="trail-step">{entry.step}</span>
                  <div>
                    <h3>{entry.source}</h3>
                    <p>{entry.note}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <p className="eyebrow">Persistent Memory</p>
              <h2>Linea temporal local de sesiones comparativas</h2>
            </div>
            <span className="status-chip">browser local memory</span>
          </div>
          <p className="section-copy">
            Esta memoria no depende de backend. Guarda en el navegador las sesiones comparativas
            recientes para restaurar contexto, referencias y nodos auditados.
          </p>
          <div className="trail">
            {resolvedMemoryEntries.length > 0 ? (
              resolvedMemoryEntries.map(({ entry, resolution }) => (
                <article key={entry.id} className="trail-item">
                  <span className="trail-step">Memory</span>
                  <div>
                    <h3>{entry.selectedReferenceRepoTitle} → {entry.selectedNodeTitle}</h3>
                    <p>
                      {entry.projectName} · {entry.sourceCount} fuentes · {entry.contradictionCount} contradicciones · {entry.referenceComparisonCount} comparaciones de referencia
                    </p>
                    <small>
                      snapshot {new Date(entry.snapshotGeneratedAt).toLocaleString()} · guardado {new Date(entry.recordedAt).toLocaleString()}
                    </small>
                    <div className="memory-actions">
                      <button
                        type="button"
                        className="related-node-btn"
                        disabled={!resolution.isRestorable}
                        onClick={() => {
                          if (!resolution.isRestorable || !resolution.referenceRepoId || !resolution.nodeId) {
                            return
                          }
                          setSelectedReferenceRepoId(resolution.referenceRepoId)
                          setSelectedNodeId(resolution.nodeId)
                        }}
                      >
                        <strong>Restore context</strong>
                        <span>{resolution.detail}</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <p className="detail-empty">Todavia no hay sesiones persistidas en este navegador.</p>
            )}
          </div>
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <p className="eyebrow">Subprojects</p>
              <h2>Estructura real de aplicaciones y runtimes</h2>
            </div>
            <span className="status-chip">
              {viewModel.packageSummary.hasWorkspaces ? 'workspaces declared' : 'no workspaces declared'}
            </span>
          </div>
          <div className="source-list">
            {viewModel.subprojects.map((project) => (
              <article key={project.id} className="source-card">
                <div className="list-topline">
                  <h3>{project.title}</h3>
                  <span className="owner-chip">{project.name}</span>
                </div>
                <p>{project.purpose}</p>
                <small>
                  {project.path} · {project.scriptCount} scripts · {project.dependencyCount} deps · {project.devDependencyCount} dev deps · {project.license}
                </small>
                <small>
                  Scripts ejemplo: {project.sampleScripts.join(', ') || 'sin scripts visibles'}
                </small>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="section-head">
            <div>
              <p className="eyebrow">Indexed Sources</p>
              <h2>Fuentes reales conectadas al primer mundo</h2>
            </div>
            <span className="status-chip">Local snapshot</span>
          </div>
          <div className="source-list">
            {viewModel.sources.map((source) => (
              <article key={source.path} className="source-card">
                <div className="list-topline">
                  <h3>{source.path}</h3>
                  <span className="owner-chip">{source.role}</span>
                </div>
                <p>{source.note}</p>
                <small>{source.lines} lineas · {source.firstHeading}</small>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

export default App
