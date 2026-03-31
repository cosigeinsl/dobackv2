/**
 * FleetMind — TypeScript types for the RAG copilot feature.
 */

// ── RAG Pipeline ──────────────────────────────────────────────

export type SourceTable =
    | 'AdvancedVehicleKPI'
    | 'stability_events'
    | 'SpeedViolation'
    | 'SugerenciaIA'
    | 'MaintenanceRecord'
    | 'evaluations';

export interface ChunkInput {
    sourceTable: SourceTable;
    sourceId: string;
    organizationId: string;
    content: string;
    metadata: Record<string, unknown>;
    chunkIndex: number;
}

export interface RetrievedChunk {
    id: string;
    sourceTable: SourceTable;
    sourceId: string;
    content: string;
    similarity: number;
    metadata: Record<string, unknown>;
    createdAt: Date;
}

export interface SourceCitation {
    sourceTable: SourceTable;
    sourceId: string;
    snippet: string;
    similarity: number;
}

// ── Chat ──────────────────────────────────────────────────────

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface ChatRequest {
    message: string;
    conversationId?: string;
}

export interface ChatResponse {
    conversationId: string;
    messageId: string;
    content: string;
    confidence: ConfidenceLevel;
    citations: SourceCitation[];
    tokensUsed: number;
    estimatedCost: number; // USD approximation based on GPT-5 pricing
}

// ── Alert Brain ───────────────────────────────────────────────

export interface FleetMindWeights {
    severity: number;
    recency: number;
    frequency: number;
    vehicleCriticality: number;
    operationalContext: number;
}

export const DEFAULT_FLEETMIND_WEIGHTS: FleetMindWeights = {
    severity: 0.30,
    recency: 0.25,
    frequency: 0.20,
    vehicleCriticality: 0.15,
    operationalContext: 0.10
};

export interface AlertScoreDimension {
    name: keyof FleetMindWeights;
    raw: number;
    weighted: number;
}

export interface AlertScoreResult {
    score: number;
    dimensions: AlertScoreDimension[];
    scoredAt: string;
}

export interface AlertScoreExplanation {
    score: number;
    dimensions: AlertScoreDimension[];
    summary: string;
}

// ── Indexing Queue ────────────────────────────────────────────

export type IndexJobType = 'index-source' | 'index-record' | 'reindex-org';

export interface IndexSourceJobData {
    type: 'index-source';
    organizationId: string;
    sourceTable: SourceTable;
}

export interface IndexRecordJobData {
    type: 'index-record';
    organizationId: string;
    sourceTable: SourceTable;
    sourceId: string;
}

export interface ReindexOrgJobData {
    type: 'reindex-org';
    organizationId: string;
}

export type IndexJobData = IndexSourceJobData | IndexRecordJobData | ReindexOrgJobData;

// ── Retrieval Options ─────────────────────────────────────────

export interface RetrievalOptions {
    topK?: number;
    threshold?: number;
    maxPerSource?: number;
}
