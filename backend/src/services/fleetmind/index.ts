// Phase 2: RAG Pipeline
export { embedQuery, embedBatch } from './EmbeddingService';
export { chunkRecord } from './ChunkingService';
export { indexSourceTable, indexSingleRecord } from './IndexingService';
export { search } from './RetrievalService';
export { fleetmindQueue, enqueueIndexSource, enqueueIndexRecord, enqueueReindexOrg } from './FleetMindQueueService';
export { triggerIncrementalIndex } from './indexingHooks';

// Phase 3: Chat Service
export { chat } from './FleetMindService';
export * as ConversationService from './ConversationService';

// Phase 4: Alert Brain
export { score as scoreAlert, getRankedAlerts } from './AlertScoringService';
