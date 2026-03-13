/**
 * Vocabulario de motivos para IngestionJob.errorDetails
 * Centraliza blockedReason, skippedReason, completedReason
 */

export type BlockedReason =
    | 'INCOMPLETE_GROUP'
    | 'DUPLICATE_SESSION'
    | 'TRAINING_ALREADY_FINISHED';

export type SkippedReason =
    | 'CAN_FILE'
    | 'SEQUENCE_FILE'
    | 'AUTO_FILE'
    | 'REALTIME_FILE'
    | 'START_DATE_FILTERED';

export type CompletedReason =
    | 'PROCESSED_OK'
    | 'FIX_PENDING_RECONCILED'
    | 'TRAINING_MERGED'
    | 'DUPLICATE_SESSION';

export interface IngestionJobErrorDetails {
    blockedReason?: BlockedReason;
    skippedReason?: SkippedReason;
    completedReason?: CompletedReason;
    processingNote?: string;
    missingTypes?: string[];
    existingSessionId?: string;
    existingTrainingSessionId?: string;
    fixedBy?: string;
    fixedAt?: string;
    note?: string;
    updatedAt?: string;
}
